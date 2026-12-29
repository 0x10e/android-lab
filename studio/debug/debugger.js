'use strict';
/*
 * The debugger of one running app: breakpoints, stepping, call stack, variables and expressions.
 * The site and the VS Code extension both use it through the "debug" action of studio/api.js.
 */
const { Vm, only, EVENT, SUSPEND, STATIC } = require('./jdwp');
const { readClasses } = require('./classFile');
const { evaluate, Evaluator, typeName, javaDouble, isPrimitive, UNBOX } = require('./evaluate');

/** Stepping never stops in these classes. */
const LIBRARIES = ['java.*', 'javax.*', 'jdk.*', 'sun.*', 'com.sun.*', 'android.*', 'androidx.*', 'com.google.android.*', 'com.lab.Lab*'];
const CALL_MS = 3000;
const PAGE = 100;
const MAX_FRAMES = 200;
const cut = (s, n = 300) => (s.length > n ? s.slice(0, n) + '…' : s);
const quote = (s) => JSON.stringify(cut(s, 1000)).replace(/[\u007f-\u009f\u2028\u2029]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
const quoteChar = (c) => (c === "'" ? "'\\''" : c === '"' ? "'\"'" : "'" + quote(c).slice(1, -1) + "'");

class Debugger {
    /** files: [{ path, text }] of the compiled sources. onState(state) gets every change that a window should show. */
    constructor({ classesDir, files, onState }) {
        this.onState = onState;
        this.files = new Map(files.map(f => [f.path, f.text]));
        this.classes = new Map(readClasses(classesDir).map((c) => {
            const tail = c.name.replace(/[^.]+$/, '').replace(/\./g, '/') + c.source;
            const path = [...this.files.keys()].find(p => p.endsWith('/' + tail) || p === tail) || [...this.files.keys()].find(p => p.split('/').pop() === c.source) || '';
            return [c.name, { ...c, path }];
        }));
        this.loaded = new Map(); // type id -> { info, typeTag }
        this.breakpoints = [];
        this.requests = new Map(); // JDWP request id -> breakpoints of that place
        this.exceptions = 'none';
        this.muted = false;
        this.L = (tr) => tr;
        this.state = { state: 'running' };
        this.frames = [];
        this.refs = [];
        this.kept = [];
        this.calls = 0;
        this.queue = Promise.resolve();
        this.vm = new Vm();
        this.vm.onEvents = (policy, events) => this._events(policy, events).catch((e) => this._broken(e));
        this.vm.onClose = () => this._emit({ state: 'ended' });
    }

    /** Resolves with the JVM option that connects the app to this debugger. */
    async listen() { return `-agentlib:jdwp=transport=dt_socket,server=n,suspend=y,address=127.0.0.1:${await this.vm.listen()}`; }
    get paused() { return this.state.state === 'paused'; }
    get canCall() { return this.byEvent && !this.calls; }

    _emit(state) { if (this.state.state !== 'ended') { this.state = state; this.onState(state); } }
    /** A broken connection must never leave the app frozen. */
    _broken(e) {
        if (this.vm.closed) return;
        console.error('[Debugger] ' + (e.stack || e));
        if (!this.paused) this.vm.resume().catch(() => {});
    }
    /** Requests of the window run one after the other: running code in the app makes other answers invalid. */
    _run(job) { const p = this.queue.then(job); this.queue = p.catch(() => {}); return p; }
    _look(job) { return this._run(() => { if (!this.paused) throw new Error('not-paused'); return job(); }); }

    /* ---------- breakpoints ---------- */
    /** The line where a breakpoint can stop: the line itself or the next one with code. 0 when there is none, also for a line (0) that the running app does not have. */
    lineFor(path, line) {
        if (!line) return 0;
        let best = 0;
        for (const c of this.classes.values()) if (c.path === path) for (const m of c.methods) for (const l of m.stops.keys()) if (l >= line && (!best || l < best)) best = l;
        return best;
    }
    /** list: [{ id, path, line, condition }], exceptions: "none", "uncaught" or "all". Resolves with [{ id, line, verified }]. */
    async configure({ breakpoints = [], exceptions = 'none', muted = false, lang = 'tr' }) {
        this.L = (tr, en) => (lang === 'en' ? en : tr);
        this.muted = muted;
        this.breakpoints = breakpoints.map(b => ({ ...b, line: this.lineFor(b.path, b.line) }));
        const news = this.breakpoints.map(b => ({ id: b.id, line: b.line, verified: b.line > 0 }));
        if (this.started) {
            await this._install();
            if (exceptions !== this.exceptions) { this.exceptions = exceptions; await this._watchExceptions(); }
        }
        this.exceptions = exceptions;
        return news;
    }
    async _install() {
        const old = [...this.requests.keys()];
        this.requests.clear();
        for (const r of old) this.vm.clear(EVENT.BREAKPOINT, r).catch(() => {});
        await Promise.all([...this.loaded.keys()].map(type => this._installIn(type)));
    }
    async _installIn(type) {
        const { info, typeTag } = this.loaded.get(type);
        const wanted = [...(this.muted ? [] : this.breakpoints), ...(this.target ? [this.target] : [])].filter(b => b.path === info.path && b.line);
        if (!wanted.length) return;
        const ids = new Map((await this.vm.methods(type)).map(m => [m.name + m.signature, m.id]));
        const places = new Map();
        for (const b of wanted) for (const m of info.methods) for (const pc of m.stops.get(b.line) || []) {
            const key = m.name + m.signature + ':' + pc;
            if (!places.has(key)) places.set(key, { location: { typeTag, type, method: ids.get(m.name + m.signature), index: BigInt(pc) }, list: [] });
            places.get(key).list.push(b);
        }
        await Promise.all([...places.values()].map(async ({ location, list }) => { this.requests.set(await this.vm.request(EVENT.BREAKPOINT, SUSPEND.ALL, only.location(location)), list); }));
    }
    async _watchExceptions() {
        if (this.exceptionRequest) { this.vm.clear(EVENT.EXCEPTION, this.exceptionRequest).catch(() => {}); this.exceptionRequest = 0; }
        if (this.exceptions !== 'none') this.exceptionRequest = await this.vm.request(EVENT.EXCEPTION, SUSPEND.ALL, only.exceptions(true, true));
    }

    /* ---------- events ---------- */
    async _events(policy, events) {
        const [first] = events;
        if (events.some(e => e.kind === EVENT.VM_DEATH)) return;
        const go = () => (policy === SUSPEND.ALL ? this.vm.resume() : policy === SUSPEND.THREAD ? this.vm.resumeThread(first.thread) : null);
        if (first.kind === EVENT.VM_START) {
            const patterns = new Set([...this.classes.keys()].map(n => (n.includes('.') ? n.replace(/[^.]+$/, '*') : n)));
            for (const p of patterns) await this.vm.request(EVENT.CLASS_PREPARE, SUSPEND.THREAD, only.classMatch(p));
            await this._watchExceptions();
            this.started = true;
            return go();
        }
        const prepared = events.find(e => e.kind === EVENT.CLASS_PREPARE);
        if (prepared) {
            const info = this.classes.get(prepared.signature.slice(1, -1).replace(/\//g, '.'));
            if (info) { this.loaded.set(prepared.type, { info, typeTag: prepared.typeTag }); await this._installIn(prepared.type); }
            return go();
        }
        // Code that runs for a watch or a condition does not stop.
        if (this.calls || this.paused) return go();
        this.thread = first.thread;
        this.byEvent = true;
        this.frames = [];
        const stop = await this._reason(events);
        if (!stop) { await this._letGo(); return go(); }
        return this._pause(stop);
    }
    /** Why the app stops here, or null when it should go on. */
    async _reason(events) {
        const thrown = events.find(e => e.kind === EVENT.EXCEPTION);
        const hits = events.filter(e => e.kind === EVENT.BREAKPOINT).flatMap(e => this.requests.get(e.request) || []);
        const step = events.find(e => e.kind === EVENT.STEP);
        for (const b of hits) {
            if (b === this.target) return { reason: 'step' };
            if (!b.condition) return { reason: 'breakpoint', breakpoint: b.id };
            try {
                const v = await this._evaluate(0, b.condition);
                const yes = await new Evaluator(await this._context(0)).unbox(v);
                if (yes.tag !== 'Z') throw new Error(this.L('Koşul true veya false vermeli', 'The condition must be true or false'));
                if (yes.v) return { reason: 'breakpoint', breakpoint: b.id };
            } catch (e) { return { reason: 'breakpoint', breakpoint: b.id, error: this.L('Koşul çalıştırılamadı: ', 'The condition failed: ') + e.message }; }
        }
        // The JVM puts a small class between a listener and its lambda. The step goes on through it.
        if (step && step.request === this.stepRequest && this.loaded.has(step.location.type)) return { reason: this.stopping ? 'pause' : 'step' };
        if (thrown && await this._matters(thrown)) return { reason: 'exception', exception: thrown.exception };
        return null;
    }
    /** Library code throws and catches exceptions all the time; only those that reach the user's code count. */
    async _matters({ caughtAt }) {
        if (caughtAt.type && this.loaded.has(caughtAt.type)) return this.exceptions === 'all';
        for (const f of await this.vm.frames(this.thread)) {
            if (this.loaded.has(f.type)) return true;
            if (f.type === caughtAt.type && f.method === caughtAt.method) return false;
        }
        return false;
    }

    async _pause({ exception, ...why }) {
        await this._clearStep();
        if (this.target) { this.target = null; await this._install(); }
        await this._loadFrames();
        this.exception = exception || null;
        const user = this.frames.findIndex(f => f.user);
        const info = exception ? { exception: { type: typeName(await this.vm.signature(await this.vm.typeOf(exception.v))), message: await this._throwable(exception.v) } } : {};
        this._emit({ state: 'paused', ...why, ...info, canCall: this.byEvent, thread: { id: String(this.thread), name: await this.vm.threadName(this.thread) }, frames: this.frames.map(({ raw, ...f }) => f), frame: (this.frames[Math.max(0, user)] || { index: 0 }).index });
    }
    async _loadFrames() {
        const list = (await this.vm.frames(this.thread)).slice(0, MAX_FRAMES);
        this.frames = (await Promise.all(list.map(async (raw, index) => {
            const name = (await this.vm.signature(raw.type)).slice(1, -1).replace(/\//g, '.');
            const method = (await this.vm.methods(raw.type)).find(m => m.id === raw.method);
            const known = this.loaded.get(raw.type);
            const code = known && known.info.methods.find(m => m.name === method.name && m.signature === method.signature);
            const at = code && code.lines.filter(l => BigInt(l.pc) <= raw.index).pop();
            return {
                index, raw, method: method.name.replace(/^lambda\$(.+)\$\d+$/, '$1 (lambda)').replace('<init>', 'new').replace('<clinit>', 'static'),
                className: name.split('.').pop().replace(/\$(?=[A-Za-z\d])/g, '.'), path: at ? known.info.path : '', line: at ? at.line : 0, user: Boolean(at), ...(name.includes('$$Lambda') ? { hidden: true } : {})
            };
        }))).filter(f => !f.hidden);
    }

    /* ---------- running ---------- */
    async _letGo() {
        this.refs = [];
        for (const id of this.kept.splice(0)) this.vm.unkeep(id).catch(() => {});
    }
    async _clearStep() {
        if (!this.stepRequest) return;
        const r = this.stepRequest;
        this.stepRequest = 0;
        await this.vm.clear(EVENT.STEP, r).catch(() => {});
    }
    async _step(thread, depth) {
        await this._clearStep();
        this.stepRequest = await this.vm.request(EVENT.STEP, SUSPEND.ALL, only.step(thread, depth), ...LIBRARIES.map(only.classExclude));
    }
    /** op: resume, over, into, out, pause or runTo (with path and line). */
    command(op, { path, line } = {}) {
        return this._run(async () => {
            if (op === 'pause') return this._stopNow();
            if (!this.paused) return undefined;
            if (op === 'runTo') {
                const to = this.lineFor(path, line);
                if (!to) throw new Error('no-code');
                this.target = { id: '', path, line: to };
                await this._install();
            } else if (op !== 'resume') await this._step(this.thread, op);
            await this._letGo();
            this._emit({ state: 'running' });
            return this.vm.resume();
        });
    }
    /** Stops on the next line of the user's code when some is running, and anywhere otherwise. */
    async _stopNow() {
        if (this.paused || !this.started) return;
        const names = await Promise.all((await this.vm.threads()).map(async t => ({ t, name: await this.vm.threadName(t).catch(() => '') })));
        const main = (names.find(n => n.name === 'main') || names[0]).t;
        this.stopping = true;
        await this._step(main, 'into');
        for (let i = 0; i < 10 && !this.paused; i++) await new Promise(r => setTimeout(r, 40));
        this.stopping = false;
        if (this.paused) return;
        await this.vm.suspend();
        if (this.paused) { await this.vm.resume(); return; }
        this.thread = main;
        this.byEvent = false;
        await this._pause({ reason: 'pause' });
    }
    /** The app has shown a screen: a step that ran past the end of the callback is over. */
    idle() { if (!this.paused && this.stepRequest) this._clearStep(); }

    /* ---------- running code of the app ---------- */
    async _call(promise) {
        this.calls++;
        const done = promise.finally(() => { this.calls--; });
        done.catch(() => {});
        let timer;
        const late = new Promise((_r, reject) => { timer = setTimeout(() => reject(new Error(this.L('Metot çok uzun sürdü', 'The method took too long'))), CALL_MS); });
        try { return await Promise.race([done, late]); } finally { clearTimeout(timer); }
    }
    _keep(v) {
        if (!isPrimitive(v) && v.tag !== 'V' && v.v !== 0n) { this.kept.push(v.v); this.vm.keep(v.v).catch(() => {}); }
        return v;
    }
    async _frameId(index) { return (await this.vm.frames(this.thread, index, 1))[0].id; }
    _frame(index) { const f = this.frames.find(x => x.index === index) || this.frames[0]; if (!f) throw new Error(this.L('Uygulama durmuş değil', 'The app is not paused')); return f; }

    async _locals(index) {
        const { raw } = this._frame(index);
        const all = await this.vm.variables(raw.type, raw.method).catch(() => []);
        const visible = all.filter(v => v.name !== 'this' && v.from <= raw.index && raw.index < v.from + v.length);
        if (!visible.length) return [];
        const values = await this.vm.slots(this.thread, await this._frameId(index), visible);
        return visible.map((v, i) => ({ ...v, value: values[i] }));
    }
    async _context(index) {
        if (!this.frames.length) await this._loadFrames();
        const { raw, path } = this._frame(index);
        const text = this.files.get(path) || '';
        const self = this;
        return {
            vm: this.vm, L: this.L, thread: this.thread, type: raw.type, get canCall() { return self.canCall; },
            thisValue: await this.vm.thisObject(this.thread, await this._frameId(index)).catch(() => null),
            locals: [...await this._locals(index), ...(this.exception ? [{ name: 'exception', signature: 'Ljava/lang/Throwable;', value: this.exception }] : [])],
            pkg: (/^\s*package\s+([\w.]+)\s*;/m.exec(text) || [])[1] || '',
            imports: [...text.matchAll(/^\s*import\s+([\w.]+(?:\.\*)?)\s*;/gm)].map(m => m[1]),
            call: (p) => this._call(p), keep: (v) => this._keep(v), throwable: (o) => this._throwable(o),
            setLocal: async (local, v) => {
                if (local.slot === undefined) throw new Error(this.L('Buna değer atanamaz', 'This cannot be assigned'));
                return this.vm.setSlot(this.thread, await this._frameId(index), local.slot, v);
            }
        };
    }
    async _evaluate(index, text) { return evaluate(await this._context(index), text); }
    async _throwable(object) {
        const type = await this.vm.typeOf(object);
        const { chain } = await this.vm.lineage(type);
        for (const t of chain) {
            const f = (await this.vm.fields(t)).find(x => x.name === 'detailMessage');
            if (!f) continue;
            const [m] = await this.vm.values(object, [f]);
            return typeName(await this.vm.signature(type)) + (m.v ? ': ' + cut(await this.vm.string(m.v)) : '');
        }
        return typeName(await this.vm.signature(type));
    }

    /* ---------- values for the window ---------- */
    _tools(index = 0) { return this._context(index).then(c => new Evaluator(c)); }
    _ref(entry) { this.refs.push(entry); return this.refs.length; }

    /** { value, type, ref } where ref can be opened with children(). */
    async _show(v, tools, { short = false } = {}) {
        if (v.tag === 'V') return { value: this.L('(değer yok)', '(no value)'), type: 'void' };
        if (isPrimitive(v)) return { value: v.tag === 'C' ? quoteChar(String.fromCharCode(v.v)) : 'FD'.includes(v.tag) ? javaDouble(v.v, v.tag === 'F') : String(v.v), type: typeName(v.tag) };
        if (v.v === 0n) return { value: 'null', type: '' };
        if (v.tag === 's') return { value: quote(await this.vm.string(v.v)), type: 'String' };
        const typeId = await this.vm.typeOf(v.v);
        const signature = await this.vm.signature(typeId);
        const type = typeName(signature);
        if (v.tag === '[') {
            const n = await this.vm.arrayLength(v.v);
            const some = short ? [] : (await this.vm.arrayValues(v.v, 0, Math.min(n, 8))).filter(x => isPrimitive(x) || x.tag === 's' || x.v === 0n);
            const list = some.length && some.length === Math.min(n, 8) ? ` {${(await Promise.all(some.map(x => this._show(x, tools)))).map(x => cut(x.value, 30)).join(', ')}${n > 8 ? ', …' : ''}}` : '';
            return { value: `${type.replace('[]', `[${n}]`)}${list}`, type, ref: n ? this._ref({ v }) : 0 };
        }
        if (UNBOX[signature]) return { value: (await this._show(await tools.unbox(v), tools)).value, type };
        const { chain, all } = await this.vm.lineage(typeId);
        const names = await Promise.all(all.map(t => this.vm.signature(t)));
        const field = async (name) => { for (const t of chain) { const f = (await this.vm.fields(t)).find(x => x.name === name && !(x.flags & STATIC)); if (f) return (await this.vm.values(v.v, [f]))[0]; } return null; };
        if (names.includes('Ljava/lang/Enum;')) return { value: await this.vm.string((await field('name')).v), type };
        const ref = this._ref({ v, typeId });
        const plain = short || !this.canCall;
        if (signature.startsWith('Ljava/util/') && names.some(n => n === 'Ljava/util/Collection;' || n === 'Ljava/util/Map;')) {
            if (plain) return { value: type, type, ref };
            const size = await tools.invokeOn(v, 'size', []).catch(() => null);
            return { value: size ? `${type} (${size.v})` : type, type, ref: size && !size.v ? 0 : ref };
        }
        if (!plain) {
            for (const t of chain) {
                if (!(await this.vm.methods(t)).some(m => m.name === 'toString' && m.signature === '()Ljava/lang/String;')) continue;
                if (await this.vm.signature(t) === 'Ljava/lang/Object;') break;
                const s = await tools.invokeOn(v, 'toString', []).catch(() => null);
                // Views print their full class name; the short one is enough next to the type.
                if (s && s.v) return { value: cut((await this.vm.string(s.v)).replace(/\s*\n\s*/g, ' ').replace(signature.slice(1, -1).replace(/\//g, '.'), type)), type, ref };
                break;
            }
        }
        // A class without toString(): its first simple fields say more than an address.
        if (!short && this.loaded.has(typeId)) {
            const fields = (await this.vm.fields(typeId)).filter(f => !(f.flags & STATIC) && !f.name.includes('$')).slice(0, 4);
            const values = fields.length ? await this.vm.values(v.v, fields) : [];
            const parts = await Promise.all(values.map(async (x, i) => `${fields[i].name}=${cut((await this._show(x, tools, { short: true })).value, 40)}`));
            if (parts.length) return { value: `${type} {${parts.join(', ')}}`, type, ref };
        }
        return { value: type, type, ref };
    }
    async _row(name, v, signature, tools, more = {}) {
        let shown;
        try { shown = await this._show(v, tools); } catch (e) { shown = { value: `<${e.message}>` }; }
        return { name, value: shown.value, type: shown.type || typeName(signature || 'V').replace('void', ''), ref: shown.ref || 0, ...more };
    }

    /** Local variables, captured variables and "this" of a frame. */
    variables(index) {
        return this._look(async () => {
            const tools = await this._tools(index);
            const rows = [];
            if (this.exception) rows.push(await this._row(this.L('istisna', 'exception'), this.exception, '', tools, { kind: 'exception', expr: 'exception' }));
            for (const l of await this._locals(index)) rows.push(await this._row(l.name, l.value, l.signature, tools, { kind: 'local', edit: true, expr: l.name }));
            const self = tools.thisValue;
            if (self && self.v !== 0n) {
                const type = await this.vm.typeOf(self.v);
                const captured = (await this.vm.fields(type)).filter(f => f.name.startsWith('val$'));
                const values = captured.length ? await this.vm.values(self.v, captured) : [];
                for (let i = 0; i < captured.length; i++) rows.push(await this._row(captured[i].name.slice(4), values[i], captured[i].signature, tools, { kind: 'local', expr: captured[i].name.slice(4) }));
                rows.push(await this._row('this', self, '', tools, { kind: 'this', expr: 'this' }));
            } else {
                const statics = await this._statics(this._frame(index).raw.type, tools);
                if (statics.length) rows.push({ name: 'static', value: '', type: typeName(await this.vm.signature(this._frame(index).raw.type)), kind: 'group', ref: this._ref({ rows: statics }) });
            }
            return rows;
        });
    }
    async _statics(type, tools) {
        const fields = (await this.vm.fields(type)).filter(f => (f.flags & STATIC) && !f.name.includes('$'));
        const values = fields.length ? await this.vm.staticValues(type, fields) : [];
        const rows = [];
        for (let i = 0; i < fields.length; i++) rows.push(await this._row(fields[i].name, values[i], fields[i].signature, tools, { kind: 'static', edit: true, expr: fields[i].name }));
        return rows;
    }

    /** Fields, elements or entries of a value: { items, next } where next is the start of the following page or 0. */
    children(ref, start = 0) {
        return this._look(async () => {
            const entry = this.refs[ref - 1];
            if (!entry) return { items: [], next: 0 };
            if (entry.rows) return { items: entry.rows, next: 0 };
            const tools = await this._tools();
            const { v } = entry;
            const page = async (array, row) => {
                const n = await this.vm.arrayLength(array.v);
                const values = await this.vm.arrayValues(array.v, start, Math.min(PAGE, n - start));
                const items = [];
                for (let i = 0; i < values.length; i++) items.push(await row(values[i], start + i));
                return { items, next: start + PAGE < n ? start + PAGE : 0 };
            };
            if (v.tag === '[') return page(v, (x, i) => this._row(`[${i}]`, x, '', tools, { edit: true }));
            const signature = await this.vm.signature(entry.typeId);
            if (!entry.from && this.canCall && signature.startsWith('Ljava/util/')) {
                const names = await tools.signatures(entry.typeId);
                if (names.includes('Ljava/util/Collection;')) return page(await tools.invokeOn(v, 'toArray', []), (x, i) => this._row(`[${i}]`, x, '', tools));
                if (names.includes('Ljava/util/Map;')) {
                    const array = await tools.invokeOn(await tools.invokeOn(v, 'entrySet', []), 'toArray', []);
                    return page(array, async (e) => this._row((await this._show(await tools.invokeOn(e, 'getKey', []), tools)).value, await tools.invokeOn(e, 'getValue', []), '', tools));
                }
            }
            return { items: await this._fields(entry, tools), next: 0 };
        });
    }
    async _fields({ v, typeId, from }, tools) {
        const { chain } = await this.vm.lineage(typeId);
        const rows = [];
        const own = this.loaded.has(typeId);
        for (const t of chain.slice(from ? chain.indexOf(from) : 0)) {
            const signature = await this.vm.signature(t);
            if (own && !from && !this.loaded.has(t)) {
                // What a class gets from Android is one closed row, so the user's own fields stay in view.
                if (signature !== 'Ljava/lang/Object;') rows.push({ name: typeName(signature), value: '', type: '', kind: 'group', ref: this._ref({ v, typeId, from: t }) });
                break;
            }
            const fields = (await this.vm.fields(t)).filter(f => !(f.flags & STATIC) && !f.name.startsWith('val$'));
            const values = fields.length ? await this.vm.values(v.v, fields) : [];
            for (let i = 0; i < fields.length && rows.length < 300; i++) {
                const outer = /^this\$\d+$/.test(fields[i].name);
                rows.push(await this._row(outer ? typeName(fields[i].signature) + '.this' : fields[i].name, values[i], fields[i].signature, tools, { kind: 'field', edit: !outer }));
            }
            if (this.loaded.has(t)) rows.push(...await this._statics(t, tools));
        }
        return rows;
    }

    /** Resolves with a row like those of variables(), or { error }. */
    evaluate(index, text) {
        return this._look(async () => {
            try {
                const v = await this._evaluate(index, text);
                return await this._row(text, v, '', await this._tools(index), { expr: text });
            } catch (e) { return { name: text, value: '', type: '', ref: 0, error: e.message }; }
        });
    }
    /** Changes a variable of the frame, or a field or element below ref. */
    assign({ frame = 0, ref = 0, name, text }) {
        return this._look(async () => {
            try {
                const entry = ref ? this.refs[ref - 1] : null;
                if (!entry || entry.rows) {
                    const v = await this._evaluate(frame, `${name} = ${text}`);
                    return await this._row(name, v, '', await this._tools(frame));
                }
                const v = await this._evaluate(frame, text);
                const tools = await this._tools(frame);
                let done;
                if (entry.v.tag === '[') {
                    done = await tools.convert(v, (await this.vm.signature(await this.vm.typeOf(entry.v.v))).slice(1));
                    await this.vm.setArrayValue(entry.v.v, Number(name.slice(1, -1)), done);
                } else {
                    const place = await tools.field(entry.v, entry.from || entry.typeId, name);
                    done = await tools.convert(v, place.signature);
                    await place.set(done);
                }
                return await this._row(name, done, '', tools);
            } catch (e) { return { error: e.message }; }
        });
    }

    close() { this.vm.close(); }
}

module.exports = { Debugger };
