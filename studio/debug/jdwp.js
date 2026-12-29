'use strict';
/*
 * Client for the Java Debug Wire Protocol. The app's JVM connects to a port that only listens on 127.0.0.1 and only
 * takes one connection.
 *
 * A Java value is { tag, v }. tag is the JDWP tag: B C D F I J S Z V for primitives, L [ s t g l c for objects.
 * v is a number, a boolean (Z), a BigInt (J) or the BigInt id of an object; null has the id 0n.
 */
const net = require('net');

const EVENT = { STEP: 1, BREAKPOINT: 2, EXCEPTION: 4, CLASS_PREPARE: 8, VM_START: 90, VM_DEATH: 99 };
const SUSPEND = { NONE: 0, THREAD: 1, ALL: 2 };
const STEP = { into: 0, over: 1, out: 2 };
const STATIC = 0x8;
const SYNTHETIC = 0x1000;
const VARARGS = 0x80;
const PRIMITIVES = 'BCDFIJSZ';
const HANDSHAKE = 'JDWP-Handshake';
const ERRORS = { 10: 'invalid thread', 13: 'thread not suspended', 20: 'object was collected', 30: 'invalid frame', 101: 'no debug information', 112: 'the app has ended', 502: 'another evaluation is still running' };

class Writer {
    constructor() { this.parts = []; }
    _num(size, method, v) { const b = Buffer.alloc(size); b[method](v); this.parts.push(b); return this; }
    byte(v) { return this._num(1, 'writeUInt8', v & 255); }
    bool(v) { return this.byte(v ? 1 : 0); }
    int(v) { return this._num(4, 'writeInt32BE', v); }
    id(v) { return this._num(8, 'writeBigUInt64BE', v); }
    string(s) { const b = Buffer.from(s, 'utf8'); this.int(b.length); this.parts.push(b); return this; }
    location(l) { return this.byte(l.typeTag).id(l.type).id(l.method).id(l.index); }
    raw({ tag, v }) {
        switch (tag) {
        case 'Z': return this.bool(v);
        case 'B': return this._num(1, 'writeInt8', v);
        case 'C': return this._num(2, 'writeUInt16BE', v);
        case 'S': return this._num(2, 'writeInt16BE', v);
        case 'I': return this._num(4, 'writeInt32BE', v);
        case 'F': return this._num(4, 'writeFloatBE', v);
        case 'D': return this._num(8, 'writeDoubleBE', v);
        case 'J': return this._num(8, 'writeBigInt64BE', v);
        default: return this.id(v);
        }
    }
    value(x) { this.byte(x.tag.charCodeAt(0)); return this.raw(x); }
    list(items, each) { this.int(items.length); for (const i of items) each(i); return this; }
    done() { return Buffer.concat(this.parts); }
}

class Reader {
    constructor(buffer) { this.b = buffer; this.at = 0; }
    _num(size, method) { const v = this.b[method](this.at); this.at += size; return v; }
    byte() { return this._num(1, 'readUInt8'); }
    bool() { return this.byte() !== 0; }
    int() { return this._num(4, 'readInt32BE'); }
    id() { return this._num(8, 'readBigUInt64BE'); }
    string() { const n = this.int(); const s = this.b.toString('utf8', this.at, this.at + n); this.at += n; return s; }
    location() { return { typeTag: this.byte(), type: this.id(), method: this.id(), index: this.id() }; }
    raw(tag) {
        switch (tag) {
        case 'V': return { tag, v: null };
        case 'Z': return { tag, v: this.bool() };
        case 'B': return { tag, v: this._num(1, 'readInt8') };
        case 'C': return { tag, v: this._num(2, 'readUInt16BE') };
        case 'S': return { tag, v: this._num(2, 'readInt16BE') };
        case 'I': return { tag, v: this._num(4, 'readInt32BE') };
        case 'F': return { tag, v: this._num(4, 'readFloatBE') };
        case 'D': return { tag, v: this._num(8, 'readDoubleBE') };
        case 'J': return { tag, v: this._num(8, 'readBigInt64BE') };
        default: return { tag, v: this.id() };
        }
    }
    value() { return this.raw(String.fromCharCode(this.byte())); }
    list(each) { const n = this.int(); const out = []; for (let i = 0; i < n; i++) out.push(each(this)); return out; }
}

class JdwpError extends Error { constructor(code) { super(ERRORS[code] || 'JDWP error ' + code); this.code = code; } }

/** The connection and the commands. onEvents(suspendPolicy, events) and onClose() are set by the owner. */
class Vm {
    constructor() {
        this.pending = new Map();
        this.next = 1;
        this.buffer = Buffer.alloc(0);
        this.ready = false;
        this.closed = false;
        this.cache = new Map();
        this.onEvents = () => {};
        this.onClose = () => {};
    }

