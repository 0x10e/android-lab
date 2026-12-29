'use strict';
/* node --test studio/test/debugView.test.js  How the Debug window follows the text of the editor (no browser needed). */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const dir = path.join(__dirname, '..', '..', 'public', 'studio');
const window = { StudioCore: {}, StudioUI: {}, StudioTools: {} };
const context = vm.createContext({ window });
for (const f of ['syntax.js', 'debug.js']) vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), context, { filename: f });
const { lineMap, codeLines, inlineValues } = window.StudioDebugText;
const text = (...lines) => lines.join('\n');

test('breakpoints stay on their line while the text changes', () => {
    const a = text('class A {', '    int x;', '    void f() {', '        x = 1;', '        x = 2;', '    }', '}');
    const line = (b, l) => lineMap(a, b)(l);
    assert.equal(line(a, 4), 4);
    assert.equal(line('// new\n' + a, 4), 5, 'a line added above');
    assert.equal(line(a.replace('    int x;\n', ''), 4), 3, 'a line removed above');
    assert.equal(line(a.replace('x = 1;', 'x = 10 + 5;'), 4), 4, 'the line itself was edited');
    assert.equal(line(a.replace('        x = 1;\n', ''), 4), 0, 'the line itself was removed');
    assert.equal(line(a.replace('        x = 1;', '\n        x = 1;'), 4), 5, 'Enter at the start of the line');
    assert.equal(line(a.replace('x = 1;', 'x = 1;\n'), 5), 6, 'Enter at the end of the line above');
    assert.equal(line(a.replace('void f() {\n        x = 1;', 'void f() { x = 1;'), 4), 3, 'joined with the line above');
    assert.equal(line(a.replace(/^ {4}/gm, '  '), 4), 4, 'the file was formatted');
    // Two changes far apart, as after "organise imports" and "format" in one step.
    assert.equal(line('import b;\n' + a.replace('x = 2;', 'x = 3;\n        x = 4;'), 4), 5);
});

test('only lines with code take a breakpoint', () => {
    const src = text('package a;', 'import b.C;', '', '// note', '@Override', 'void f() {', '    /* one', '       two */', '    x();', '}');
    assert.deepEqual([...codeLines(src)], [6, 9, 10]);
});

test('values appear in the running method only, up to the paused line', () => {
    const src = text(
        'class A {', //                       1
        '    void g() { int x = 1; }', //     2
        '    void f(int a) {', //             3
        '        if (a > 1) {', //            4
        '            int x = a;', //          5
        '            b.a = this.toplam;', //  6
        '            x++;', //                7
        '            v.set(q -> {', //        8
        '                int k = x;', //      9
        '            });', //                10
        '        }', '    }', '}');
    const values = new Map([['a', '5'], ['x', '6'], ['toplam', '9'], ['k', '1']]);
    const at = (line) => Object.fromEntries(inlineValues(src, line, values));
    assert.deepEqual(at(7), { 3: 'a: 5', 4: 'a: 5', 5: 'x: 6   a: 5', 6: 'toplam: 9', 7: 'x: 6' });
    assert.deepEqual(at(9), { 9: 'k: 1   x: 6' }, 'a lambda is a method of its own');
    assert.deepEqual(at(1), {});
});
