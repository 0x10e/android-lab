'use strict';
/*
 * Java expressions for watches, conditions and hovers: variables, fields, method calls, operators, casts, "new" and
 * assignments. The expression is parsed here and its parts are read from (or run in) the paused app.
 *
 * ctx: { vm, L, thisValue, type, locals, pkg, imports, call(promise), keep(value), setLocal(local, value), throwable(object) }
 */
const { STATIC, SYNTHETIC, VARARGS, PRIMITIVES } = require('./jdwp');

class EvalError extends Error {}

const BOX = { Z: 'Boolean', B: 'Byte', C: 'Character', S: 'Short', I: 'Integer', J: 'Long', F: 'Float', D: 'Double' };
const UNBOX = Object.fromEntries(Object.entries(BOX).map(([tag, name]) => [`Ljava/lang/${name};`, tag]));
const NAMES = { boolean: 'Z', byte: 'B', char: 'C', short: 'S', int: 'I', long: 'J', float: 'F', double: 'D' };
const TYPE_NAMES = Object.fromEntries(Object.entries(NAMES).map(([n, t]) => [t, n]));
const WIDER = { B: 'SIJFD', S: 'IJFD', C: 'IJFD', I: 'JFD', J: 'FD', F: 'D', D: '', Z: '' };
const RANGE = { B: [-128, 127], S: [-32768, 32767], C: [0, 65535] };
const isPrimitive = (v) => PRIMITIVES.includes(v.tag);
const isNull = (v) => !isPrimitive(v) && v.tag !== 'V' && v.v === 0n;

/** "Ljava/lang/String;" -> "String", "[I" -> "int[]" */
function typeName(signature) {
    if (signature[0] === '[') return typeName(signature.slice(1)) + '[]';
    if (signature[0] === 'L') return signature.slice(1, -1).split('/').pop().replace(/\$(?=[A-Za-z])/g, '.');
    return TYPE_NAMES[signature] || 'void';
}

/** Double.toString() and Float.toString() of Java. */
function javaDouble(n, float = false) {
    if (Number.isNaN(n)) return 'NaN';
    if (!Number.isFinite(n)) return n > 0 ? 'Infinity' : '-Infinity';
    if (n === 0) return Object.is(n, -0) ? '-0.0' : '0.0';
    let text = String(n);
    if (float) for (let p = 1; p <= 9; p++) { text = String(Number(n.toPrecision(p))); if (Math.fround(Number(text)) === n) break; }
    const [digits, exponent] = Number(text).toExponential().split('e');
    const abs = Math.abs(n);
    if (abs >= 1e-3 && abs < 1e7) { const plain = Number(text).toString(); return plain.includes('.') ? plain : plain + '.0'; }
    return `${digits.includes('.') ? digits : digits + '.0'}E${Number(exponent)}`;
}

/* ---------- parser ---------- */
const TOKEN = /\s+|(0[xX][\da-fA-F_]+[lL]?|0[bB][01_]+[lL]?|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?[lLfFdD]?)|("(?:[^"\\\n]|\\.)*")|('(?:[^'\\\n]|\\.[0-7]*|\\u[\da-fA-F]{4})')|([\p{L}_$][\p{L}\p{N}_$]*)|(>>>=|<<=|>>=|>>>|\+\+|--|&&|\|\||<<|>>|[-+*/%&|^=!<>]=|[-+*/%&|^=!<>~?:.,()[\]{};@])/uy;
const LEVELS = [['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>=', 'instanceof'], ['<<', '>>', '>>>'], ['+', '-'], ['*', '/', '%']];
const ASSIGN = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=', '>>>=']);
const ESCAPES = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', s: ' ' };
const unescape = (s) => s.slice(1, -1).replace(/\\(u+([\da-fA-F]{4})|[0-7]{1,3}|.)/g, (_m, c, hex) => (hex ? String.fromCharCode(parseInt(hex, 16)) : /^[0-7]/.test(c) ? String.fromCharCode(parseInt(c, 8)) : ESCAPES[c] || c));