    /** Opens the port. Resolves with its number; the JVM connects later. */
    listen() {
        return new Promise((resolve, reject) => {
            this.server = net.createServer((socket) => { this.server.close(); this._attach(socket); });
            this.server.maxConnections = 1;
            this.server.once('error', reject);
            this.server.listen(0, '127.0.0.1', () => resolve(this.server.address().port));
        });
    }
    _attach(socket) {
        this.socket = socket;
        socket.setNoDelay(true);
        socket.on('data', (d) => this._read(d));
        socket.on('error', () => { /* 'close' follows */ });
        socket.on('close', () => this.close());
        socket.write(HANDSHAKE);
    }
    close() {
        if (this.closed) return;
        this.closed = true;
        try { this.server.close(); } catch (_) { /* already closed */ }
        if (this.socket) this.socket.destroy();
        for (const { reject } of this.pending.values()) reject(new JdwpError(112));
        this.pending.clear();
        this.onClose();
    }

    _read(data) {
        this.buffer = this.buffer.length ? Buffer.concat([this.buffer, data]) : data;
        if (!this.ready) {
            if (this.buffer.length < HANDSHAKE.length) return;
            if (this.buffer.toString('latin1', 0, HANDSHAKE.length) !== HANDSHAKE) { this.close(); return; }
            this.buffer = this.buffer.subarray(HANDSHAKE.length);
            this.ready = true;
        }
        while (this.buffer.length >= 11 && !this.closed) {
            const size = this.buffer.readUInt32BE(0);
            if (this.buffer.length < size) return;
            const packet = this.buffer.subarray(0, size);
            this.buffer = this.buffer.subarray(size);
            if (packet[8] & 0x80) {
                const id = packet.readUInt32BE(4);
                const waiting = this.pending.get(id);
                this.pending.delete(id);
                const error = packet.readUInt16BE(9);
                if (!waiting) continue;
                if (error) waiting.reject(new JdwpError(error)); else waiting.resolve(new Reader(packet.subarray(11)));
            } else if (packet[9] === 64 && packet[10] === 100) this._events(new Reader(packet.subarray(11)));
        }
    }
    _events(r) {
        const policy = r.byte();
        const events = r.list(() => {
            const e = { kind: r.byte(), request: r.int() };
            if (e.kind === EVENT.VM_DEATH) return e;
            e.thread = r.id();
            if (e.kind === EVENT.CLASS_PREPARE) return Object.assign(e, { typeTag: r.byte(), type: r.id(), signature: r.string(), status: r.int() });
            if ([EVENT.STEP, EVENT.BREAKPOINT, EVENT.EXCEPTION].includes(e.kind)) e.location = r.location();
            if (e.kind === EVENT.EXCEPTION) { e.exception = r.value(); e.caughtAt = r.location(); }
            return e;
        });
        this.onEvents(policy, events);
    }

    send(set, command, fill = () => {}) {
        if (this.closed || !this.ready) return Promise.reject(new JdwpError(112));
        const w = new Writer();
        fill(w);
        const body = w.done();
        const head = Buffer.alloc(11);
        const id = this.next++;
        head.writeUInt32BE(body.length + 11, 0);
        head.writeUInt32BE(id, 4);
        head[9] = set;
        head[10] = command;
        return new Promise((resolve, reject) => {
            this.pending.set(id, { resolve, reject });
            this.socket.write(Buffer.concat([head, body]));
        });
    }
    /** Remembers answers that never change, such as the members of a class. */
    _once(key, load) {
        if (!this.cache.has(key)) this.cache.set(key, load().catch((e) => { this.cache.delete(key); throw e; }));
        return this.cache.get(key);
    }

    /* ---------- virtual machine and threads ---------- */
    suspend() { return this.send(1, 8); }
    resume() { return this.send(1, 9); }
    resumeThread(thread) { return this.send(11, 3, w => w.id(thread)); }
    threads() { return this.send(1, 4).then(r => r.list(() => r.id())); }
    threadName(thread) { return this._once('n' + thread, () => this.send(11, 1, w => w.id(thread)).then(r => r.string())); }
    frames(thread, start = 0, length = -1) { return this.send(11, 6, w => w.id(thread).int(start).int(length)).then(r => r.list(() => ({ id: r.id(), ...r.location() }))); }
    /** modifiers: functions that write one event modifier. Resolves with the request id. */
    request(kind, policy, ...modifiers) { return this.send(15, 1, w => { w.byte(kind).byte(policy); w.list(modifiers, m => m(w)); }).then(r => r.int()); }
    clear(kind, request) { return this.send(15, 2, w => w.byte(kind).int(request)); }

