/*
 * Shows the debugger of the studio (studio/debug) through the debug windows of VS Code.
 *
 * VS Code talks to a debugger with the Debug Adapter Protocol. The adapter runs inside the extension
 * and passes the requests on to the "debug" action of studio/api.js, the same one that the site uses.
 */
const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const { docText, keyOf } = require('./studioLanguage');
const { L } = require('./language');

const TYPE = 'androidLab';
const THREAD = 1;
const name = () => L('Uygulamada Hata Ayıkla (Sanal Telefon)', 'Debug App (Virtual Phone)');
const RUN = { continue: 'resume', next: 'over', stepIn: 'into', stepOut: 'out', pause: 'pause' };

/** One debug run of one project. */
class Session {
    constructor(owner) {
        this.owner = owner;
        this.api = owner.api;
        this.seq = 1;
        this.points = new Map(); // file in the project -> [{ id, line, condition }]
        this.nextPoint = 1;
        this.exceptions = 'uncaught';
        this.stops = 0;
        this.handles = [];
        this.compiled = new Map();
        this.sender = new vscode.EventEmitter();
        this.onDidSendMessage = this.sender.event;
        this.configured = new Promise((resolve) => { this.configurationDone = resolve; });
    }
    L(tr, en) { return this.owner.lang() === 'en' ? en : tr; }

    /* ---------- protocol ---------- */
    send(m) { if (!this.disposed) this.sender.fire({ seq: this.seq++, ...m }); }
    event(event, body) { this.send({ type: 'event', event, body }); }
    print(text, category = 'console', more = {}) { this.event('output', { category, output: text + '\n', ...more }); }
    async handleMessage(m) {
        if (m.type !== 'request') return;
        const reply = (body) => this.send({ type: 'response', request_seq: m.seq, success: true, command: m.command, body });
        try {
            if (RUN[m.command]) {
                // VS Code takes the answer as "the app is running", so it must come before the next stop.
                reply({ allThreadsContinued: true });
                this.asked = true;
                await this.ask(RUN[m.command]);
                return;
            }
            const job = this['on_' + m.command];
            if (!job) throw new Error('Unsupported request: ' + m.command);
            reply(await job.call(this, m.arguments || {}));
            if (m.command === 'initialize') return;
            if (m.command === 'launch') this.event('initialized');
        } catch (e) {
            if (RUN[m.command]) { if (!this.over) this.print(this.message(e), 'stderr'); return; }
            this.send({ type: 'response', request_seq: m.seq, success: false, command: m.command, message: this.message(e), body: { error: { id: 1, format: '{text}', variables: { text: this.message(e) }, showUser: m.command === 'launch' } } });
            if (m.command === 'launch') this.end();
        }
    }
    message(e) { return this.link ? this.link.engine.errorText({ code: e.message, message: e.message, data: e.extra || {} }) : e.message; }
    ask(op, more = {}) { return this.api.actions.debug({ id: this.id, op, ...more }); }
    dispose() {
        if (this.disposed) return;
        this.stop();
        this.disposed = true;
        this.owner.sessions.delete(this);
        if (this.leave) this.leave();
        this.sender.dispose();
    }

