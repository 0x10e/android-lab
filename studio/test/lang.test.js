const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { LangClient } = require('../langClient');
const { locateToolchain } = require('../../vscode-extension/lib/sdkLocator');

const ROOT = path.join(__dirname, '..', '..');
const tc = locateToolchain();
const androidJar = tc.sdk.androidJar;
const noJdk = tc.jdk.found ? false : 'no JDK installed';
const noSdk = noJdk || (androidJar ? false : 'no Android SDK installed');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-lang-'));
const FILE = 'com/ornek/app/MainActivity.java';
let c;

const newClient = (extra = {}) => new LangClient({
    java: tc.jdk.java, javac: tc.jdk.javac, cacheDir: path.join(tmp, 'önbellek ığş'),
    classpaths: { android: androidJar ? [androidJar] : [], sim: [] }, ...extra
});

const R_JAVA = {
    path: 'com/ornek/app/R.java',
    text: `package com.ornek.app;

public final class R {
    public static final class id {
        public static final int button_Kaydet = 0x7f010001;
        public static final int editText_Isim = 0x7f010002;
        public static final int textView_Sonuc = 0x7f010003;
    }
    public static final class layout {
        public static final int activity_main = 0x7f020001;
    }
}
`
};

const OGRENCI = {
    path: 'com/ornek/app/Ogrenci.java',
    text: `package com.ornek.app;

public class Ogrenci {
    private String ad;
    private int not;

    public Ogrenci(String ad, int not) {
        this.ad = ad;
        this.not = not;
    }

    public String getAd() {
        return ad;
    }

    public boolean gectiMi() {
        return not >= 50;
    }
}
`
};

const HEAD = `package com.ornek.app;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.EditText;
import android.widget.TextView;

public class MainActivity extends Activity {
    EditText editText_Isim;
    TextView textView_Sonuc;
    Button button_Kaydet;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        editText_Isim = findViewById(R.id.editText_Isim);
        textView_Sonuc = findViewById(R.id.textView_Sonuc);
        button_Kaydet = findViewById(R.id.button_Kaydet);
        String şehir = "Iğdır";
        textView_Sonuc.setText(şehir);
        `;
const TAIL = `
    }

    public void kaydet(View view) {
        textView_Sonuc.setText("Çok güzel, " + new Ogrenci("Ayşe", 70).getAd());
    }
}
`;

/** Puts body into onCreate; "|" marks the caret. */
function at(body, { head = HEAD, tail = TAIL, crlf = false } = {}) {
    let text = head + body + tail;
    if (crlf) text = text.replace(/\n/g, '\r\n');
    const offset = text.indexOf('|');
    text = text.replace('|', '');
    return { files: [R_JAVA, OGRENCI, { path: FILE, text }], path: FILE, offset, text };
}

/** Accepts a completion the way an editor does, including its imports. */
function accept(req, result, item) {
    let text = req.text.slice(0, result.from) + item.insert.replace('$0', '') + req.text.slice(result.to);
    for (const name of item.imports || (item.import ? [item.import] : [])) text = text.replace('\nimport ', `\nimport ${name};\nimport `);
    return text;
}
const withText = (req, text) => req.files.map((f) => (f.path === req.path ? { path: f.path, text } : f));
const errors = (r) => r.diagnostics.filter((d) => d.severity === 'error');
const summary = (r) => r.diagnostics.map((d) => `${d.path}:${d.line}:${d.col} ${d.code} ${d.message}`).join('\n');
const labels = (r) => r.items.map((i) => i.label);

async function complete(body, opts) {
    const req = at(body, opts);
    return { req, res: await c.complete(req) };
}