    /* ---------- classes ---------- */
    classes(signature) { return this.send(1, 2, w => w.string(signature)).then(r => r.list(() => ({ typeTag: r.byte(), type: r.id(), status: r.int() }))); }
    signature(type) { return this._once('s' + type, () => this.send(2, 1, w => w.id(type)).then(r => r.string())); }
    classLoader(type) { return this.send(2, 2, w => w.id(type)).then(r => ({ tag: 'l', v: r.id() })); }
    superclass(type) { return this._once('p' + type, () => this.send(3, 1, w => w.id(type)).then(r => r.id())).catch(() => 0n); }
    interfaces(type) { return this._once('i' + type, () => this.send(2, 10, w => w.id(type)).then(r => r.list(() => r.id()))); }
    fields(type) { return this._once('f' + type, () => this.send(2, 4, w => w.id(type)).then(r => r.list(() => ({ type, id: r.id(), name: r.string(), signature: r.string(), flags: r.int() })))); }
    methods(type) { return this._once('m' + type, () => this.send(2, 5, w => w.id(type)).then(r => r.list(() => ({ type, id: r.id(), name: r.string(), signature: r.string(), flags: r.int() })))); }
    variables(type, method) {
        return this._once(`v${type}/${method}`, () => this.send(6, 2, w => w.id(type).id(method)).then((r) => {
            r.int();
            return r.list(() => ({ from: r.id(), name: r.string(), signature: r.string(), length: BigInt(r.int()), slot: r.int() }));
        }));
    }
    /** The class, its superclasses and (last) every interface they implement. */
    lineage(type) {
        return this._once('l' + type, async () => {
            const chain = [];
            for (let t = type; t; t = await this.superclass(t)) chain.push(t);
            const all = [...chain];
            for (let i = 0; i < all.length; i++) for (const x of await this.interfaces(all[i])) if (!all.includes(x)) all.push(x);
            return { chain, all };
        });
    }
    staticValues(type, fields) { return this.send(2, 6, w => w.id(type).list(fields, f => w.id(f.id))).then(r => r.list(() => r.value())); }
    setStatic(type, field, value) { return this.send(3, 2, w => w.id(type).int(1).id(field.id).raw(value)); }

    /* ---------- objects ---------- */
    typeOf(object) { return this.send(9, 1, w => w.id(object)).then(r => { r.byte(); return r.id(); }); }
    values(object, fields) { return this.send(9, 2, w => w.id(object).list(fields, f => w.id(f.id))).then(r => r.list(() => r.value())); }
    setField(object, field, value) { return this.send(9, 3, w => w.id(object).int(1).id(field.id).raw(value)); }
    keep(object) { return this.send(9, 7, w => w.id(object)); }
    unkeep(object) { return this.send(9, 8, w => w.id(object)); }
    string(object) { return this.send(10, 1, w => w.id(object)).then(r => r.string()); }
    createString(text) { return this.send(1, 11, w => w.string(text)).then(r => ({ tag: 's', v: r.id() })); }
    arrayLength(array) { return this.send(13, 1, w => w.id(array)).then(r => r.int()); }
    arrayValues(array, first, count) {
        if (!count) return Promise.resolve([]);
        return this.send(13, 2, w => w.id(array).int(first).int(count)).then((r) => { const tag = String.fromCharCode(r.byte()); return r.list(() => (PRIMITIVES.includes(tag) ? r.raw(tag) : r.value())); });
    }
    createArray(type, length) { return this.send(4, 1, w => w.id(type).int(length)).then(r => r.value()); }
    setArrayValue(array, index, value) { return this.send(13, 3, w => w.id(array).int(index).int(1).raw(value)); }

    /* ---------- frames ---------- */
    thisObject(thread, frame) { return this.send(16, 3, w => w.id(thread).id(frame)).then(r => r.value()); }
    slots(thread, frame, list) { return this.send(16, 1, w => w.id(thread).id(frame).list(list, s => w.int(s.slot).byte(s.signature.charCodeAt(0)))).then(r => r.list(() => r.value())); }
    setSlot(thread, frame, slot, value) { return this.send(16, 2, w => w.id(thread).id(frame).int(1).int(slot).value(value)); }

    /* ---------- running code ---------- */
    _call(set, command, fill, args) {
        // 1: only this thread runs, so the rest of the app stays paused.
        return this.send(set, command, w => { fill(w); w.list(args, a => w.value(a)); w.int(1); }).then(r => ({ value: r.value(), exception: r.value() }));
    }
    invoke(thread, object, method, args) { return this._call(9, 6, w => w.id(object).id(thread).id(method.type).id(method.id), args); }
    invokeStatic(thread, method, args, isInterface = false) { return this._call(isInterface ? 5 : 3, isInterface ? 1 : 3, w => w.id(method.type).id(thread).id(method.id), args); }
    create(thread, constructor, args) { return this._call(3, 4, w => w.id(constructor.type).id(thread).id(constructor.id), args); }
}

/** Event modifiers for request(). */
const only = {
    thread: (thread) => (w) => w.byte(3).id(thread),
    classMatch: (pattern) => (w) => w.byte(5).string(pattern),
    classExclude: (pattern) => (w) => w.byte(6).string(pattern),
    location: (location) => (w) => w.byte(7).location(location),
    exceptions: (caught, uncaught) => (w) => w.byte(8).id(0n).bool(caught).bool(uncaught),
    step: (thread, depth) => (w) => w.byte(10).id(thread).int(1).int(STEP[depth])
};

module.exports = { Vm, JdwpError, only, EVENT, SUSPEND, STATIC, SYNTHETIC, VARARGS, PRIMITIVES };