    /* ---------- start and end ---------- */
    on_initialize() {
        return {
            supportsConfigurationDoneRequest: true, supportsConditionalBreakpoints: true, supportsSetVariable: true, supportsSetExpression: true,
            supportsEvaluateForHovers: true, supportsTerminateRequest: true, supportsExceptionInfoRequest: true, supportsClipboardContext: true,
            exceptionBreakpointFilters: [
                { filter: 'uncaught', label: this.L('Uygulamayı çökerten hatalar', 'Errors that crash the app'), description: this.L('Uygulamayı çökertecek satırda durur', 'Pauses on the line that would crash the app'), default: true },
                { filter: 'all', label: this.L('Tüm istisnalar', 'All exceptions'), description: this.L('Kodun yakaladığı istisnalarda da durur', 'Also pauses on exceptions that your code catches'), default: false }
            ]
        };
    }
    async on_launch({ project, activity }) {
        this.root = path.resolve(project);
        this.link = await this.owner.language.link(this.root);
        this.id = (await this.api.actions.open({ dir: this.root })).id;
        this.leave = this.api.subscribe(this.id, (m) => { if (m.type === 'debug') this.changed(m); });
        this.configured.then(() => this.start(activity)).catch((e) => { this.print(this.message(e), 'stderr'); this.end(); });
    }
    async on_configurationDone() { this.configurationDone(); }
    async start(activity) {
        if (!(await this.link.saveAll())) throw new Error(this.L('Dosyalar kaydedilemedi', 'The files could not be saved'));
        const { files } = await this.api.actions.load({ id: this.id });
        this.compiled = new Map(files.filter(f => f.path.endsWith('.java')).map(f => [f.path, f.text]));
        await this.place();
        if (this.over) return;
        const ok = await this.owner.run(this.root, activity);
        if (!ok && !this.on) throw new Error(this.L('Uygulama başlatılamadı. Hatalar Sorunlar (Problems) panelinde ve sanal telefonda.', 'The app could not be started. See the Problems panel and the virtual phone.'));
        if (this.quit && ok) this.kill(); // stopped while it was starting
    }
    async on_terminate() { this.stop(); this.end(); }
    async on_disconnect() { this.stop(); }
    /** Ends the app that belongs to this session, but not one that was started after it. */
    stop() { if (this.on) this.kill(); else if (!this.over) this.quit = true; this.over = true; }
    kill() {
        this.on = false;
        this.api.actions.stop({ id: this.id }).catch(() => {});
        this.owner.stopped(this.root);
    }
    end() { if (!this.ended) { this.ended = true; this.over = true; this.event('terminated'); } }

    /** The app started, paused, went on or ended. */
    changed(s) {
        if (s.state === 'running' && !this.on && this.compiled.size && !this.ended) { this.on = true; return; }
        if (!this.on || this.over) return;
        if (s.state === 'breakpoints') { for (const p of s.breakpoints) this.event('breakpoint', { reason: 'changed', breakpoint: this.shown(p) }); return; }
        this.handles = [];
        this.stopped = null;
        // The error of a crash comes a moment later and belongs into this console.
        if (s.state === 'ended') { this.on = false; this.over = true; setTimeout(() => this.end(), 400); return; }
        if (s.state === 'running') {
            // Continue was pressed on the phone.
            if (!this.asked) this.event('continued', { threadId: THREAD, allThreadsContinued: true });
            this.asked = false;
            return;
        }
        this.asked = false;
        this.stopped = s;
        this.stops++;
        this.cache = new Map();
        if (s.error) { this.print(s.error, 'stderr'); vscode.window.showWarningMessage(s.error); }
        this.event('stopped', {
            reason: s.reason, threadId: THREAD, allThreadsStopped: true, ...(s.exception ? { text: s.exception.message } : {}),
            ...(s.breakpoint ? { hitBreakpointIds: [Number(s.breakpoint)] } : {})
        });
    }