before(() => { if (!noJdk) c = newClient(); });
after(() => {
    if (c) c.dispose();
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

describe('check', { skip: noSdk }, () => {
    test('a clean project has no diagnostics', async () => {
        const r = await c.check(at('|'));
        assert.equal(summary(r), '');
        assert.equal(typeof r.ms, 'number');
    });

    test('positions are exact with Turkish text and CRLF', async () => {
        for (const crlf of [false, true]) {
            const req = at('int sayı = "yüz";| textView_Sonuc.setTxt(şehir + sayı);', { crlf });
            const [a, b, ...rest] = errors(await c.check(req));
            assert.equal(rest.length, 0);
            assert.equal(req.text.slice(a.start, a.end), '"yüz"');
            assert.equal(a.code, 'compiler.err.prob.found.req');
            assert.match(a.message, /incompatible types: java\.lang\.String cannot be converted to int|incompatible types: String cannot be converted to int/);
            const lines = req.text.slice(0, a.start).split(/\r?\n/);
            assert.deepEqual([a.line, a.col], [lines.length, lines.at(-1).length + 1]);
            assert.deepEqual([a.endLine, a.endCol], [a.line, a.col + 5]);
            assert.equal(req.text.slice(b.start, b.end), 'setTxt');
            assert.match(b.message, /cannot find symbol/);
        }
    });

    test('own warnings', async () => {
        const req = at('String a = "x"; int bos; if (a == "x") {} if (a != null) {} if (a != şehir) {} android.widget.Toast.makeText(this, a, 1); android.widget.Toast.makeText(this, a, 1).show();|',
            { head: HEAD.replace('import android.view.View;', 'import android.view.View;\nimport java.util.List;') });
        const r = await c.check(req);
        const found = r.diagnostics.map((d) => `${d.severity} ${d.code} ${req.text.slice(d.start, d.end)}`);
        assert.deepEqual(found, [
            'warning lab.unused-import import java.util.List;',
            'warning lab.unused-local bos',
            'warning lab.string-equality a == "x"',
            'warning lab.string-equality a != şehir',
            'warning lab.toast-no-show android.widget.Toast.makeText(this, a, 1)'
        ]);
    });

    test('a syntax error does not hide semantic errors in other files', async () => {
        const req = at('int x = ;|');
        const other = { path: 'com/ornek/app/Diger.java', text: 'package com.ornek.app;\n\nclass Diger {\n    int uzunluk() {\n        return "metin";\n    }\n}\n' };
        const r = await c.check({ files: [...req.files, other] });
        assert.deepEqual(errors(r).map((d) => [d.path, d.code]), [
            [FILE, 'compiler.err.illegal.start.of.expr'],
            [other.path, 'compiler.err.prob.found.req']
        ]);
    });

    test('broken code gives few errors and no follow-ups', async () => {
        for (const body of ['textView_Sonuc.setText("a")|\n        int k = 4;', 'if (şehir.isEmpty()) {|', 'textView_Sonuc.setText("a|;', 'textView_Sonuc.setText(şehir|;', '}|', 'for (int i = 0; i < |']) {
            const r = await c.check(at(body));
            const e = errors(r);
            assert.ok(e.length >= 1 && e.length <= 3, `${body}\n${summary(r)}`);
            for (const d of r.diagnostics) assert.ok(d.start < d.end, body);
        }
    });

    test('empty, blank and nonsense files', async () => {
        for (const text of ['', '\n', '   ', ')(*&^ class { if (', 'class', '"', '/*', 'package', 'import ', '\u{1F600} class A {}', '\ud800']) {
            const r = await c.check({ files: [{ path: 'A.java', text }] });
            for (const d of r.diagnostics) assert.ok(text ? d.start < d.end : d.start <= d.end, JSON.stringify(text));
        }
        assert.deepEqual((await c.check({ files: [] })).diagnostics, []);
    });

    test('at most 200 diagnostics', async () => {
        const body = Array.from({ length: 300 }, (_, i) => `int s${i} = "x";`).join('\n') + '|';
        const r = await c.check(at(body));
        assert.equal(r.diagnostics.length, 200);
    });

    test('missing abstract method marks a small range', async () => {
        const req = at('|', { head: HEAD.replace('extends Activity', 'extends Activity implements Runnable') });
        const [d, ...rest] = errors(await c.check(req));
        assert.equal(rest.length, 0);
        assert.equal(req.text.slice(d.start, d.end), 'MainActivity');
    });

    test('a newer check replaces the ones still waiting', async () => {
        const req = at('|');
        const blocker = c._request('sleep', { ms: 100 });
        const all = await Promise.all([c.check(req), c.check(req), c.check(req)]);
        await blocker;
        assert.deepEqual(all[0], { superseded: true, diagnostics: [], ms: 0 });
        assert.equal(all[1].superseded, true);
        assert.equal(all[2].superseded, undefined);
    });
});

describe('complete', { skip: noSdk }, () => {
    test('members of a field, at the end of an unfinished method', async () => {
        const { req, res } = await complete('textView_Sonuc.|');
        assert.deepEqual([res.from, res.to], [req.offset, req.offset]);
        assert.ok(res.items.length > 40 && res.items.length <= 80);
        const setText = res.items.find((i) => i.label === 'setText');
        assert.equal(setText.insert, 'setText($0)');
        assert.equal(setText.kind, 'method');
        assert.match(setText.detail, /^void setText\(CharSequence\)/);
        assert.equal(res.items.find((i) => i.label === 'getText').insert, 'getText()$0');
        assert.deepEqual(res.items.map((i) => i.sort), res.items.map((i) => i.sort).sort());
        assert.ok(!labels(res).slice(0, 20).includes('hashCode'));
    });

    test('prefix, inherited members and following statements', async () => {
        const { req, res } = await complete('button_Kaydet.setOnCl|\n        textView_Sonuc.setText("a");');
        assert.equal(req.text.slice(res.from, res.to), 'setOnCl');
        assert.equal(res.items[0].label, 'setOnClickListener');
    });

    test('chained calls and generics', async () => {
        assert.ok(labels((await complete('editText_Isim.getText().|')).res).includes('append'));
        const { res } = await complete('java.util.List<Ogrenci> l = null; l.get(0).|');
        assert.deepEqual(labels(res).slice(0, 2).sort(), ['gectiMi', 'getAd']);
        assert.equal(labels((await complete('if (editText_Isim.getText().toString().tr|')).res)[0], 'trim');
        const got = (await complete('java.util.List<Ogrenci> l = null; l.ge|')).res.items.find((i) => i.label === 'get');
        assert.equal(got.detail, 'Ogrenci get(int)');
    });

    test('private members of another class are hidden', async () => {
        const { res } = await complete('Ogrenci o = null; o.|');
        assert.ok(!labels(res).includes('ad'));
        assert.equal(res.items.at(-1).kind, 'method');
        assert.ok(labels(res).indexOf('gectiMi') < labels(res).indexOf('toString'));
    });

    test('static members, nested types, R, arrays and packages', async () => {
        assert.deepEqual(labels((await complete('findViewById(R.id.|);')).res).slice(0, 3), ['button_Kaydet', 'editText_Isim', 'textView_Sonuc']);
        const view = (await complete('View.|')).res;
        assert.ok(labels(view).includes('VISIBLE') || labels((await complete('View.VI|')).res).includes('VISIBLE'));
        assert.ok(labels((await complete('View.OnC|')).res).includes('OnClickListener'));
        assert.equal(labels((await complete('int[] d = {1}; int n = d.|')).res)[0], 'length');
        assert.equal(labels((await complete('android.wid|')).res)[0], 'widget');
        assert.ok(labels((await complete('android.widget.But|')).res).includes('Button'));
    });

    test('bare identifiers: locals, fields, methods, classes', async () => {
        assert.equal(labels((await complete('int sayac = 1; say|')).res)[0], 'sayac');
        assert.equal(labels((await complete('textV|')).res)[0], 'textView_Sonuc');
        assert.ok(labels((await complete('find|')).res).includes('findViewById'));
        assert.equal(labels((await complete('Ogr|')).res)[0], 'Ogrenci');
        assert.equal(labels((await complete('şeh|')).res)[0], 'şehir');
        const imageView = (await complete('ImageV|')).res.items[0];
        assert.deepEqual([imageView.label, imageView.kind, imageView.import], ['ImageView', 'class', 'android.widget.ImageView']);
        const button = (await complete('Butt|')).res.items[0];
        assert.deepEqual([button.label, button.import], ['Button', undefined]);
        assert.equal((await complete('ArrayLi|')).res.items[0].import, 'java.util.ArrayList');
        assert.ok((await complete('retu|')).res.items.some((i) => i.label === 'return' && i.kind === 'keyword'));
    });

    test('camel hump', async () => {
        assert.equal(labels((await complete('oCL|')).res)[0], 'OnClickListener');
        assert.equal(labels((await complete('textView_Sonuc.sTC|')).res)[0], 'setTextColor');
    });

    test('locals of lambdas, loops and anonymous classes', async () => {
        assert.equal(labels((await complete('button_Kaydet.setOnClickListener(tıklanan -> { tık| });')).res)[0], 'tıklanan');
        assert.equal(labels((await complete('for (String parca : şehir.split(" ")) { par| }')).res)[0], 'parca');
        const { res } = await complete('button_Kaydet.setOnClickListener(new View.OnClickListener() { @Override public void onClick(View v) { Toast| } });');
        assert.match(res.items[0].insert, /^Toast\.makeText\(MainActivity\.this, "\$0"/);
    });

    test('anonymous listener after new compiles once accepted', async () => {
        const { req, res } = await complete('button_Kaydet.setOnClickListener(new |);');
        assert.equal(res.items[0].label, 'OnClickListener');
        assert.equal(res.items[0].kind, 'interface');
        assert.equal(res.items[0].insert, `View.OnClickListener() {
            @Override
            public void onClick(View v) {
                $0
            }
        }`);
        assert.equal(summary(await c.check({ files: withText(req, accept(req, res, res.items[0])) })), '');

        for (const [body, name] of [
            ['Object x = new OnItemCli|; x.toString();', 'OnItemClickListener'], ['Runnable r = new Runn|; r.run();', 'Runnable'],
            ['editText_Isim.addTextChangedListener(new |);', 'TextWatcher'], ['android.widget.SeekBar b = null; b.setOnSeekBarChangeListener(new |);', 'OnSeekBarChangeListener'],
            ['java.util.Comparator<String> k = new |; k.toString();', 'Comparator'], ['java.util.List<String> l = new |; l.clear();', 'ArrayList']
        ]) {
            const x = await complete(body);
            const item = x.res.items[0];
            assert.equal(item.label, name, body);
            const r = await c.check({ files: withText(x.req, accept(x.req, x.res, item)) });
            assert.equal(errors(r).length, 0, `${item.insert}\n${summary(r)}`);
        }
        const item = (await complete('Object x = new OnItemCli|')).res.items[0];
        assert.match(item.insert, /onItemClick\(AdapterView<\?> parent, View view, int position, long id\)/);
        assert.equal(item.import, 'android.widget.AdapterView');
        const inner = (await complete('button_Kaydet.setOnClickListener(new View.OnCl|);')).res;
        assert.match(inner.items[0].insert, /^OnClickListener\(\) \{/);
    });

    test('new with a project class', async () => {
        const { res } = await complete('Ogrenci o = new |');
        assert.deepEqual([res.items[0].label, res.items[0].insert], ['Ogrenci', 'Ogrenci($0)']);
    });

    test('imports', async () => {
        const one = async (line) => (await complete('', { head: `package a;\n\n${line}`, tail: '\n\nclass A {\n}\n' })).res;
        assert.deepEqual(labels(await one('import android.wid|')), ['widget']);
        assert.equal((await one('import android.wid|;')).items[0].kind, 'package');
        assert.equal((await one('import android.widget.Butt|;')).items[0].insert, 'Button');
        assert.equal((await one('import android.widget.Butt|')).items[0].insert, 'Button;');
        assert.ok(labels(await one('import android.view.View.OnCli|')).includes('OnClickListener'));
        assert.ok(labels(await one('import com.ornek.app.|')).includes('Ogrenci'));
        assert.ok(labels(await one('import static java.lang.Math.ma|')).includes('max'));
    });

    test('overridable methods at class level', async () => {
        const head = HEAD.slice(0, HEAD.indexOf('    @Override')) + '    ';
        const { req, res } = await complete('onCr|', { head, tail: '\n}\n' });
        assert.equal(res.items[0].insert, '@Override\n    protected void onCreate(Bundle savedInstanceState) {\n        super.onCreate(savedInstanceState);\n        $0\n    }');
        assert.equal(errors(await c.check({ files: withText(req, accept(req, res, res.items[0])) })).length, 0);
        const open = (await complete('|', { head, tail: '\n}\n' })).res;
        for (const n of ['onCreate', 'onStart', 'onResume', 'onPause', 'onBackPressed', 'onCreateOptionsMenu']) assert.ok(labels(open).includes(n), n);
        const typed = (await complete('@Override\n    protected void onCr|', { head, tail: '\n}\n' }));
        assert.match(typed.res.items[0].insert, /^onCreate\(Bundle savedInstanceState\) \{/);
        assert.equal(errors(await c.check({ files: withText(typed.req, accept(typed.req, typed.res, typed.res.items[0])) })).length, 0);
        assert.ok(!labels((await complete('|', { head: HEAD + '\n    }\n\n    ', tail: '\n}\n' })).res).includes('kaydet'));
    });

    test('statement snippets', async () => {
        for (const [prefix, start] of Object.entries({
            Toast: 'Toast.makeText(this, "$0", Toast.LENGTH_SHORT).show();', Log: 'Log.d("MainActivity", "$0");', fori: 'for (int i = 0; i < $0; i++) {',
            for: 'for (', if: 'if ($0) {', ifelse: 'if ($0) {', while: 'while ($0) {', switch: 'switch ($0) {', sout: 'System.out.println($0);',
            trycatch: 'try {', fbc: 'Button button = (Button) findViewById(R.id.$0);'
        })) {
            const item = (await complete(`${prefix}|`)).res.items.find((i) => i.label === prefix && i.kind === 'snippet');
            assert.ok(item && item.insert.startsWith(start), prefix);
        }
        assert.ok(!(await complete('int x = fori|')).res.items.some((i) => i.kind === 'snippet'));
    });

    test('nothing inside strings and comments', async () => {
        for (const body of ['String s = "textView_Sonuc.|";', '// textView_Sonuc.|', '/* tex| */', 'String s = "tex|']) {
            assert.deepEqual((await complete(body)).res.items, [], body);
        }
    });

    test('CRLF and every caret position of a real file', async () => {
        const { req, res } = await complete('textView_Sonuc.setT|', { crlf: true });
        assert.equal(req.text.slice(res.from, res.to), 'setT');
        assert.equal(res.items[0].label, 'setText');
        const { files, text } = at('|');
        for (let offset = 0; offset <= text.length; offset += 97) {
            const r = await c.complete({ files, path: FILE, offset });
            assert.ok(r.from <= r.to && r.to === offset && Array.isArray(r.items));
        }
    });
});

describe('navigation', { skip: noSdk }, () => {
    test('hover', async () => {
        const req = at('textView_Sonuc.set|Text("a");');
        const h = await c.hover(req);
        assert.equal(req.text.slice(h.start, h.end), 'setText');
        assert.deepEqual([h.signature, h.kind, h.owner], ['void setText(CharSequence text)', 'method', 'android.widget.TextView']);
        assert.equal((await c.hover(at('new Ogr|enci("a", 1);'))).signature, 'Ogrenci(String ad, int not)');
        assert.equal((await c.hover(at('şe|hir.trim();'))).signature, 'String şehir');
        assert.equal(await c.hover(at('String q = "set|Text";')), null);
        assert.equal(await c.hover(at('yok|tur.yok();')), null);
    });

    test('definition', async () => {
        const local = at('şe|hir.trim();');
        const d = await c.definition(local);
        assert.equal(local.text.slice(d.start - 7, d.end), 'String şehir');
        const ctor = await c.definition(at('new Ogr|enci("a", 1);'));
        assert.deepEqual([ctor.path, OGRENCI.text.slice(ctor.start, ctor.end + 10)], [OGRENCI.path, 'Ogrenci(String ad']);
        const id = await c.definition(at('int k = R.id.button_K|aydet;'));
        assert.deepEqual([id.path, R_JAVA.text.slice(id.start, id.end)], [R_JAVA.path, 'button_Kaydet']);
        assert.deepEqual(await c.definition(at('textView_Sonuc.set|Text("a");')),
            { external: true, owner: 'android.widget.TextView', signature: 'void setText(CharSequence text)' });
        assert.equal(await c.definition(at('int q = 1; |  ')), null);
    });

    test('signature help in unfinished calls', async () => {
        const s = await c.signature(at('android.widget.Toast.makeText(this, |'));
        assert.equal(s.param, 1);
        assert.equal(s.overloads.length, 2);
        assert.deepEqual(s.overloads[1].params, ['Context context', 'CharSequence text', 'int duration']);
        const typed = await c.signature(at('android.widget.Toast.makeText(this, "Merhaba, dünya", |'));
        assert.equal(typed.param, 2);
        assert.equal(typed.overloads[typed.active].params[1], 'CharSequence text');
        const inner = await c.signature(at('textView_Sonuc.setText(String.valueOf(şehir.length(), |));'));
        assert.match(inner.overloads[0].label, /valueOf/);
        assert.deepEqual((await c.signature(at('new Ogrenci("a", |)'))).overloads, [{ label: 'Ogrenci(String ad, int not)', params: ['String ad', 'int not'] }]);
        assert.equal((await c.signature(at('kaydet(|)'))).param, 0);
        assert.equal(await c.signature(at('if (|)')), null);
        assert.equal(await c.signature(at('int k = 3;|')), null);
    });

    const rename = (files, r, name) => files.map((f) => {
        let { text } = f;
        for (const i of r.items.filter((x) => x.path === f.path).sort((a, b) => b.start - a.start)) text = text.slice(0, i.start) + name + text.slice(i.end);
        return { path: f.path, text };
    });

    test('rename leaves same-named symbols alone', async () => {
        const other = { path: 'com/ornek/app/Sehir.java', text: 'package com.ornek.app;\n\nclass Sehir {\n    String ad;\n\n    String getAd() {\n        return ad + new Ogrenci("getAd", 1).getAd();\n    }\n}\n' };
        const files = [...at('|').files, other];
        const r = await c.references({ files, path: OGRENCI.path, offset: OGRENCI.text.indexOf('getAd') + 2 });
        assert.deepEqual([r.name, r.kind, r.canRename], ['getAd', 'method', true]);
        assert.deepEqual(r.items.map((i) => [i.path, i.isDefinition]), [[OGRENCI.path, true], [FILE, false], [other.path, false]]);
        for (const i of r.items) assert.equal(files.find((f) => f.path === i.path).text.slice(i.start, i.end), 'getAd');
        const renamed = rename(files, r, 'adıGetir');
        assert.equal(errors(await c.check({ files: renamed })).length, 0);
        assert.match(renamed.at(-1).text, /String getAd\(\) \{\n        return ad \+ new Ogrenci\("getAd", 1\)\.adıGetir\(\);/);

        const field = await c.references({ files, path: OGRENCI.path, offset: OGRENCI.text.indexOf('ad;') });
        assert.deepEqual(field.items.map((i) => i.path), [OGRENCI.path, OGRENCI.path, OGRENCI.path]);
        assert.equal(errors(await c.check({ files: rename(files, field, 'isim') })).length, 0);
    });

    test('classes with constructors and imports; overriding methods', async () => {
        const files = [
            { path: 'model/Sekil.java', text: 'package model;\n\npublic abstract class Sekil {\n    public Sekil() {\n    }\n\n    public abstract double alan();\n}\n' },
            { path: 'model/Kare.java', text: 'package model;\n\npublic class Kare extends Sekil {\n    @Override\n    public double alan() {\n        return 4;\n    }\n\n    @Override\n    public String toString() {\n        return "Sekil";\n    }\n}\n' },
            { path: 'app/Ana.java', text: 'package app;\n\nimport model.Kare;\nimport model.Sekil;\n\nclass Ana {\n    double topla(Sekil a) {\n        Sekil b = new Kare();\n        return a.alan() + b.alan();\n    }\n}\n' }
        ];
        const cls = await c.references({ files, path: 'app/Ana.java', offset: files[2].text.indexOf('Sekil a') });
        assert.deepEqual([cls.kind, cls.canRename, cls.items.length], ['class', true, 6]);
        const next = rename(files, cls, 'Cisim');
        next[0].path = 'model/Cisim.java';
        assert.equal(summary(await c.check({ files: next })), '');
        const method = await c.references({ files, path: 'model/Kare.java', offset: files[1].text.indexOf('alan') });
        assert.equal(method.items.length, 4);
        assert.equal(method.items.filter((i) => i.isDefinition).length, 2);
        const lib = await c.references({ files, path: 'model/Kare.java', offset: files[1].text.indexOf('toString') });
        assert.equal(lib.canRename, false);
        assert.equal(await c.references({ files, path: 'app/Ana.java', offset: 0 }), null);
    });
});

describe('imports', { skip: noSdk }, () => {
    const apply = (text, edits) => [...edits].sort((a, b) => b.start - a.start).reduce((t, e) => t.slice(0, e.start) + e.text + t.slice(e.end), text);

    test('adds, removes, sorts and reports ambiguous names', async () => {
        for (const eol of ['\n', '\r\n']) {
            const text = `package com.ornek.app;

import java.util.Map;
import android.widget.Button;
import android.app.Activity;

public class MainActivity extends Activity {
    Button b;
    List<Date> l = new ArrayList<>();
    OnClickListener dinleyici;
    Yok yok;

    void göster(View v) {
        Toast.makeText(this, "ığüşöç", Toast.LENGTH_LONG).show();
        startActivity(new Intent(this, MainActivity.class));
    }
}
`.replace(/\n/g, eol);
            const req = { files: [R_JAVA, { path: FILE, text }], path: FILE };
            const r = await c.imports(req);
            const out = apply(text, r.edits);
            assert.equal(out.split(eol + eol)[1].replace(/\r/g, ''), ['android.app.Activity', 'android.content.Intent', 'android.view.View',
                'android.widget.Button', 'android.widget.Toast', 'java.util.ArrayList', 'java.util.Date', 'java.util.List'].map((n) => `import ${n};`).join('\n'));
            assert.deepEqual(r.unresolved.map((u) => u.name), ['OnClickListener', 'Yok']);
            assert.ok(r.unresolved[0].candidates.includes('android.view.View.OnClickListener'));
            assert.equal(text.slice(r.unresolved[0].start, r.unresolved[0].end), 'OnClickListener');
            assert.deepEqual((await c.imports({ files: [R_JAVA, { path: FILE, text: out }], path: FILE })).edits, []);
        }
    });

    test('files without imports, and tidy files stay as they are', async () => {
        const text = 'package a;\n\nclass A {\n    Button b;\n}\n';
        const r = await c.imports({ files: [{ path: 'a/A.java', text }], path: 'a/A.java' });
        assert.equal(apply(text, r.edits), 'package a;\n\nimport android.widget.Button;\n\nclass A {\n    Button b;\n}\n');
        assert.deepEqual(await c.imports(at('|')), { edits: [], unresolved: [] });
    });
});

describe('compile', { skip: noSdk }, () => {
    test('writes class files only when the project is fine', async () => {
        const outDir = path.join(tmp, 'classes');
        const ok = await c.compile({ files: at('button_Kaydet.setOnClickListener(v -> kaydet(v));|').files, outDir });
        assert.equal(ok.ok, true, summary(ok));
        assert.equal(typeof ok.ms, 'number');
        for (const f of ['MainActivity', 'Ogrenci', 'R', 'R$id', 'R$layout']) assert.ok(fs.existsSync(path.join(outDir, 'com/ornek/app', `${f}.class`)), f);
        const bytes = fs.readFileSync(path.join(outDir, 'com/ornek/app/Ogrenci.class'));
        assert.equal(bytes.readUInt16BE(6), 55); // Java 11
        assert.ok(bytes.includes('LocalVariableTable'));

        const bad = path.join(tmp, 'bad');
        const r = await c.compile({ files: at('int x = "a";|').files, outDir: bad });
        assert.equal(r.ok, false);
        assert.equal(errors(r)[0].code, 'compiler.err.prob.found.req');
        assert.ok(!fs.existsSync(bad));
    });
});

describe('without Android', { skip: noJdk }, () => {
    test('sim classpath: check, compile and run', async () => {
        const files = [{ path: 'Ana.java', text: 'public class Ana {\n    public static void main(String[] args) {\n        System.out.println("Günaydın İstanbul");\n    }\n}\n' }];
        const outDir = path.join(tmp, 'sim çıktı');
        assert.equal((await c.compile({ files, cp: 'sim', outDir })).ok, true);
        assert.equal(execFileSync(tc.jdk.java, ['-Dstdout.encoding=UTF-8', '-Dfile.encoding=UTF-8', '-cp', '.', 'Ana'], { cwd: outDir, encoding: 'utf8' }).trim(), 'Günaydın İstanbul');
        const r = await c.complete({ files, cp: 'sim', path: 'Ana.java', offset: files[0].text.indexOf('println') + 2 });
        assert.equal(r.items[0].label, 'println');
        assert.equal(r.items[0].insert, 'println'); // the parentheses are already there
    });

    test('outline of a broken file', async () => {
        const text = 'package a;\r\nimport x.Y;\r\npublic class Araç extends Taşıt implements Runnable {\r\n    private static final int HIZ = 5, YAKIT;\r\n    enum Renk { MAVİ }\r\n    public Araç(int a) { }\r\n    @Override\r\n    protected List<String> liste(int[] x, String... y) { return null; }\r\n    interface Dinleyici { void oldu(); }\r\n    void yarım( { int k = \r\n';
        const o = await c.outline({ files: [{ path: 'a/Araç.java', text }], path: 'a/Araç.java' });
        assert.equal(o.length, 1);
        const cls = o[0];
        assert.deepEqual([cls.name, cls.kind, cls.detail, cls.modifiers], ['Araç', 'class', 'extends Taşıt implements Runnable', ['public']]);
        const kids = cls.children.map((k) => `${k.kind} ${k.name} ${k.detail}`);
        assert.deepEqual(kids.slice(0, 6), ['field HIZ int', 'field YAKIT int', 'enum Renk ', 'constructor Araç (int a)',
            'method liste (int[] x, String... y): List<String>', 'interface Dinleyici ']);
        assert.deepEqual(cls.children[0].modifiers, ['private', 'static', 'final']);
        const walk = (l) => l.forEach((n) => {
            assert.equal(text.slice(n.nameStart, n.nameEnd), n.name);
            assert.ok(n.start <= n.nameStart && n.nameEnd <= n.end);
            walk(n.children);
        });
        walk(o);
        assert.deepEqual(await c.outline({ files: [{ path: 'b', text: '' }], path: 'b' }), []);
    });

    test('format keeps every example as it is, and restores lost indentation', { skip: !fs.existsSync(path.join(ROOT, 'dersler', 'ornekler')) && 'no lesson pack' }, async () => {
        const dir = path.join(ROOT, 'dersler', 'ornekler');
        for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.java'))) {
            const text = fs.readFileSync(path.join(dir, f), 'utf8');
            const once = (await c.format({ text })).text;
            assert.equal((await c.format({ text: once })).text, once, f);
            const flat = text.replace(/^[ \t]+/gm, '').replace(/\n\n/g, '\n\n\n\n');
            assert.equal((await c.format({ text: flat })).text, once, f);
        }
    });

    test('format rules', async () => {
        const ugly = `class A{
int x=-1,y=+2;


/* blok */
List<Map<String,int[]>> l=new ArrayList<>(); // iki  boşluk
void m(int a,String...b)throws Exception{if(a>1&&!(b==null)){return;}
else if(a<2){x++;}
else
x--;
for(int i=0;i<10;i++){System.out.println((int)3.5+"a,b=c"+(-a));}
for(String s:b)foo (s);
Runnable r=()->{x=x>>2;x>>>=1;};
switch(a){case 1:x=1;
break;
default:y=a>1?2:3;}
btn.setOnClickListener(new View.OnClickListener(){
@Override public void onClick(View v){
do{x+=1;}
while(x<5);
try{m(1);}
catch(Exception e){y=0;}
finally{x=0;}
}});
String t="a"+
"b";
}
}`;
        const nice = `class A {
    int x = -1, y = +2;

    /* blok */
    List<Map<String, int[]>> l = new ArrayList<>(); // iki  boşluk
    void m(int a, String... b) throws Exception {
        if (a > 1 && !(b == null)) {
            return;
        } else if (a < 2) {
            x++;
        } else
            x--;
        for (int i = 0; i < 10; i++) {
            System.out.println((int) 3.5 + "a,b=c" + (-a));
        }
        for (String s : b) foo(s);
        Runnable r = () -> {
            x = x >> 2;
            x >>>= 1;
        };
        switch (a) {
            case 1: x = 1;
                break;
            default: y = a > 1 ? 2 : 3;
        }
        btn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                do {
                    x += 1;
                } while (x < 5);
                try {
                    m(1);
                } catch (Exception e) {
                    y = 0;
                } finally {
                    x = 0;
                }
            }
        });
        String t = "a" +
                "b";
    }
}
`;
        assert.equal((await c.format({ text: ugly })).text, nice);
        assert.equal((await c.format({ text: nice })).text, nice);
        assert.equal((await c.format({ text: ugly.replace(/\n/g, '\r\n') })).text, nice.replace(/\n/g, '\r\n'));
    });

    test('format never touches literals, text blocks or broken code', async () => {
        const block = 'class A {\nString s = """\n   a  "x"\n     b=c\n   """;\nchar c = \'"\';\n}\n';
        const out = (await c.format({ text: block })).text;
        assert.ok(out.includes('"""\n   a  "x"\n     b=c\n   """'));
        assert.ok(out.includes("    char c = '\"';"));
        for (const text of ['class A { void m( { }', '', '\n', 'int x = "', '}{', 'class A {\n  // açık\n  /* ']) {
            assert.equal((await c.format({ text })).text, text);
        }
    });

    test('an exception is an error response, not a crash', async () => {
        await c.format({ text: 'class A {}' });
        const { proc } = c;
        await assert.rejects(c._request('fail', {}), /requested failure/);
        await assert.rejects(c.outline({ files: [], path: 'yok.java' }), /No such file/);
        assert.equal((await c.format({ text: 'class A{}' })).text, 'class A {}\n');
        assert.equal(c.proc, proc);
    });

    test('a crash in the middle of a request is recovered', async () => {
        const slow = c._request('sleep', { ms: 300 });
        const queued = c.format({ text: 'class B{}' });
        while (!c.active) await new Promise((r) => setImmediate(r));
        const dead = c.proc;
        dead.kill('SIGKILL');
        assert.equal(await slow, true);
        assert.equal((await queued).text, 'class B {}\n');
        assert.notEqual(c.proc, dead);
        c.proc.kill('SIGKILL'); // while idle
        assert.equal((await c.format({ text: 'class C{}' })).text, 'class C {}\n');
    });

    test('a timeout rejects, and the next request gets a new process', async () => {
        await c.format({ text: '' });
        const old = c.proc;
        c.timeout = 200;
        const slow = c._request('sleep', { ms: 60000 });
        await assert.rejects(slow, /timed out after 200 ms/);
        c.timeout = 15000;
        assert.equal((await c.format({ text: 'class D{}' })).text, 'class D {}\n');
        assert.notEqual(c.proc, old);
    });

    test('dispose rejects open requests, and a missing java is reported', async () => {
        const d = newClient();
        const p = d.format({ text: 'class A{}' });
        const q = d.format({ text: 'class A{}' });
        d.dispose();
        await assert.rejects(p, /disposed/);
        await assert.rejects(q, /disposed/);
        await assert.rejects(d.format({ text: '' }), /disposed/);
        const e = newClient({ java: path.join(tmp, 'yok', 'java') });
        await assert.rejects(e.format({ text: 'class A{}' }));
        e.dispose();
    });
});

test('warm timings', { skip: noSdk }, async (t) => {
    const extra = Array.from({ length: 2 }, (_, i) => ({ path: `com/ornek/app/Ek${i}.java`, text: OGRENCI.text.replace(/Ogrenci/g, `Ek${i}`) }));
    const time = async (n, fn) => {
        const all = [];
        for (let i = 0; i < n; i++) {
            const t0 = performance.now();
            await fn(i);
            all.push(performance.now() - t0);
        }
        return all.sort((a, b) => a - b)[Math.floor(n / 2)];
    };
    // the changing number defeats the cache of analysed projects
    const run = (op, body) => (i) => { const req = at(`int n${i} = ${i}; ${body}`); return c[op]({ ...req, files: [...req.files, ...extra] }); };
    await time(15, run('check', '|'));
    const check = await time(15, run('check', '|'));
    const member = await time(15, run('complete', 'textView_Sonuc.|'));
    const bare = await time(15, run('complete', 'Te|'));
    const text = `warm medians on 5 files: check ${check.toFixed(0)} ms, complete after dot ${member.toFixed(0)} ms, complete identifier ${bare.toFixed(0)} ms`;
    t.diagnostic(text);
    console.log(text);
    // generous, because other work may be running on the machine; the goal is 150 ms
    assert.ok(check < 600 && member < 600 && bare < 800, text);
});