function parse(text, L) {
    const tokens = [];
    TOKEN.lastIndex = 0;
    while (TOKEN.lastIndex < text.length) {
        const from = TOKEN.lastIndex;
        const m = TOKEN.exec(text);
        if (!m) throw new EvalError(L(`Anlaşılamayan karakter: ${text[from]}`, `Unexpected character: ${text[from]}`));
        const kind = ['', 'num', 'str', 'chr', 'id', 'op'].findIndex((_k, i) => i && m[i] !== undefined);
        if (kind > 0) tokens.push({ kind: ['', 'num', 'str', 'chr', 'id', 'op'][kind], text: m[0] });
    }
    if (tokens.length && tokens[tokens.length - 1].text === ';') tokens.pop();
    if (!tokens.length) throw new EvalError(L('İfade boş', 'The expression is empty'));
    let i = 0;
    const peek = (t, k = 0) => tokens[i + k] && tokens[i + k].text === t && tokens[i + k].kind !== 'str' && tokens[i + k].kind !== 'chr';
    const eat = (t) => peek(t) && Boolean(++i);
    const fail = () => new EvalError(tokens[i] ? L(`Beklenmeyen "${tokens[i].text}"`, `Unexpected "${tokens[i].text}"`) : L('İfade eksik kalmış', 'The expression is not finished'));
    const need = (t) => { if (!eat(t)) throw fail(); };
    const name = () => { if (!tokens[i] || tokens[i].kind !== 'id') throw fail(); return tokens[i++].text; };

    /** Type name with its type arguments skipped, or null (position unchanged). */
    const type = () => {
        const start = i;
        if (!tokens[i] || tokens[i].kind !== 'id') return null;
        let out = name();
        while (peek('.') && tokens[i + 1] && tokens[i + 1].kind === 'id') { i++; out += '.' + name(); }
        if (peek('<')) {
            let depth = 0;
            do {
                const t = tokens[i++];
                if (!t || !/^([<>,?.&[\]]|>>|>>>)$/.test(t.text) && t.kind !== 'id') { i = start; return null; }
                depth += t.text === '<' ? 1 : /^>+$/.test(t.text) ? -t.text.length : 0;
            } while (depth > 0);
        }
        while (peek('[') && peek(']', 1)) { i += 2; out += '[]'; }
        return out;
    };
    const args = () => { const out = []; if (eat(')')) return out; do out.push(expression()); while (eat(',')); need(')'); return out; };

    function number(t) {
        const s = t.replace(/_/g, '');
        const bad = () => new EvalError(L(`Geçersiz sayı: ${t}`, `Invalid number: ${t}`));
        if (/^0[xb]/i.test(s)) {
            const long = /l$/i.test(s);
            const v = BigInt(s.replace(/l$/i, ''));
            return long ? { tag: 'J', v: BigInt.asIntN(64, v) } : { tag: 'I', v: Number(BigInt.asIntN(32, v)) };
        }
        if (/l$/i.test(s)) { if (!/^\d+l$/i.test(s)) throw bad(); return { tag: 'J', v: BigInt(s.slice(0, -1)) }; }
        if (/f$/i.test(s)) return { tag: 'F', v: Math.fround(Number(s.slice(0, -1))) };
        if (/[.ed]/i.test(s)) return { tag: 'D', v: Number(s.replace(/d$/i, '')) };
        const v = Number(/^0\d/.test(s) ? parseInt(s, 8) : s);
        if (v > 2147483648) throw bad();
        return { tag: 'I', v };
    }
    function primary() {
        const t = tokens[i];
        if (!t) throw fail();
        if (t.kind === 'num') { i++; return { op: 'const', value: number(t.text) }; }
        if (t.kind === 'str') { i++; return { op: 'string', text: unescape(t.text) }; }
        if (t.kind === 'chr') { i++; return { op: 'const', value: { tag: 'C', v: unescape(t.text).charCodeAt(0) } }; }
        if (eat('(')) {
            const start = i;
            const cast = type();
            if (cast && eat(')')) {
                const n = tokens[i];
                if (NAMES[cast.replace(/(\[\])+$/, '')] || n && (n.kind !== 'op' && n.text !== 'instanceof' || ['(', '!', '~'].includes(n.text))) return { op: 'cast', type: cast, of: unary() };
            }
            i = start;
            const e = expression();
            need(')');
            return e;
        }
        if (t.kind !== 'id') throw fail();
        if (eat('true') || eat('false')) return { op: 'const', value: { tag: 'Z', v: t.text === 'true' } };
        if (eat('null')) return { op: 'const', value: { tag: 'L', v: 0n } };
        if (eat('this')) return { op: 'this' };
        if (eat('new')) {
            const cls = type();
            if (!cls || !eat('(')) throw new EvalError(L('Burada yalnızca new Sinif(...) kullanılabilir', 'Only new ClassName(...) works here'));
            return { op: 'new', type: cls, args: args() };
        }
        const n = name();
        return eat('(') ? { op: 'call', target: null, name: n, args: args() } : { op: 'name', name: n };
    }
    function postfix() {
        let e = primary();
        for (;;) {
            if (eat('.')) { const n = name(); e = eat('(') ? { op: 'call', target: e, name: n, args: args() } : { op: 'field', target: e, name: n }; }
            else if (eat('[')) { e = { op: 'index', target: e, index: expression() }; need(']'); }
            else if (peek('++') || peek('--')) e = { op: 'step', target: e, by: tokens[i++].text === '++' ? 1 : -1, after: true };
            else return e;
        }
    }
    function unary() {
        const t = tokens[i];
        if (t && t.kind === 'op') {
            if (['+', '-', '!', '~'].includes(t.text)) {
                i++;
                const of = unary();
                if (t.text === '-' && of.op === 'const' && 'IJ'.includes(of.value.tag)) return { op: 'const', value: { tag: of.value.tag, v: -of.value.v } };
                return { op: 'unary', sign: t.text, of };
            }
            if (t.text === '++' || t.text === '--') { i++; return { op: 'step', target: unary(), by: t.text === '++' ? 1 : -1, after: false }; }
        }
        return postfix();
    }
    function binary(level) {
        if (level === LEVELS.length) return unary();
        let a = binary(level + 1);
        while (tokens[i] && (tokens[i].kind === 'op' || tokens[i].text === 'instanceof') && LEVELS[level].includes(tokens[i].text)) {
            const op = tokens[i++].text;
            if (op === 'instanceof') { const t = type(); if (!t) throw fail(); a = { op: 'instanceof', of: a, type: t }; } else a = { op: 'binary', sign: op, a, b: binary(level + 1) };
        }
        return a;
    }
    function expression() {
        const a = binary(0);
        if (eat('?')) { const yes = expression(); need(':'); return { op: 'if', test: a, yes, no: expression() }; }
        if (tokens[i] && tokens[i].kind === 'op' && ASSIGN.has(tokens[i].text)) { const sign = tokens[i++].text.slice(0, -1); return { op: 'assign', target: a, sign, value: expression() }; }
        return a;
    }
    const tree = expression();
    if (i < tokens.length) throw fail();
    return tree;
}