    /* ---------- lines ---------- */
    file(rel) { return path.join(this.root, ...rel.split('/')); }
    rel(file) {
        const rel = path.relative(this.root, file).split(path.sep).join('/');
        return rel.startsWith('../') || path.isAbsolute(rel) ? '' : rel;
    }
    text(rel) {
        const file = this.file(rel);
        const doc = vscode.workspace.textDocuments.find(d => d.uri.scheme === 'file' && !d.isClosed && keyOf(d.uri.fsPath) === keyOf(file));
        if (doc) return docText(doc);
        try { return fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'); } catch (_) { return null; }
    }
    /** The running app knows the lines of the text it was compiled from; the editor may show a newer one. 0: there is no such line. */
    line(rel, line, back) {
        const was = this.compiled.get(rel);
        const now = this.text(rel);
        if (was == null || now == null) return line;
        const { lineMap } = this.link.engine.world.StudioDebugText;
        return (back ? lineMap(now, was) : lineMap(was, now))(line);
    }

    /* ---------- breakpoints ---------- */
    async on_setBreakpoints({ source, breakpoints = [] }) {
        const rel = this.rel(source.path || '');
        const mine = breakpoints.map(b => ({ id: this.nextPoint++, line: b.line, condition: b.condition || '' }));
        if (!rel) return { breakpoints: mine.map(b => ({ id: b.id, verified: false, line: b.line, message: this.L('Bu dosya çalışan projede değil', 'This file is not part of the running project') })) };
        this.points.set(rel, mine);
        const placed = await this.place();
        return { breakpoints: mine.map(b => (placed ? this.shown(placed.find(p => p.id === String(b.id))) : { id: b.id, verified: false, line: b.line })) };
    }
    async on_setExceptionBreakpoints({ filters = [] }) {
        this.exceptions = filters.includes('all') ? 'all' : filters.includes('uncaught') ? 'uncaught' : 'none';
        await this.place();
        return { breakpoints: [] };
    }
    /** Sends all breakpoints; resolves with their places, or null while the app is not running yet. */
    async place() {
        if (!this.compiled.size || this.over) return null;
        const list = [...this.points].flatMap(([rel, l]) => l.map(b => ({ id: String(b.id), path: rel, line: this.line(rel, b.line, true), condition: b.condition })));
        return (await this.ask('breakpoints', { breakpoints: list, exceptions: this.exceptions, lang: this.owner.lang() })).breakpoints;
    }
    /** A breakpoint for VS Code: it moves to the next line with code. */
    shown({ id, line, verified }) {
        for (const [rel, l] of this.points) {
            const b = l.find(x => String(x.id) === id);
            if (b) return { id: b.id, verified, line: (verified && this.line(rel, line)) || b.line, ...(verified ? {} : { message: this.L('Bu satırda çalışan kod yok. Satır yeniyse uygulamayı yeniden başlat.', 'There is no code to run on this line. Restart the app if the line is new.') }) };
        }
        return { id: Number(id) || 0, verified };
    }

    /* ---------- call stack ---------- */
    async on_threads() { return { threads: [{ id: THREAD, name: this.stopped ? this.stopped.thread.name : 'main' }] }; }
    async on_stackTrace({ startFrame = 0, levels = 0 }) {
        if (!this.stopped) throw new Error('not-paused');
        const { frames } = this.stopped;
        return {
            totalFrames: frames.length,
            stackFrames: frames.slice(startFrame, levels ? startFrame + levels : undefined).map(f => ({
                id: this.stops * 1000 + f.index + 1, name: `${f.className}.${f.method}`, line: f.path ? this.line(f.path, f.line) || f.line : 0, column: f.path ? 1 : 0,
                ...(f.path ? { source: { name: path.basename(f.path), path: this.file(f.path) } } : {}), ...(f.user ? {} : { presentationHint: 'subtle' })
            }))
        };
    }
    frame(id) {
        if (id === undefined && this.stopped) return this.stopped.frame;
        if (!this.stopped || Math.floor((id - 1) / 1000) !== this.stops) throw new Error('not-paused');
        return (id - 1) % 1000;
    }
    async on_exceptionInfo() {
        if (!this.stopped || !this.stopped.exception) throw new Error('not-paused');
        const { exception: { type, message }, frames } = this.stopped;
        const stackTrace = frames.map(f => `    at ${f.className}.${f.method}${f.path ? ` (${path.basename(f.path)}:${this.line(f.path, f.line) || f.line})` : ''}`).join('\n');
        return { exceptionId: type, description: message, breakMode: this.exceptions === 'all' ? 'always' : 'unhandled', details: { message, typeName: type, stackTrace } };
    }

    /* ---------- variables ---------- */
    handle(entry) { this.handles.push(entry); return this.stops * 100000 + this.handles.length; }
    entry(ref) {
        const e = Math.floor(ref / 100000) === this.stops && this.handles[ref % 100000 - 1];
        if (!e) throw new Error('not-paused');
        return e;
    }
    /** Rows of a frame: { own: locals, open: rows that get a section of their own }. */
    rows(frame) {
        if (!this.cache.has(frame)) {
            this.cache.set(frame, this.ask('variables', { frame }).then(({ items }) => {
                const open = items.filter(r => r.ref && (r.kind === 'this' || r.kind === 'group'));
                return { own: items.filter(r => !open.includes(r)), open };
            }));
        }
        return this.cache.get(frame);
    }
    async on_scopes({ frameId }) {
        const frame = this.frame(frameId);
        const { own, open } = await this.rows(frame);
        return {
            scopes: [
                ...(own.length || !open.length ? [{ name: this.L('Yerel değişkenler', 'Local variables'), presentationHint: 'locals', variablesReference: this.handle({ frame, locals: true }), expensive: false }] : []),
                ...open.map(r => ({ name: r.kind === 'this' ? `this: ${r.type}` : this.L(`Statik: ${r.type}`, `Static: ${r.type}`), variablesReference: this.handle({ frame, ref: r.ref, expr: r.kind === 'this' ? 'this' : '' }), expensive: false }))
            ]
        };
    }
    async on_variables({ variablesReference }) {
        const e = this.entry(variablesReference);
        const { items, next } = e.locals ? { items: (await this.rows(e.frame)).own } : await this.ask('children', { frame: e.frame, ref: e.ref, start: e.start || 0 });
        const variables = items.map(r => this.variable(r, e));
        if (next) variables.push({ name: `[${next}…]`, value: this.L('devamı', 'more'), variablesReference: this.handle({ ...e, start: next }), presentationHint: { kind: 'virtual', attributes: ['readOnly'] } });
        return { variables };
    }
    variable(r, { frame, expr }) {
        const own = r.expr || (r.edit && expr ? (r.name.startsWith('[') ? expr + r.name : `${expr}.${r.name}`) : '');
        return {
            name: r.name, value: r.error || r.value, type: r.type, ...(own ? { evaluateName: own } : {}),
            variablesReference: r.ref ? this.handle({ frame, ref: r.ref, expr: own }) : 0,
            ...(r.edit ? {} : { presentationHint: { attributes: ['readOnly'] } })
        };
    }
    async assign(more) {
        const { result: r } = await this.ask('assign', more);
        if (r.error) throw new Error(r.error);
        this.cache = new Map();
        return { value: r.value, type: r.type, variablesReference: r.ref ? this.handle({ frame: more.frame, ref: r.ref, expr: '' }) : 0 };
    }
    async on_setVariable({ variablesReference, name, value }) {
        const e = this.entry(variablesReference);
        return this.assign({ frame: e.frame, ref: e.ref || 0, name, text: value });
    }
    async on_setExpression({ expression, value, frameId }) { return this.assign({ frame: this.frame(frameId), name: expression, text: value }); }
    async on_evaluate({ expression, frameId, context }) {
        const frame = this.frame(frameId);
        const { result: r } = await this.ask('evaluate', { frame, text: expression });
        if (r.error) throw new Error(r.error);
        // An expression typed in the console may have changed something.
        if (context === 'repl') { this.cache = new Map(); this.event('invalidated', { areas: ['variables'] }); }
        return { result: r.value, type: r.type, variablesReference: r.ref ? this.handle({ frame, ref: r.ref, expr: expression }) : 0 };
    }

    /** Name -> value of the variables and own fields that a frame can see, for the ends of the lines. */
    async values(frameId) {
        const frame = this.frame(frameId);
        const { own, open } = await this.rows(frame);
        const out = new Map();
        const add = (rows) => { for (const r of rows) if (r.value && !r.error && ['local', 'field', 'static'].includes(r.kind) && !out.has(r.name)) out.set(r.name, r.value); };
        add(own);
        for (const r of open) add((await this.ask('children', { frame, ref: r.ref })).items);
        return out;
    }
}

/** options: { api, language, panels, projectRoot() -> folder of the active project or "", lang() } */
class StudioDebug {
    constructor(options) {
        Object.assign(this, options);
        this.sessions = new Set();
        this.byId = new Map(); // id of a VS Code session -> Session
        this.panels.onLogs = (root, lines) => { for (const s of this.sessions) if (s.root === root && !s.ended) this.logs(s, lines); };
    }
    register(context) {
        const on = (d) => context.subscriptions.push(d);
        const provider = {
            provideDebugConfigurations: () => [{ type: TYPE, request: 'launch', name: name() }],
            // F5 without a launch.json gives an empty configuration.
            resolveDebugConfiguration: (_folder, c) => {
                if (!c.type && !c.request && !c.name) Object.assign(c, { type: TYPE, request: 'launch', name: name() });
                return c;
            },
            resolveDebugConfigurationWithSubstitutedVariables: (_folder, c) => {
                c.project = c.project || this.projectRoot();
                if (c.project && fs.existsSync(c.project)) return c;
                vscode.window.showWarningMessage(this.lang() === 'en' ? 'Open a file of an Android project first. Single lesson files cannot be debugged.' : 'Önce bir Android projesinin dosyasını aç. Tek dosyalık ders örneklerinde hata ayıklama yok.');
                return undefined;
            }
        };
        on(vscode.debug.registerDebugConfigurationProvider(TYPE, provider));
        on(vscode.debug.registerDebugConfigurationProvider(TYPE, provider, vscode.DebugConfigurationProviderTriggerKind.Dynamic));
        on(vscode.debug.registerDebugAdapterDescriptorFactory(TYPE, { createDebugAdapterDescriptor: (session) => {
            const s = new Session(this);
            this.sessions.add(s);
            this.byId.set(session.id, s);
            return new vscode.DebugAdapterInlineImplementation(s);
        } }));
        on(vscode.debug.onDidTerminateDebugSession((s) => this.byId.delete(s.id)));
        on(vscode.languages.registerInlineValuesProvider({ language: 'java', scheme: 'file' }, { provideInlineValues: (doc, _view, at) => this.inline(doc, at) }));
    }

