'use strict';
/* Reads from compiled classes which source lines have code, so breakpoints can be checked before a class is loaded. */
const fs = require('fs');
const path = require('path');

/** Operand bytes after each opcode; -1: tableswitch, lookupswitch and wide, which have a variable size. */
const OPERANDS = (() => {
    const n = new Array(256).fill(0);
    const set = (size, ...codes) => codes.forEach((c) => { n[c] = size; });
    const range = (size, a, b) => { for (let c = a; c <= b; c++) n[c] = size; };
    set(1, 0x10, 0x12, 0xa9, 0xbc);
    range(1, 0x15, 0x19);
    range(1, 0x36, 0x3a);
    set(2, 0x11, 0x13, 0x14, 0x84, 0xbb, 0xbd, 0xc0, 0xc1, 0xc6, 0xc7);
    range(2, 0x99, 0xa8);
    range(2, 0xb2, 0xb8);
    set(4, 0xb9, 0xba, 0xc8, 0xc9);
    set(3, 0xc5);
    set(-1, 0xaa, 0xab, 0xc4);
    return n;
})();
const isBranch = (op) => (op >= 0x99 && op <= 0xb1) || op === 0xbf || (op >= 0xc6 && op <= 0xc9);

/** Positions right after a jump or return: a new block of code starts there. */
function blockStarts(code) {
    const out = [];
    for (let pc = 0; pc < code.length;) {
        const op = code[pc];
        let size = 1 + OPERANDS[op];
        if (op === 0xc4) size = code[pc + 1] === 0x84 ? 6 : 4;
        else if (size === 0) {
            const at = (pc + 4) & ~3;
            size = at - pc + (op === 0xaa ? 12 + 4 * (code.readInt32BE(at + 8) - code.readInt32BE(at + 4) + 1) : 8 + 8 * code.readInt32BE(at + 4));
        }
        pc += size;
        if (isBranch(op)) out.push(pc);
    }
    return out;
}

/** { name, source, methods: [{ name, signature, lines: [{ pc, line }], stops: Map(line -> [pc]) }] } */
function readClass(b) {
    let at = 8;
    const u1 = () => b[at++];
    const u2 = () => { at += 2; return b.readUInt16BE(at - 2); };
    const u4 = () => { at += 4; return b.readUInt32BE(at - 4); };
    const skip = (n) => { at += n; };
    const pool = [null];
    for (let i = 1, n = u2(); i < n; i++) {
        const tag = u1();
        if (tag === 1) { const len = u2(); pool[i] = b.toString('utf8', at, at + len); at += len; }
        else if (tag === 7) pool[i] = { ref: u2() };
        else if (tag === 5 || tag === 6) { at += 8; i++; }
        else at += [8, 16, 19, 20].includes(tag) ? 2 : tag === 15 ? 3 : 4;
    }
    u2();
    const name = pool[pool[u2()].ref].replace(/\//g, '.');
    u2();
    skip(u2() * 2);
    const attributes = (read) => { for (let n = u2(); n > 0; n--) { const key = pool[u2()]; const end = u4() + at; read(key, end); at = end; } };
    const methods = [];
    let source = '';
    for (const kind of ['field', 'method']) {
        for (let n = u2(); n > 0; n--) {
            u2();
            const m = { name: pool[u2()], signature: pool[u2()], lines: [], stops: new Map() };
            attributes((key) => {
                if (key !== 'Code') return;
                u4();
                const size = u4();
                const code = b.subarray(at, at + size);
                at += size;
                skip(u2() * 8);
                attributes((k) => { if (k === 'LineNumberTable') for (let c = u2(); c > 0; c--) m.lines.push({ pc: u2(), line: u2() }); });
                m.lines.sort((x, y) => x.pc - y.pc);
                const starts = blockStarts(code);
                for (const { pc, line } of m.lines) {
                    const list = m.stops.get(line) || [];
                    // A call written over several lines comes back to its first line: that is one stop, a loop is many.
                    if (!list.length || starts.some(s => s > list[list.length - 1] && s <= pc)) m.stops.set(line, [...list, pc]);
                }
            });
            if (kind === 'method' && m.lines.length) methods.push(m);
        }
    }
    attributes((key) => { if (key === 'SourceFile') source = pool[u2()]; });
    return { name, source, methods };
}

/** Every class below a folder. */
function readClasses(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const full = path.join(dir, e.name);
        return e.isDirectory() ? readClasses(full) : e.name.endsWith('.class') ? [readClass(fs.readFileSync(full))] : [];
    });
}

module.exports = { readClass, readClasses };