/* ---------- evaluation ---------- */
class Evaluator {
    constructor(ctx) { Object.assign(this, ctx); }

    fail(tr, en) { return new EvalError(this.L(tr, en)); }
    async result(promise) {
        const r = await this.call(promise);
        if (r.exception.v !== 0n) throw new EvalError(await this.throwable(r.exception.v));
        return this.keep(r.value);
    }

    /* ---------- types ---------- */
    async signatures(type) { return Promise.all((await this.vm.lineage(type)).all.map(t => this.vm.signature(t))); }
    /** The class with this binary name, loading it when the app has not used it yet. */
    async load(name) {
        const signature = 'L' + name.replace(/\./g, '/') + ';';
        const [found] = await this.vm.classes(signature);
        if (found) return found;
        if (!this.canCall) return null;
        const [cls] = await this.vm.classes('Ljava/lang/Class;');
        const forName = (await this.vm.methods(cls.type)).find(m => m.name === 'forName' && m.signature === '(Ljava/lang/String;ZLjava/lang/ClassLoader;)Ljava/lang/Class;');
        const r = await this.call(this.vm.invokeStatic(this.thread, forName, [this.keep(await this.vm.createString(name)), { tag: 'Z', v: true }, await this.vm.classLoader(this.type)]));
        return r.exception.v === 0n ? (await this.vm.classes(signature))[0] || null : null;
    }
    /** A class as it is written in the source file: simple, nested or with its package. */
    async findType(name) {
        const [first, ...rest] = name.split('.');
        const nested = rest.map(r => '$' + r).join('');
        const own = (await this.vm.signature(this.type)).slice(1, -1).replace(/\//g, '.');
        const tries = [];
        for (let outer = own; ; outer = outer.slice(0, outer.lastIndexOf('$'))) {
            tries.push(`${outer}$${first}${nested}`);
            if (outer === own || !outer.includes('$')) { const simple = outer.slice(Math.max(outer.lastIndexOf('.'), outer.lastIndexOf('$')) + 1); if (simple === first) tries.push(outer + nested); }
            if (!outer.includes('$')) break;
        }
        for (const i of this.imports) if (i.endsWith('.' + first)) tries.push(i + nested);
        tries.push((this.pkg ? this.pkg + '.' : '') + first + nested, 'java.lang.' + first + nested);
        for (const i of this.imports) if (i.endsWith('.*')) tries.push(i.slice(0, -1) + first + nested);
        // java.util.Map.Entry -> java.util.Map$Entry
        if (rest.length) { const parts = name.split('.'); const at = parts.findIndex(p => /^\p{Lu}/u.test(p)); if (at > 0) tries.push(parts.slice(0, at + 1).join('.') + parts.slice(at + 1).map(p => '$' + p).join('')); }
        if (!/^\p{Lu}/u.test(first) && !rest.length) return null; // a plain name that is not a class: do not try to load one
        for (const t of new Set(tries)) { const c = await this.load(t); if (c) return c; }
        return null;
    }

    /* ---------- values ---------- */
    async unbox(v) {
        if (isPrimitive(v)) return v;
        if (v.tag === 'V' || v.tag === 's') return v;
        if (v.v === 0n) return v;
        const type = await this.vm.typeOf(v.v);
        if (!UNBOX[await this.vm.signature(type)]) return v;
        const field = (await this.vm.fields(type)).find(f => f.name === 'value' && !(f.flags & STATIC));
        return (await this.vm.values(v.v, [field]))[0];
    }
    async box(v) {
        const { type } = await this.load('java.lang.' + BOX[v.tag]);
        const valueOf = (await this.vm.methods(type)).find(m => m.name === 'valueOf' && m.signature.startsWith(`(${v.tag})`));
        return this.result(this.vm.invokeStatic(this.thread, valueOf, [v]));
    }
    async number(v) {
        const n = await this.unbox(v);
        if (isNull(n)) throw this.fail('Değer null, sayı değil', 'The value is null, not a number');
        if (!isPrimitive(n) || n.tag === 'Z') throw this.fail('Burada sayı gerekli', 'A number is needed here');
        return n;
    }
    async bool(node) {
        const v = await this.unbox(await this.value(node));
        if (v.tag !== 'Z') throw this.fail('Burada true / false gerekli', 'true or false is needed here');
        return v.v;
    }
    toTag(n, tag) {
        const big = typeof n.v === 'bigint';
        if (tag === 'J') return { tag, v: big ? n.v : Number.isFinite(n.v) ? clampLong(n.v) : 0n };
        const x = big ? ('FD'.includes(tag) ? Number(n.v) : Number(BigInt.asIntN(32, n.v))) : n.v;
        if (tag === 'D') return { tag, v: x };
        if (tag === 'F') return { tag, v: Math.fround(x) };
        const int = 'FD'.includes(n.tag) ? (Number.isNaN(x) ? 0 : Math.max(-2147483648, Math.min(2147483647, Math.trunc(x)))) : x | 0;
        return { tag, v: tag === 'B' ? (int << 24) >> 24 : tag === 'S' ? (int << 16) >> 16 : tag === 'C' ? int & 65535 : int };
    }
    async text(v) {
        if (v.tag === 'V') throw this.fail('Bu metot bir değer döndürmüyor (void)', 'This method returns nothing (void)');
        if (v.tag === 'C') return String.fromCharCode(v.v);
        if (v.tag === 'D' || v.tag === 'F') return javaDouble(v.v, v.tag === 'F');
        if (isPrimitive(v)) return String(v.v);
        if (v.v === 0n) return 'null';
        if (v.tag === 's') return this.vm.string(v.v);
        const s = await this.invokeOn(v, 'toString', []);
        return s.v === 0n ? 'null' : this.vm.string(s.v);
    }
    async string(text) { return this.keep(await this.vm.createString(text)); }

    /** Fits a value into a variable or parameter of this type, like an assignment in Java. */
    async convert(v, signature) {
        if (PRIMITIVES.includes(signature)) {
            const n = await this.unbox(v);
            if (isPrimitive(n)) {
                if (n.tag === signature) return n;
                if ((WIDER[n.tag] || '').includes(signature)) return this.toTag(n, signature);
                if (RANGE[signature] && 'BSCI'.includes(n.tag) && n.v >= RANGE[signature][0] && n.v <= RANGE[signature][1]) return { tag: signature, v: n.v };
            }
            throw await this.mismatch(v, signature);
        }
        if (v.tag === 'V') throw await this.mismatch(v, signature);
        const o = isPrimitive(v) ? await this.box(v) : v;
        if (o.v === 0n || signature === 'Ljava/lang/Object;') return o;
        const type = await this.vm.typeOf(o.v);
        if (!(await this.signatures(type)).includes(signature)) throw await this.mismatch(v, signature);
        return o;
    }
    async mismatch(v, signature) {
        const from = await this.nameOf(v);
        return this.fail(`${from}, ${typeName(signature)} yerine kullanılamaz`, `${from} cannot be used as ${typeName(signature)}`);
    }
    async nameOf(v) { return isPrimitive(v) || v.tag === 'V' ? typeName(v.tag) : v.v === 0n ? 'null' : typeName(await this.vm.signature(await this.vm.typeOf(v.v))); }

    /* ---------- names ---------- */
    async field(object, type, name) {
        for (const t of (await this.vm.lineage(type)).all) {
            const f = (await this.vm.fields(t)).find(x => x.name === name);
            if (!f) continue;
            if (f.flags & STATIC) return { value: (await this.vm.staticValues(t, [f]))[0], signature: f.signature, set: (v) => this.vm.setStatic(t, f, v) };
            if (object) return { value: (await this.vm.values(object.v, [f]))[0], signature: f.signature, set: (v) => this.vm.setField(object.v, f, v) };
            throw this.fail(`"${name}" static değil: bir nesne üzerinden okunmalı`, `"${name}" is not static: it needs an object`);
        }
        return null;
    }
    /** this, then the objects around it for inner classes. */
    async outers() {
        const out = [];
        for (let o = this.thisValue; o && o.v !== 0n;) {
            const type = await this.vm.typeOf(o.v);
            out.push({ object: o, type });
            const link = (await this.vm.fields(type)).find(f => /^this\$\d+$/.test(f.name));
            o = link ? (await this.vm.values(o.v, [link]))[0] : null;
        }
        return out;
    }
    /** The classes written around the current method, for static members. */
    async enclosing() {
        const out = [this.type];
        let s = await this.vm.signature(this.type);
        while (/\$[^$]*;$/.test(s)) { s = s.replace(/\$[^$]*;$/, ';'); const [c] = await this.vm.classes(s); if (c) out.push(c.type); }
        return out;
    }
    /** A place that has a value and may be assigned: { value, signature, set }. */
    async place(node) {
        if (node.op === 'name') {
            const local = this.locals.find(l => l.name === node.name);
            if (local) return { value: local.value, signature: local.signature, set: local.set || (async (v) => { await this.setLocal(local, v); local.value = v; }) };
            for (const { object, type } of await this.outers()) {
                const f = await this.field(object, type, 'val$' + node.name) || await this.field(object, type, node.name);
                if (f) return f;
            }
            for (const type of await this.enclosing()) { const f = await this.field(null, type, node.name); if (f) return f; }
            return null;
        }
        if (node.op === 'field') {
            const target = await this.resolve(node.target);
            if (target.type) {
                if (node.name === 'this') { const hit = await this.outerOf(target.type.type); if (hit) return { value: hit }; }
                return this.field(null, target.type.type, node.name);
            }
            if (!target.value) return null;
            const v = target.value;
            if (isPrimitive(v)) throw this.fail(`${typeName(v.tag)} bir nesne değil, "${node.name}" alanı yok`, `${typeName(v.tag)} is not an object and has no field "${node.name}"`);
            this.notNull(v, node.target, node.name);
            if (v.tag === '[' && node.name === 'length') return { value: { tag: 'I', v: await this.vm.arrayLength(v.v) } };
            const f = await this.field(v, await this.vm.typeOf(v.v), node.name);
            if (!f) throw this.fail(`${await this.nameOf(v)} içinde "${node.name}" alanı yok`, `${await this.nameOf(v)} has no field "${node.name}"`);
            return f;
        }
        if (node.op === 'index') {
            const a = await this.value(node.target);
            this.notNull(a, node.target, '[]');
            if (a.tag !== '[') throw this.fail('Köşeli parantez yalnızca dizilerde kullanılır (liste için get(i))', 'Square brackets only work on arrays (use get(i) for a list)');
            const i = (await this.number(await this.value(node.index))).v;
            const n = await this.vm.arrayLength(a.v);
            if (typeof i !== 'number' || i < 0 || i >= n) throw this.fail(`Dizinin ${i}. elemanı yok (uzunluk ${n})`, `Index ${i} is out of bounds (length ${n})`);
            return { value: (await this.vm.arrayValues(a.v, i, 1))[0], signature: (await this.vm.signature(await this.vm.typeOf(a.v))).slice(1), set: (v) => this.vm.setArrayValue(a.v, i, v) };
        }
        return null;
    }
    async outerOf(type) { for (const o of await this.outers()) if ((await this.vm.lineage(o.type)).all.includes(type)) return o.object; return null; }
    notNull(v, node, member) {
        if (!isNull(v)) return;
        const n = node.name || (node.op === 'call' ? node.name + '()' : '');
        throw this.fail(`${n ? `"${n}" ` : 'Değer '}null: "${member}" kullanılamaz (NullPointerException olurdu)`, `${n ? `"${n}"` : 'The value'} is null: "${member}" cannot be used (this would be a NullPointerException)`);
    }
    /** { value } or { type } or { path } for the beginning of a package name. */
    async resolve(node) {
        if (node.op !== 'name' && node.op !== 'field') return { value: await this.value(node) };
        if (node.op === 'field') {
            const before = await this.resolve(node.target);
            if (before.path) {
                const path = before.path + '.' + node.name;
                const type = await this.findType(path);
                return type ? { type } : { path };
            }
            if (before.type && node.name !== 'this') {
                const f = await this.field(null, before.type.type, node.name);
                if (f) return { value: f.value };
                const nested = await this.load((await this.vm.signature(before.type.type)).slice(1, -1).replace(/\//g, '.') + '$' + node.name);
                if (nested) return { type: nested };
                throw this.fail(`"${node.name}" bulunamadı`, `"${node.name}" was not found`);
            }
        }
        const p = await this.place(node);
        if (p) return { value: p.value };
        if (node.op === 'field') throw this.fail(`"${node.name}" bulunamadı`, `"${node.name}" was not found`);
        const type = await this.findType(node.name);
        return type ? { type } : { path: node.name };
    }

    /* ---------- calls ---------- */
    async score(arg, signature) {
        if (PRIMITIVES.includes(signature)) {
            const n = await this.unbox(arg);
            if (!isPrimitive(n)) return -1;
            const cost = n.tag === signature ? 0 : (WIDER[n.tag] || '').includes(signature) ? 1 + WIDER[n.tag].indexOf(signature) : -1;
            return cost < 0 || n === arg ? cost : cost + 10;
        }
        if (arg.tag === 'V') return -1;
        if (isPrimitive(arg)) return signature === `Ljava/lang/${BOX[arg.tag]};` ? 20 : ['Ljava/lang/Object;', 'Ljava/lang/Comparable;', 'Ljava/lang/Number;'].includes(signature) && !(arg.tag === 'Z' && /Number/.test(signature)) ? 25 : -1;
        if (arg.v === 0n) return signature === 'Ljava/lang/Object;' ? 5 : 1;
        if (signature === 'Ljava/lang/Object;') return 9;
        const at = (await this.signatures(await this.vm.typeOf(arg.v))).indexOf(signature);
        return at < 0 ? -1 : Math.min(at, 8);
    }
    /** The overload that fits the arguments best, with converted arguments. */
    async pick(types, name, args, accept = () => true) {
        let best = null;
        const seen = new Set();
        let any = false;
        for (const t of types) {
            for (const m of await this.vm.methods(t)) {
                if (m.name !== name || (m.flags & SYNTHETIC) || !accept(m)) continue;
                const key = m.signature.replace(/\).*/, '');
                if (seen.has(key)) continue;
                seen.add(key);
                any = true;
                const params = key.slice(1).match(/\[*(?:L[^;]+;|[A-Z])/g) || [];
                let cost = 0;
                let rest = null;
                if (m.flags & VARARGS && args.length >= params.length - 1 && !(args.length === params.length && await this.score(args[args.length - 1], params[params.length - 1]) >= 0)) {
                    // String.format("%d %d", a, b): the last arguments go into an array. A method without one is preferred.
                    const item = params.pop().slice(1);
                    rest = { at: params.length, item };
                    while (params.length < args.length) params.push(item);
                    cost = 100;
                }
                if (params.length !== args.length) continue;
                for (let i = 0; i < args.length && cost >= 0; i++) { const c = await this.score(args[i], params[i]); cost = c < 0 ? -1 : cost + c; }
                if (cost >= 0 && (!best || cost < best.cost)) best = { method: m, params, cost, rest };
            }
        }
        if (best) {
            const { method, params } = best;
            const ready = [];
            for (let i = 0; i < args.length; i++) ready.push(await this.convert(args[i], params[i]));
            if (best.rest) ready.push(await this.arrayOf(best.rest.item, ready.splice(best.rest.at)));
            return { method, args: ready };
        }
        if (any) { const given = (await Promise.all(args.map(a => this.nameOf(a)))).join(', '); throw this.fail(`${name}(${given}) için uygun metot yok`, `No ${name}(${given}) method fits these arguments`); }
        return null;
    }
    async arrayOf(item, values) {
        const [type] = await this.vm.classes('[' + item);
        if (!type) throw this.fail('Bu metot burada çağrılamıyor', 'This method cannot be called here');
        const array = this.keep(await this.vm.createArray(type.type, values.length));
        for (let i = 0; i < values.length; i++) await this.vm.setArrayValue(array.v, i, values[i]);
        return array;
    }
    async invokeOn(object, name, args) {
        const { all } = await this.vm.lineage(await this.vm.typeOf(object.v));
        const m = await this.pick(all, name, args);
        if (!m) return null;
        return this.result(m.method.flags & STATIC ? this.vm.invokeStatic(this.thread, m.method, m.args) : this.vm.invoke(this.thread, object.v, m.method, m.args));
    }
    async invokeStatic(type, name, args) {
        const { all, chain } = await this.vm.lineage(type);
        const m = await this.pick(all, name, args, x => x.flags & STATIC);
        const [first] = await this.vm.classes(await this.vm.signature(type));
        return m && this.result(this.vm.invokeStatic(this.thread, m.method, m.args, m.method.type === type ? Boolean(first && first.typeTag === 2) : !chain.includes(m.method.type)));
    }
    async invoke(node) {
        if (!this.canCall) throw this.fail('Uygulama "Duraklat" ile durduğu için burada metot çağrılamaz. Bir kesme noktasında dene.', 'Methods cannot run here because the app was stopped with Pause. Try at a breakpoint.');
        const args = [];
        let target = null;
        if (node.target) target = await this.resolve(node.target);
        for (const a of node.args) args.push(await this.value(a));
        let r = null;
        if (!target) {
            for (const { object } of await this.outers()) if (!r) r = await this.invokeOn(object, node.name, args);
            if (!r) for (const t of await this.enclosing()) if (!r) r = await this.invokeStatic(t, node.name, args);
        } else if (target.type) r = await this.invokeStatic(target.type.type, node.name, args);
        else if (!target.value) throw this.unknown(target.path);
        else {
            if (isPrimitive(target.value)) throw this.fail(`${typeName(target.value.tag)} bir nesne değil, metodu yok`, `${typeName(target.value.tag)} is not an object and has no methods`);
            this.notNull(target.value, node.target, node.name + '()');
            r = await this.invokeOn(target.value, node.name, args);
        }
        if (!r) throw this.fail(`"${node.name}" metodu bulunamadı`, `Method "${node.name}" was not found`);
        return r;
    }
    unknown(name) { return this.fail(`"${name}" burada tanımlı değil`, `"${name}" is not known here`); }

    /* ---------- operators ---------- */
    async binary(sign, a, b) {
        if (sign === '+' && [a, b].some(x => x.tag === 's')) return this.string(await this.text(a) + await this.text(b));
        if (sign === '==' || sign === '!=') {
            const [x, y] = isPrimitive(a) || isPrimitive(b) ? [await this.unbox(a), await this.unbox(b)] : [a, b];
            let same;
            if (isPrimitive(x) !== isPrimitive(y) || (x.tag === 'Z') !== (y.tag === 'Z')) {
                if (isNull(x) || isNull(y)) throw this.fail('null ile sayı karşılaştırılamaz', 'null cannot be compared with a number');
                throw this.fail('Bu iki değer karşılaştırılamaz', 'These two values cannot be compared');
            } else if (isPrimitive(x) && x.tag !== 'Z') { const [p, q] = this.promote(x, y); same = p.v === q.v; } else same = x.v === y.v;
            return { tag: 'Z', v: same === (sign === '==') };
        }
        const [x, y] = [await this.unbox(a), await this.unbox(b)];
        if (x.tag === 'Z' && y.tag === 'Z' && '&|^'.includes(sign)) return { tag: 'Z', v: sign === '&' ? x.v && y.v : sign === '|' ? x.v || y.v : x.v !== y.v };
        const [n, m] = [await this.number(x), await this.number(y)];
        if (['<<', '>>', '>>>'].includes(sign)) {
            const by = Number(BigInt.asIntN(32, BigInt(Math.trunc(Number(m.v)))));
            if ('FD'.includes(n.tag) || 'FD'.includes(m.tag)) throw this.fail('Kaydırma yalnızca tam sayılarda çalışır', 'Shifts only work on whole numbers');
            if (n.tag === 'J') { const s = BigInt(by & 63); return { tag: 'J', v: BigInt.asIntN(64, sign === '<<' ? n.v << s : sign === '>>' ? n.v >> s : BigInt.asUintN(64, n.v) >> s) }; }
            return { tag: 'I', v: (sign === '<<' ? n.v << by : sign === '>>' ? n.v >> by : n.v >>> by) | 0 };
        }
        const [p, q] = this.promote(n, m);
        if (['<', '>', '<=', '>='].includes(sign)) return { tag: 'Z', v: sign === '<' ? p.v < q.v : sign === '>' ? p.v > q.v : sign === '<=' ? p.v <= q.v : p.v >= q.v };
        const tag = p.tag;
        const real = 'FD'.includes(tag);
        if (real && '&|^'.includes(sign)) throw this.fail(`${sign} yalnızca tam sayılarda çalışır`, `${sign} only works on whole numbers`);
        if (!real && '/%'.includes(sign) && Number(q.v) === 0) throw this.fail('Sıfıra bölme (ArithmeticException olurdu)', 'Division by zero (this would be an ArithmeticException)');
        const int = tag === 'I';
        const v = {
            '+': () => p.v + q.v, '-': () => p.v - q.v, '*': () => (int ? Math.imul(p.v, q.v) : p.v * q.v),
            '/': () => (int ? Math.trunc(p.v / q.v) : p.v / q.v), '%': () => p.v % q.v, '&': () => p.v & q.v, '|': () => p.v | q.v, '^': () => p.v ^ q.v
        }[sign]();
        return { tag, v: int ? v | 0 : tag === 'J' ? BigInt.asIntN(64, v) : tag === 'F' ? Math.fround(v) : v };
    }
    promote(a, b) {
        const tag = ['D', 'F', 'J'].find(t => a.tag === t || b.tag === t) || 'I';
        return [this.toTag(a, tag), this.toTag(b, tag)];
    }
    async cast(node) {
        const v = await this.value(node.of);
        if (NAMES[node.type]) {
            const n = await this.unbox(v);
            if (NAMES[node.type] === 'Z' ? n.tag === 'Z' : isPrimitive(n) && n.tag !== 'Z') return NAMES[node.type] === n.tag ? n : this.toTag(n, NAMES[node.type]);
            throw await this.mismatch(v, NAMES[node.type]);
        }
        if (isPrimitive(v)) return this.box(v);
        if (v.v !== 0n && !(await this.isA(v, node.type))) throw this.fail(`${await this.nameOf(v)}, ${node.type} türüne çevrilemez (ClassCastException olurdu)`, `${await this.nameOf(v)} cannot be cast to ${node.type} (this would be a ClassCastException)`);
        return v;
    }
    async isA(v, name) {
        const list = await this.signatures(await this.vm.typeOf(v.v));
        if (name.endsWith('[]')) return list.some(s => typeName(s) === name.replace(/^.*\.(?=\p{Lu})/u, ''));
        const type = await this.findType(name);
        if (!type) throw this.unknown(name);
        return list.includes(await this.vm.signature(type.type));
    }

    async value(node) {
        switch (node.op) {
        case 'const': return node.value;
        case 'string': return this.string(node.text);
        case 'this':
            if (!this.thisValue || this.thisValue.v === 0n) throw this.fail('static metotta this yok', 'There is no "this" in a static method');
            return this.thisValue;
        case 'name': case 'field': {
            const r = await this.resolve(node);
            if (r.value) return r.value;
            throw r.type ? this.fail(`"${node.name}" bir sınıf, değer değil`, `"${node.name}" is a class, not a value`) : this.unknown(r.path);
        }
        case 'index': return (await this.place(node)).value;
        case 'call': return this.invoke(node);
        case 'new': {
            const type = await this.findType(node.type);
            if (!type) throw this.unknown(node.type);
            if (!this.canCall) throw this.fail('Burada nesne oluşturulamaz', 'Objects cannot be created here');
            const args = [];
            for (const a of node.args) args.push(await this.value(a));
            const m = await this.pick([type.type], '<init>', args);
            if (!m) throw this.fail(`${node.type} oluşturulamaz`, `${node.type} cannot be created`);
            return this.result(this.vm.create(this.thread, m.method, m.args));
        }
        case 'if': return this.value(await this.bool(node.test) ? node.yes : node.no);
        case 'instanceof': { const v = await this.value(node.of); return { tag: 'Z', v: !isPrimitive(v) && v.v !== 0n && await this.isA(v, node.type) }; }
        case 'cast': return this.cast(node);
        case 'unary': {
            if (node.sign === '!') return { tag: 'Z', v: !(await this.bool(node.of)) };
            const n = await this.number(await this.value(node.of));
            const p = 'BSC'.includes(n.tag) ? this.toTag(n, 'I') : n;
            if (node.sign === '+') return p;
            if (node.sign === '-') return this.binary('-', p.tag === 'J' ? { tag: 'J', v: 0n } : { tag: p.tag, v: 'FD'.includes(p.tag) ? -0 : 0 }, p);
            return this.binary('^', p, { tag: 'I', v: -1 });
        }
        case 'binary':
            if (node.sign === '&&') return { tag: 'Z', v: await this.bool(node.a) && await this.bool(node.b) };
            if (node.sign === '||') return { tag: 'Z', v: await this.bool(node.a) || await this.bool(node.b) };
            return this.binary(node.sign, await this.value(node.a), await this.value(node.b));
        case 'assign': case 'step': {
            const p = await this.place(node.target);
            if (!p) { if (node.target.op === 'name') throw this.unknown(node.target.name); throw this.fail('Buna değer atanamaz', 'This cannot be assigned'); }
            if (!p.set) throw this.fail('Buna değer atanamaz', 'This cannot be assigned');
            let next = node.op === 'step' ? await this.binary('+', await this.number(p.value), { tag: 'I', v: node.by }) : await this.value(node.value);
            if (node.sign) next = await this.binary(node.sign, p.value, next);
            // x += 1.5 and x++ convert back to the type of x, like Java does.
            if ((node.sign || node.op === 'step') && PRIMITIVES.includes(p.signature) && p.signature !== 'Z') next = this.toTag(await this.number(next), p.signature);
            next = await this.convert(next, p.signature);
            await p.set(next);
            return node.after ? p.value : next;
        }
        default: throw this.fail('Bu ifade desteklenmiyor', 'This expression is not supported');
        }
    }
}

function clampLong(x) {
    const max = 9223372036854775807n;
    const v = BigInt(Math.trunc(x));
    return v > max ? max : v < -max - 1n ? -max - 1n : v;
}

/** Resolves with a Java value; rejects with an EvalError that can be shown to the user. */
async function evaluate(ctx, text) {
    const e = new Evaluator(ctx);
    return e.value(parse(String(text), ctx.L));
}

module.exports = { evaluate, Evaluator, EvalError, parse, typeName, javaDouble, isPrimitive, UNBOX };