    /** Starts debugging a project; resolves with false when VS Code did not start it. */
    start(root, activity) {
        const folder = vscode.workspace.getWorkspaceFolder(vscode.Uri.file(root));
        return vscode.debug.startDebugging(folder, { type: TYPE, request: 'launch', name: name(), project: root, ...(activity ? { activity } : {}) });
    }
    /** Whether a project is being debugged, from the first moment on. */
    active(root) { return [...this.sessions].some(s => s.root === root && !s.over); }
    run(root, activity) { return this.panels.runPhone(root, { activity, debug: true }); }
    stopped(root) { const p = this.panels.get('phone', root); if (p) this.panels.send(p, 'stopped'); }

    logs(s, lines) {
        for (const l of lines) {
            // A stack trace only has the name of the file.
            const rel = l.file && [...s.compiled.keys()].find(p => path.basename(p) === path.basename(l.file));
            const at = rel ? { source: { name: path.basename(rel), path: s.file(rel) }, line: s.line(rel, l.line) || l.line } : {};
            s.print(`${l.level}/${l.tag}: ${l.message}`, l.level === 'E' ? 'stderr' : 'stdout', at);
        }
    }
    async inline(doc, { frameId, stoppedLocation }) {
        const s = vscode.debug.activeDebugSession && this.byId.get(vscode.debug.activeDebugSession.id);
        if (!s || !s.stopped) return [];
        try {
            const text = docText(doc);
            const values = await s.values(frameId);
            const lines = s.link.engine.world.StudioDebugText.inlineValues(text, stoppedLocation.start.line + 1, values);
            return [...lines].map(([line, t]) => new vscode.InlineValueText(doc.lineAt(line - 1).range, t));
        } catch (_) { return []; } // the app went on in the meantime
    }
}

module.exports = { StudioDebug, TYPE };
