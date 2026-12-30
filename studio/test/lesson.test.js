/* Code help of the lesson page: one file, wrapped like a real run, with answers in the user's own positions. */
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');

const PORT = 3591;
const ROOT = path.join(__dirname, '..', '..');
let server;

async function ask(op, body) {
    const r = await fetch(`http://127.0.0.1:${PORT}/api/lesson/${op}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await r.json();
    if (!data.ok) throw new Error(data.error);
    return data.result;
}
/** "|" marks the caret. */
const at = (code, extra = {}) => ({ code: code.replace('|', ''), offset: code.indexOf('|'), ...extra });

const CLASS = (body) => `package com.ornek;\n\nimport android.app.Activity;\nimport android.os.Bundle;\nimport android.widget.TextView;\n\npublic class MainActivity extends Activity {\n    TextView textView_Sonuc; // ğüşıöç\n\n    @Override\n    protected void onCreate(Bundle savedInstanceState) {\n        super.onCreate(savedInstanceState);\n        setContentView(R.layout.activity_main);\n        textView_Sonuc = findViewById(R.id.textView_Sonuc);\n        ${body}\n    }\n}\n`;

before(async () => {
    server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
    for (let i = 0; i < 300; i++) {
        try { if ((await fetch(`http://127.0.0.1:${PORT}/api/health`)).ok) return; } catch (_) { /* not up yet */ }
        await new Promise(r => setTimeout(r, 200));
    }
    throw new Error('The server did not start');
});
after(() => server.kill());

test('an activity: completion, import edits and errors have the positions of the file', async () => {
    const c = at(CLASS('Vibrato|'));
    const r = await ask('complete', c);
    const it = r.items.find(i => i.label === 'Vibrator');
    assert.equal(it.import, 'android.os.Vibrator');
    assert.equal(c.code.slice(r.from, c.offset), 'Vibrato');

    const bad = CLASS('textView_Sonuc.yaz("ş");');
    const { diagnostics } = await ask('check', { code: bad });
    const e = diagnostics.filter(d => d.severity === 'error');
    assert.equal(e.length, 1);
    assert.match(bad.slice(e[0].start, e[0].end), /yaz/);
    assert.equal(bad.split('\n')[e[0].line - 1].trim(), 'textView_Sonuc.yaz("ş");');

    const noImport = CLASS('Button b = null;');
    const imp = await ask('imports', { code: noImport });
    assert.ok(imp.edits.some(x => /import android\.widget\.Button;/.test(x.text)));
});

test('quick code: positions start at the first line, other packages get their full name', async () => {
    const code = 'int a = 5;\nyok(a);\n';
    const { diagnostics } = await ask('check', { code, mode: 'snippet' });
    const e = diagnostics.find(d => d.severity === 'error');
    assert.equal(e.line, 2);
    assert.equal(code.slice(e.start, e.end), 'yok');

    const r = await ask('complete', at('Toast t;\nVibrato|', { mode: 'snippet' }));
    const it = r.items.find(i => i.label === 'Vibrator');
    assert.equal(it.insert, 'android.os.Vibrator');
    assert.equal(it.import, undefined);
    assert.equal(r.from, 9);
    assert.deepEqual(await ask('imports', { code, mode: 'snippet' }), { edits: [], unresolved: [] });
});

test('R.id points to the component; names inside the file can be found', async () => {
    const widgets = [{ id: 'textView_Sonuc', type: 'TextView' }];
    const d = await ask('definition', { ...at(CLASS('').replace('R.id.textView', 'R.id.text|View')), widgets });
    assert.deepEqual(d.resource, { type: 'id', name: 'textView_Sonuc' });
    const code = CLASS('textView_Sonuc.setText("a");');
    const refs = await ask('references', { code, offset: code.indexOf('textView_Sonuc;') + 2, widgets });
    assert.equal(refs.items.length, 3);
    assert.ok(refs.items.every(i => code.slice(i.start, i.end) === 'textView_Sonuc' && i.path === 'lesson.java'));
});

test('hover and parameter hints work in quick code; unknown requests are refused', async () => {
    const h = await ask('hover', at('Toast.make|Text(this, "a", Toast.LENGTH_SHORT).show();', { mode: 'snippet' }));
    assert.match(h.signature, /makeText/);
    assert.equal(h.start, 6);
    const s = await ask('signature', at('Toast.makeText(|', { mode: 'snippet' }));
    assert.ok(s.overloads.length >= 2);
    await assert.rejects(ask('nope', { code: '' }), /unknown-op/);
});

test('no lesson example has a false error', { skip: !require('node:fs').existsSync(path.join(ROOT, 'dersler', 'ornekler')) && 'no lesson pack' }, async () => {
    const { examples } = await (await fetch(`http://127.0.0.1:${PORT}/api/examples`)).json();
    assert.ok(examples.length >= 25);
    for (const e of examples) {
        const { diagnostics } = await ask('check', { code: e.code, mode: e.mode, widgets: e.widgets, client: e.id });
        assert.deepEqual(diagnostics.filter(d => d.severity === 'error').map(d => d.message), [], e.id);
    }
});
