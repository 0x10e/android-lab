'use strict';
// The persistent Android runtime (android-sdk/src/com/lab/LabSession.java + studio/appSession.js), with real JVMs.
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { AppSession } = require('../appSession');
const { findJdk } = require('../../vscode-extension/lib/sdkLocator');
const { AndroidRunner } = require('../../vscode-extension/lib/androidRunner');

const ROOT = path.join(__dirname, '..', '..');
const SDK_SRC = path.join(ROOT, 'android-sdk', 'src');
const jdk = findJdk();
const skip = jdk.found ? false : 'no JDK installed';
const PKG = 'com.ornek.deneme';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-session-'));
const sdkBuildDir = path.join(tmp, 'sdk');
const sessions = [];

/* ---------- small project builder ---------- */

const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : e.name.endsWith('.java') ? [path.join(dir, e.name)] : []);

function javac(args) {
    const r = spawnSync(jdk.javac, ['-encoding', 'UTF-8', '-nowarn', '-proc:none', ...args], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 0, r.stderr || String(r.error));
}

/** View node: V('Button', { id: 'ok', text: 'Tamam', 'app:x': '1' }, child, ...) */
function V(tag, attrs = {}, ...children) {
    const raw = {};
    for (const [k, v] of Object.entries(attrs)) {
        if (k === 'id') raw['android:id'] = '@+id/' + v;
        else raw[k.includes(':') || k === 'style' ? k : 'android:' + k] = v;
    }
    if (!raw['android:layout_width']) raw['android:layout_width'] = 'match_parent';
    if (!raw['android:layout_height']) raw['android:layout_height'] = 'wrap_content';
    return { tag, attrs: raw, children };
}

let projects = 0;
/** activities: { MainActivity: 'class body' }; the first one is the launcher. res: { layouts, strings, menus, ... } without ids. */
function project(activities, res = {}, extraJava = {}) {
    let next = 0x7f000001;
    const table = (o, make) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, { id: next++, ...make(v) }]));
    const ids = {};
    const collect = (n) => {
        const m = /^@\+?id\/(\w+)$/.exec(n.attrs['android:id'] || '');
        if (m) ids[m[1]] = ids[m[1]] || next++;
        n.children.forEach(collect);
    };
    Object.values(res.layouts || {}).forEach(collect);
    const menuItems = (items) => items.map((i) => {
        ids[i.idName] = ids[i.idName] || next++;
        return { showAsAction: 'never', icon: '', ...i, id: ids[i.idName], ...(i.items ? { items: menuItems(i.items) } : {}) };
    });
    const spec = {
        packageName: PKG, appName: 'Deneme Uygulaması', launcherActivity: `${PKG}.${Object.keys(activities)[0]}`,
        activities: Object.keys(activities).map((n) => ({ fqName: `${PKG}.${n}`, label: n === 'MainActivity' ? '' : n })),
        layouts: table(res.layouts, (tree) => ({ tree })),
        menus: table(res.menus, (items) => ({ items: menuItems(items) })),
        strings: table(res.strings, (value) => ({ value })),
        colors: table(res.colors, (value) => ({ value })),
        dimens: table(res.dimens, (value) => ({ value })),
        integers: table(res.integers, (value) => ({ value })),
        bools: table(res.bools, (value) => ({ value })),
        arrays: table(res.arrays, (items) => ({ items })),
        drawables: table(res.drawables, () => ({})),
        ids
    };
    const rClass = (name, t) => `public static final class ${name} { ${Object.entries(t).map(([k, v]) => `public static final int ${k} = ${v.id || v};`).join(' ')} }`;
    const sources = {
        R: `package ${PKG};\npublic final class R {\n${[['id', ids], ['layout', spec.layouts], ['menu', spec.menus], ['string', spec.strings], ['color', spec.colors],
            ['dimen', spec.dimens], ['integer', spec.integers], ['bool', spec.bools], ['array', spec.arrays], ['drawable', spec.drawables]].map(([n, t]) => rClass(n, t)).join('\n')}\n}\n`,
        ...extraJava
    };
    for (const [name, body] of Object.entries(activities)) {
        sources[name] = `package ${PKG};\n${IMPORTS}\npublic class ${name} extends AppCompatActivity {\n${body}\n}\n`;
    }
    const dir = path.join(tmp, 'p' + ++projects);
    const classesDir = path.join(dir, 'classes');
    const files = Object.entries(sources).map(([name, text]) => {
        const f = path.join(dir, 'src', ...PKG.split('.'), name + '.java');
        fs.mkdirSync(path.dirname(f), { recursive: true });
        fs.writeFileSync(f, text);
        return f;
    });
    fs.mkdirSync(classesDir, { recursive: true });
    javac(['-g', '-cp', sdkBuildDir, '-d', classesDir, ...files]);
    return { spec, classesDir, lineOf: (name, text) => sources[name].split('\n').findIndex((l) => l.includes(text)) + 1 };
}

const IMPORTS = ['android.app.*', 'android.content.*', 'android.graphics.Color', 'android.os.*', 'android.text.*', 'android.util.Log', 'android.view.*', 'android.widget.*',
    'androidx.appcompat.app.AppCompatActivity', 'androidx.recyclerview.widget.*', 'java.util.*'].map((i) => `import ${i};`).join('\n');

async function start(p, options = {}) {
    const s = await AppSession.start({ java: jdk.java, sdkBuildDir, classesDir: p.classesDir, spec: p.spec, prefs: {}, ...options });
    sessions.push(s);
    return s;
}

const onCreate = (body, layout = 'activity_main') =>
    `@Override protected void onCreate(Bundle kayit) { super.onCreate(kayit); setContentView(R.layout.${layout});\n${body}\n}`;

/* ---------- reading a screen ---------- */

function find(node, idName) {
    if (!node) return null;
    if (node.idName === idName) return node;
    for (const c of [...node.children, ...(node.itemViews || [])]) {
        const hit = find(c, idName);
        if (hit) return hit;
    }
    return null;
}
const view = (screen, idName) => {
    const n = find(screen.dialog && screen.dialog.view, idName) || find(screen.tree, idName);
    assert.ok(n, `view ${idName} is not on screen: ${JSON.stringify(screen.crashed || screen.tree)}`);
    return n;
};
const attr = (screen, idName, name) => view(screen, idName).attrs['android:' + name];
const textOf = (screen, idName) => attr(screen, idName, 'text');
const click = (s, idName) => s.dispatch({ type: 'click', key: view(s.screen, idName).key });
const type = (s, idName, value) => s.dispatch({ type: 'text', key: view(s.screen, idName).key, value });
const toasts = (screen) => screen.toasts.map((t) => t.text);
const noCrash = (screen) => { assert.equal(screen.crashed, null, screen.crashed && screen.crashed.stack); return screen; };
async function until(check, what, ms = 5000) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
        const v = check();
        if (v) return v;
        await new Promise((r) => setTimeout(r, 20));
    }
    assert.fail('timed out: ' + what);
}

describe('AppSession', { skip, concurrency: false }, () => {
    before(() => {
        fs.mkdirSync(sdkBuildDir, { recursive: true });
        javac(['-d', sdkBuildDir, ...walk(SDK_SRC)]);
    });
    after(async () => {
        await Promise.all(sessions.map((s) => s.stop()));
        fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    });

    test('a counter field survives clicks and Turkish text round-trips', async () => {
        const p = project({
            MainActivity: `private int sayac = 0;
                @Override protected void onCreate(Bundle b) {
                    super.onCreate(b); setContentView(R.layout.activity_main);
                    TextView t = findViewById(R.id.tv); EditText e = findViewById(R.id.et);
                    findViewById(R.id.btn).setOnClickListener(v -> { sayac++; t.setText("Sayaç: " + sayac + " ğüşıöçİĞÜŞÖÇ €😀"); });
                    findViewById(R.id.selam).setOnClickListener(v -> {
                        Toast.makeText(this, "Merhaba " + e.getText().toString().trim(), Toast.LENGTH_LONG).show();
                        Log.d("Şube", "ığüşöç"); System.out.println("çıktı ışık"); System.out.print("{\\"id\\":1}\\n");
                    });
                }`
        }, {
            layouts: {
                activity_main: V('LinearLayout', { orientation: 'vertical' }, V('TextView', { id: 'tv', text: 'Sayaç: 0' }), V('EditText', { id: 'et' }),
                    V('Button', { id: 'btn', text: 'Artır' }), V('Button', { id: 'selam', text: 'Selam' }))
            }
        });
        const s = await start(p);
        noCrash(s.screen);
        assert.deepEqual([s.screen.ok, s.screen.alive, s.screen.stackDepth, s.screen.activity, s.screen.title, s.screen.orientation],
            [true, true, 1, `${PKG}.MainActivity`, 'Deneme Uygulaması', 'portrait']);
        assert.equal(textOf(s.screen, 'tv'), 'Sayaç: 0');
        assert.equal(view(s.screen, 'btn').hasClick, true);
        assert.equal(view(s.screen, 'tv').hasClick, false);
        const seq = s.screen.seq;
        for (let i = 1; i <= 3; i++) await click(s, 'btn');
        assert.equal(textOf(s.screen, 'tv'), 'Sayaç: 3 ğüşıöçİĞÜŞÖÇ €😀');
        assert.ok(s.screen.seq >= seq + 3);

        await type(s, 'et', 'Çağrı Işık ');
        assert.equal(textOf(s.screen, 'et'), 'Çağrı Işık ');
        const r = noCrash(await click(s, 'selam'));
        assert.deepEqual(r.toasts, [{ text: 'Merhaba Çağrı Işık', duration: 'long' }]);
        assert.equal(r.stdout, 'çıktı ışık\n{"id":1}\n');
        assert.deepEqual(r.logs.map((l) => [l.level, l.tag, l.message]),
            [['D', 'Şube', 'ığüşöç'], ['I', 'System.out', 'çıktı ışık'], ['I', 'System.out', '{"id":1}']]);
        const next = await s.dispatch({ type: 'poll' });
        assert.deepEqual([next.toasts, next.logs, next.stdout], [[], [], '']);
        assert.equal(textOf(next, 'tv'), 'Sayaç: 3 ğüşıöçİĞÜŞÖÇ €😀');
    });

    test('nested layouts keep their shape and resources are resolved', async () => {
        const p = project({
            MainActivity: onCreate(`TextView t = findViewById(R.id.kod);
                t.setText(getString(R.string.selam, "Ayşe", 5) + "|" + getResources().getStringArray(R.array.sehirler)[1] + "|" + getResources().getInteger(R.integer.azami)
                    + "|" + getResources().getBoolean(R.bool.acik) + "|" + (getResources().getDimension(R.dimen.bosluk) == getResources().getDisplayMetrics().density * 16)
                    + "|" + (getColor(R.color.ana) == Color.parseColor("#0E6042")));`)
        }, {
            layouts: {
                activity_main: V('ScrollView', { id: 'kok' }, V('LinearLayout', { id: 'dis', orientation: 'vertical', padding: '@dimen/bosluk' },
                    V('TextView', { id: 'baslik', text: '@string/baslik', textColor: '@color/ana', textSize: '@dimen/yazi', maxLines: '@integer/azami' }),
                    V('RelativeLayout', { id: 'orta' }, V('Button', { id: 'a', enabled: '@bool/acik', layout_alignParentEnd: 'true' }),
                        V('ImageView', { id: 'resim', src: '@drawable/logo', layout_toStartOf: '@id/a' })),
                    V('FrameLayout', {}, V('androidx.cardview.widget.CardView', { id: 'kart', 'app:cardCornerRadius': '8dp' }, V('TextView', { id: 'kod' })))))
            },
            strings: { baslik: 'Hoş geldiniz', selam: 'Merhaba %1$s, %2$d mesaj' }, colors: { ana: '#0E6042' }, dimens: { bosluk: '16dp', yazi: '20sp' },
            integers: { azami: 3 }, bools: { acik: true }, arrays: { sehirler: ['İzmir', 'Muğla'] }, drawables: { logo: 1 }
        });
        const { screen } = await start(p);
        noCrash(screen);
        const shape = (n) => [n.tag, ...n.children.map(shape)];
        assert.deepEqual(shape(screen.tree), ['ScrollView', ['LinearLayout', ['TextView'], ['RelativeLayout', ['Button'], ['ImageView']],
            ['FrameLayout', ['androidx.cardview.widget.CardView', ['TextView']]]]]);
        assert.equal(textOf(screen, 'baslik'), 'Hoş geldiniz');
        assert.match(attr(screen, 'baslik', 'textColor'), /^#(FF)?0E6042$/i);
        assert.equal(attr(screen, 'baslik', 'textSize'), '20sp');
        assert.equal(String(attr(screen, 'baslik', 'maxLines')), '3');
        assert.equal(attr(screen, 'dis', 'padding'), '16dp');
        assert.equal(String(attr(screen, 'a', 'enabled')), 'true');
        assert.equal(attr(screen, 'resim', 'src'), '@drawable/logo');
        assert.equal(attr(screen, 'resim', 'layout_toStartOf'), '@id/a');
        assert.equal(view(screen, 'kart').attrs['app:cardCornerRadius'], '8dp');
        assert.equal(textOf(screen, 'kod'), 'Merhaba Ayşe, 5 mesaj|Muğla|3|true|true|true');
        const keys = [];
        (function all(n) { keys.push(n.key); n.children.forEach(all); })(screen.tree);
        assert.equal(new Set(keys).size, keys.length);
    });

    test('two activities: extras, result, back, finish and lifecycle order', async () => {
        const p = project({
            MainActivity: `String iz = "";
                ${onCreate(`iz += "C"; findViewById(R.id.git).setOnClickListener(v -> {
                    Intent i = new Intent(this, IkinciActivity.class); i.putExtra("ad", "Gül"); i.putExtra("yas", 20); startActivityForResult(i, 7); });`)}
                @Override protected void onStart() { super.onStart(); iz += "S"; }
                @Override protected void onResume() { super.onResume(); iz += "R"; ((TextView) findViewById(R.id.iz)).setText(iz); }
                @Override protected void onPause() { super.onPause(); iz += "P"; }
                @Override protected void onStop() { super.onStop(); iz += "T"; }
                @Override protected void onRestart() { super.onRestart(); iz += "E"; }
                @Override protected void onDestroy() { super.onDestroy(); Log.i("yasam", "onDestroy"); }
                @Override protected void onActivityResult(int istek, int sonuc, Intent veri) {
                    super.onActivityResult(istek, sonuc, veri);
                    ((TextView) findViewById(R.id.sonuc)).setText(istek + ":" + (sonuc == RESULT_OK ? veri.getStringExtra("cevap") : "iptal"));
                }`,
            IkinciActivity: onCreate(`((TextView) findViewById(R.id.gelen)).setText(getIntent().getStringExtra("ad") + " " + getIntent().getIntExtra("yas", 0));
                findViewById(R.id.tamam).setOnClickListener(v -> { setResult(RESULT_OK, new Intent().putExtra("cevap", "Evet ş")); finish(); });`, 'activity_ikinci')
        }, {
            layouts: {
                activity_main: V('LinearLayout', {}, V('Button', { id: 'git' }), V('TextView', { id: 'iz' }), V('TextView', { id: 'sonuc' })),
                activity_ikinci: V('LinearLayout', {}, V('TextView', { id: 'gelen' }), V('Button', { id: 'tamam' }))
            }
        });
        const s = await start(p);
        assert.equal(textOf(s.screen, 'iz'), 'CSR');
        let r = noCrash(await click(s, 'git'));
        assert.deepEqual([r.navigated, r.stackDepth, r.activity, r.title], [true, 2, `${PKG}.IkinciActivity`, 'IkinciActivity']);
        assert.equal(textOf(r, 'gelen'), 'Gül 20');
        r = noCrash(await click(s, 'tamam'));
        assert.deepEqual([r.navigated, r.stackDepth, textOf(r, 'sonuc'), textOf(r, 'iz')], [true, 1, '7:Evet ş', 'CSRPTESR']);
        await click(s, 'git');
        r = noCrash(await s.dispatch({ type: 'back' }));
        assert.equal(textOf(r, 'sonuc'), '7:iptal');
        await s.dispatch({ type: 'home' });
        r = noCrash(await s.dispatch({ type: 'resume' }));
        assert.equal(textOf(r, 'iz'), 'CSRPTESRPTESRPTESR');
        r = await s.dispatch({ type: 'back' });
        assert.deepEqual([r.alive, r.ok, r.crashed, r.stackDepth, r.tree], [false, true, null, 0, null]);
        assert.ok(r.logs.some((l) => l.message === 'onDestroy'));
        // Nothing hangs or throws after the end.
        assert.equal((await s.dispatch({ type: 'poll' })).alive, false);
    });

    test('recreate makes a new instance and restores saved state', async () => {
        const p = project({
            MainActivity: `private int sayac; private int kayitsiz;
                @Override protected void onCreate(Bundle b) {
                    super.onCreate(b); setContentView(R.layout.activity_main);
                    if (b != null) sayac = b.getInt("sayac");
                    findViewById(R.id.btn).setOnClickListener(v -> { sayac++; kayitsiz++; goster(); });
                    goster();
                }
                void goster() { ((TextView) findViewById(R.id.tv)).setText(sayac + "/" + kayitsiz); }
                @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); out.putInt("sayac", sayac); }`
        }, {
            layouts: {
                activity_main: V('LinearLayout', {}, V('TextView', { id: 'tv' }), V('Button', { id: 'btn' }), V('EditText', { id: 'et' }), V('CheckBox', { id: 'cb' }))
            }
        });
        const s = await start(p);
        await click(s, 'btn');
        await click(s, 'btn');
        await type(s, 'et', 'yazı');
        await s.dispatch({ type: 'toggle', key: view(s.screen, 'cb').key, checked: true });
        assert.equal(textOf(s.screen, 'tv'), '2/2');
        const r = noCrash(await s.dispatch({ type: 'recreate' }));
        assert.equal(textOf(r, 'tv'), '2/0');
        assert.equal(textOf(r, 'et'), 'yazı');
        assert.equal(String(attr(r, 'cb', 'checked')), 'true');
        assert.deepEqual([r.orientation, r.stackDepth], ['landscape', 1]);
    });

    test('preferences persist across two sessions', async () => {
        const p = project({
            MainActivity: onCreate(`SharedPreferences sp = getSharedPreferences("ayarlar", MODE_PRIVATE);
                ((TextView) findViewById(R.id.tv)).setText(sp.getString("ad", "yok") + "," + sp.getInt("n", 0) + "," + sp.getLong("l", 0) + "," + sp.getFloat("f", 0) + "," + sp.getBoolean("b", false)
                    + "," + new TreeSet<>(sp.getStringSet("k", new HashSet<>())));
                findViewById(R.id.btn).setOnClickListener(v -> sp.edit().putString("ad", "Şükrü").putInt("n", sp.getInt("n", 0) + 1).putLong("l", 9007199254740993L).putFloat("f", 1.5f)
                    .putBoolean("b", true).putStringSet("k", new HashSet<>(Arrays.asList("x", "y"))).apply());`)
        }, { layouts: { activity_main: V('LinearLayout', {}, V('TextView', { id: 'tv' }), V('Button', { id: 'btn' })) } });
        const s = await start(p);
        assert.equal(textOf(s.screen, 'tv'), 'yok,0,0,0.0,false,[]');
        await click(s, 'btn');
        assert.deepEqual(s.prefs.ayarlar.ad, { type: 'string', value: 'Şükrü' });
        assert.deepEqual(s.prefs.ayarlar.n, { type: 'int', value: 1 });
        assert.equal(s.prefs.ayarlar.b.type, 'boolean');
        assert.equal(s.prefs.ayarlar.k.type, 'stringSet');
        await s.stop();
        // The studio keeps prefs in a JSON file between runs.
        const s2 = await start(p, { prefs: JSON.parse(JSON.stringify(s.prefs)) });
        assert.equal(textOf(s2.screen, 'tv'), 'Şükrü,1,9007199254740993,1.5,true,[x, y]');
    });

    test('Handler, CountDownTimer and background threads push screens by themselves', async () => {
        const p = project({
            MainActivity: `int n = 0;
                ${onCreate(`TextView h = findViewById(R.id.h), c = findViewById(R.id.c), t = findViewById(R.id.t);
                Handler handler = new Handler(Looper.getMainLooper());
                findViewById(R.id.btn).setOnClickListener(v -> {
                    handler.postDelayed(new Runnable() { @Override public void run() { h.setText("tik " + ++n); if (n < 5) handler.postDelayed(this, 60); } }, 60);
                    new CountDownTimer(500, 100) { @Override public void onTick(long ms) { c.setText("kalan"); } @Override public void onFinish() { c.setText("bitti"); } }.start();
                    new Thread(() -> { try { Thread.sleep(150); } catch (InterruptedException e) { } runOnUiThread(() -> t.setText("iş parçacığı")); }).start();
                });
                findViewById(R.id.hizli).setOnClickListener(v -> handler.post(new Runnable() { int k; @Override public void run() { h.setText("hızlı " + ++k); if (k < 400) handler.postDelayed(this, 1); } }));
                findViewById(R.id.arka).setOnClickListener(v -> new Thread(() -> { for (int i = 1; i <= 4; i++) { SystemClock.sleep(60); ((ProgressBar) findViewById(R.id.pb)).setProgress(i * 25); }
                    System.out.println("iş bitti"); }).start());`)}`
        }, { layouts: { activity_main: V('LinearLayout', {}, V('TextView', { id: 'h' }), V('TextView', { id: 'c' }), V('TextView', { id: 't' }), V('Button', { id: 'btn' }), V('Button', { id: 'hizli' }),
            V('ProgressBar', { id: 'pb' }), V('Button', { id: 'arka' })) } });
        const pushed = [];
        const s = await start(p, { onEvent: (screen) => pushed.push(screen) });
        await click(s, 'btn');
        await until(() => textOf(s.screen, 'c') === 'bitti' && textOf(s.screen, 'h') === 'tik 5' && textOf(s.screen, 't') === 'iş parçacığı', 'timers');
        assert.ok(pushed.length >= 4, 'pushed ' + pushed.length);
        assert.ok(pushed.some((x) => textOf(x, 'h') === 'tik 2' || textOf(x, 'h') === 'tik 3'));
        const before = pushed.length;
        const t0 = Date.now();
        await click(s, 'hizli');
        await until(() => textOf(s.screen, 'h') === 'hızlı 400', 'fast updates');
        const perSecond = (pushed.length - before - 1) / ((Date.now() - t0) / 1000);
        assert.ok(perSecond <= 25, `${perSecond} screens/s`);
        // ProgressBar.setProgress() and logging are allowed on a background thread.
        const from = pushed.length;
        await click(s, 'arka');
        await until(() => pushed.slice(from).some((x) => x.stdout === 'iş bitti\n'), 'background output');
        assert.equal(String(attr(s.screen, 'pb', 'progress')), '100');
        assert.ok(pushed.slice(from).some((x) => ['25', '50', '75'].includes(String(attr(x, 'pb', 'progress')))));
        // An idle app is silent.
        const idle = pushed.length;
        await new Promise((r) => setTimeout(r, 200));
        assert.equal(pushed.length, idle);
    });

    test('dialogs: buttons, lists, choices, cancel and a custom view', async () => {
        const p = project({
            MainActivity: onCreate(`TextView t = findViewById(R.id.tv);
                findViewById(R.id.a).setOnClickListener(v -> new AlertDialog.Builder(this).setTitle("Sil").setMessage("Emin misiniz?").setCancelable(false)
                    .setPositiveButton("Evet", (d, w) -> t.setText("evet " + w)).setNegativeButton("Hayır", null).show());
                findViewById(R.id.l).setOnClickListener(v -> new AlertDialog.Builder(this).setItems(new String[]{"Bir", "İki"}, (d, w) -> t.setText("sıra " + w)).setOnCancelListener(d -> t.setText("iptal")).show());
                findViewById(R.id.m).setOnClickListener(v -> { boolean[] sec = {true, false, false};
                    new AlertDialog.Builder(this).setMultiChoiceItems(new String[]{"A", "B", "C"}, sec, (d, w, c) -> sec[w] = c).setPositiveButton("Tamam", (d, w) -> t.setText(Arrays.toString(sec))).show(); });
                findViewById(R.id.c).setOnClickListener(v -> { View g = getLayoutInflater().inflate(R.layout.dialog_ad, null); EditText e = g.findViewById(R.id.ad);
                    new androidx.appcompat.app.AlertDialog.Builder(this).setView(g).setPositiveButton("Kaydet", (d, w) -> t.setText(e.getText())).show(); });`)
        }, {
            layouts: {
                activity_main: V('LinearLayout', {}, V('TextView', { id: 'tv' }), ...['a', 'l', 'm', 'c'].map((id) => V('Button', { id }))),
                dialog_ad: V('LinearLayout', {}, V('EditText', { id: 'ad' }))
            }
        });
        const s = await start(p);
        assert.equal(s.screen.dialog, null);
        let d = noCrash(await click(s, 'a')).dialog;
        assert.deepEqual([d.title, d.message, d.positive, d.negative, d.cancelable, d.choice, d.items, d.view], ['Sil', 'Emin misiniz?', 'Evet', 'Hayır', false, 'none', [], null]);
        assert.ok((await s.dispatch({ type: 'back' })).dialog, 'a non-cancelable dialog stays');
        let r = await s.dispatch({ type: 'dialog', button: 'positive' });
        assert.deepEqual([r.dialog, textOf(r, 'tv')], [null, 'evet -1']);
        d = (await click(s, 'l')).dialog;
        assert.deepEqual(d.items, ['Bir', 'İki']);
        r = await s.dispatch({ type: 'dialog', button: 'item', index: 1 });
        assert.deepEqual([r.dialog, textOf(r, 'tv')], [null, 'sıra 1']);
        await click(s, 'l');
        assert.equal(textOf(await s.dispatch({ type: 'dialog', button: 'cancel' }), 'tv'), 'iptal');
        d = (await click(s, 'm')).dialog;
        assert.deepEqual([d.choice, d.checked], ['multi', [0]]);
        d = (await s.dispatch({ type: 'dialog', button: 'item', index: 2 })).dialog;
        assert.deepEqual(d.checked, [0, 2]);
        assert.equal(textOf(await s.dispatch({ type: 'dialog', button: 'positive' }), 'tv'), '[true, false, true]');
        r = noCrash(await click(s, 'c'));
        assert.equal(r.dialog.view.children.length, 1);
        await type(s, 'ad', 'Özge');
        assert.equal(textOf(await s.dispatch({ type: 'dialog', button: 'positive' }), 'tv'), 'Özge');
    });

    test('options menu with submenu and enabled state', async () => {
        const p = project({
            MainActivity: `${onCreate('')}
                @Override public boolean onCreateOptionsMenu(Menu menu) { getMenuInflater().inflate(R.menu.ana, menu); menu.findItem(R.id.kapali).setEnabled(false); return true; }
                @Override public boolean onOptionsItemSelected(MenuItem item) {
                    if (item.getItemId() == R.id.ekle) { ((TextView) findViewById(R.id.tv)).setText(item.getTitle()); return true; }
                    if (item.getItemId() == R.id.ada) { ((TextView) findViewById(R.id.tv)).setText("alt"); return true; }
                    return super.onOptionsItemSelected(item);
                }`
        }, {
            layouts: { activity_main: V('LinearLayout', {}, V('TextView', { id: 'tv' })) },
            menus: { ana: [{ idName: 'ekle', title: 'Ekle', showAsAction: 'ifRoom' }, { idName: 'kapali', title: 'Kapalı' }, { idName: 'sirala', title: 'Sırala', items: [{ idName: 'ada', title: 'Ada göre' }] }] }
        });
        const s = await start(p);
        const m = noCrash(s.screen).menu;
        assert.deepEqual(m.map((i) => [i.id, i.title, i.showAsAction, i.enabled, i.items.length]),
            [[p.spec.ids.ekle, 'Ekle', 'ifRoom', true, 0], [p.spec.ids.kapali, 'Kapalı', 'never', false, 0], [p.spec.ids.sirala, 'Sırala', 'never', true, 1]]);
        assert.equal(textOf(await s.dispatch({ type: 'menu', id: m[0].id }), 'tv'), 'Ekle');
        assert.equal(textOf(await s.dispatch({ type: 'menu', id: m[1].id }), 'tv'), 'Ekle');
        assert.equal(textOf(await s.dispatch({ type: 'menu', id: m[2].items[0].id }), 'tv'), 'alt');
    });

    test('ListView: items, clicks, notifyDataSetChanged and long click delete; Spinner', async () => {
        const p = project({
            MainActivity: onCreate(`ArrayList<String> veri = new ArrayList<>(Arrays.asList("Elma", "Armut"));
                ArrayAdapter<String> ad = new ArrayAdapter<>(this, android.R.layout.simple_list_item_1, veri);
                ListView lv = findViewById(R.id.liste); lv.setAdapter(ad); TextView t = findViewById(R.id.tv);
                findViewById(R.id.ekle).setOnClickListener(v -> { veri.add("Çilek"); ad.notifyDataSetChanged(); });
                lv.setOnItemClickListener((parent, v, pos, id) -> t.setText(pos + "=" + parent.getItemAtPosition(pos)));
                lv.setOnItemLongClickListener((parent, v, pos, id) -> { veri.remove(pos); ad.notifyDataSetChanged(); return true; });
                Spinner sp = findViewById(R.id.sp); sp.setAdapter(ArrayAdapter.createFromResource(this, R.array.iller, android.R.layout.simple_spinner_item));
                sp.setOnItemSelectedListener(new AdapterView.OnItemSelectedListener() {
                    @Override public void onItemSelected(AdapterView<?> parent, View v, int pos, long id) { ((TextView) findViewById(R.id.il)).setText(parent.getItemAtPosition(pos).toString()); }
                    @Override public void onNothingSelected(AdapterView<?> parent) { } });`)
        }, {
            layouts: { activity_main: V('LinearLayout', {}, V('TextView', { id: 'tv' }), V('Button', { id: 'ekle' }), V('ListView', { id: 'liste' }), V('Spinner', { id: 'sp' }), V('TextView', { id: 'il' })) },
            arrays: { iller: ['Ankara', 'İstanbul'] }
        });
        const s = await start(p);
        noCrash(s.screen);
        assert.deepEqual(view(s.screen, 'liste').items, ['Elma', 'Armut']);
        assert.equal(textOf(s.screen, 'il'), 'Ankara');
        let r = await click(s, 'ekle');
        assert.deepEqual(view(r, 'liste').items, ['Elma', 'Armut', 'Çilek']);
        const key = view(r, 'liste').key;
        assert.equal(textOf(await s.dispatch({ type: 'itemClick', key, position: 2 }), 'tv'), '2=Çilek');
        r = await s.dispatch({ type: 'itemLongClick', key, position: 0 });
        assert.deepEqual(view(r, 'liste').items, ['Armut', 'Çilek']);
        r = noCrash(await s.dispatch({ type: 'select', key: view(r, 'sp').key, position: 1 }));
        assert.deepEqual([view(r, 'sp').selected, textOf(r, 'il'), view(r, 'sp').items], [1, 'İstanbul', ['Ankara', 'İstanbul']]);
        noCrash(await s.dispatch({ type: 'itemClick', key, position: 99 }));
    });

    const satir = V('LinearLayout', {}, V('TextView', { id: 'ad' }), V('Button', { id: 'sil', text: 'Sil' }));

    test('custom BaseAdapter rows, including buttons and android:onClick inside a row', async () => {
        const p = project({
            MainActivity: `final List<String> veri = new ArrayList<>(Arrays.asList("Ali", "Ayşe", "Işıl"));
                BaseAdapter ad = new BaseAdapter() {
                    @Override public int getCount() { return veri.size(); }
                    @Override public Object getItem(int i) { return veri.get(i); }
                    @Override public long getItemId(int i) { return i; }
                    @Override public View getView(int i, View v, ViewGroup parent) {
                        if (v == null) v = LayoutInflater.from(MainActivity.this).inflate(R.layout.satir, parent, false);
                        ((TextView) v.findViewById(R.id.ad)).setText((i + 1) + ". " + veri.get(i));
                        v.findViewById(R.id.sil).setOnClickListener(x -> { veri.remove(i); notifyDataSetChanged(); });
                        return v;
                    }
                };
                ${onCreate('((ListView) findViewById(R.id.liste)).setAdapter(ad); ((ListView) findViewById(R.id.liste)).setOnItemClickListener((p, v, i, id) -> setTitle(veri.get(i)));')}
                public void xmlTik(View v) { setTitle("xml " + ((TextView) v).getText()); }`
        }, {
            layouts: { activity_main: V('LinearLayout', {}, V('ListView', { id: 'liste' })), satir: V('LinearLayout', {}, ...satir.children, V('Button', { id: 'xml', text: 'X', onClick: 'xmlTik' })) }
        });
        const s = await start(p);
        noCrash(s.screen);
        const rows = () => view(s.screen, 'liste').itemViews;
        assert.deepEqual(rows().map((r) => find(r, 'ad').attrs['android:text']), ['1. Ali', '2. Ayşe', '3. Işıl']);
        noCrash(await s.dispatch({ type: 'click', key: find(rows()[1], 'sil').key }));
        assert.deepEqual(rows().map((r) => find(r, 'ad').attrs['android:text']), ['1. Ali', '2. Işıl']);
        assert.equal((await s.dispatch({ type: 'click', key: find(rows()[1], 'ad').key })).title, 'Işıl');
        assert.equal((await s.dispatch({ type: 'click', key: find(rows()[0], 'xml').key })).title, 'xml X');
    });

    test('RecyclerView with ViewHolder and item notifications', async () => {
        const p = project({
            MainActivity: `final List<String> veri = new ArrayList<>(Arrays.asList("Kedi", "Köpek"));
                class Tutucu extends RecyclerView.ViewHolder { TextView ad; Tutucu(View v) { super(v); ad = v.findViewById(R.id.ad);
                    v.setOnClickListener(x -> setTitle("tık " + veri.get(getAdapterPosition())));
                    v.findViewById(R.id.sil).setOnClickListener(x -> { int i = getAdapterPosition(); veri.remove(i); uyarlayici.notifyItemRemoved(i); }); } }
                final RecyclerView.Adapter<Tutucu> uyarlayici = new RecyclerView.Adapter<Tutucu>() {
                    @Override public Tutucu onCreateViewHolder(ViewGroup parent, int type) { return new Tutucu(LayoutInflater.from(parent.getContext()).inflate(R.layout.satir, parent, false)); }
                    @Override public void onBindViewHolder(Tutucu h, int i) { h.ad.setText(veri.get(i)); }
                    @Override public int getItemCount() { return veri.size(); } };
                ${onCreate(`RecyclerView rv = findViewById(R.id.rv); rv.setLayoutManager(new GridLayoutManager(this, 2)); rv.setAdapter(uyarlayici);
                findViewById(R.id.ekle).setOnClickListener(v -> { veri.add("Kuş"); uyarlayici.notifyItemInserted(veri.size() - 1); });`)}`
        }, { layouts: { activity_main: V('LinearLayout', {}, V('Button', { id: 'ekle' }), V('androidx.recyclerview.widget.RecyclerView', { id: 'rv' })), satir } });
        const s = await start(p);
        noCrash(s.screen);
        const names = () => view(s.screen, 'rv').itemViews.map((r) => find(r, 'ad').attrs['android:text']);
        assert.deepEqual(names(), ['Kedi', 'Köpek']);
        await click(s, 'ekle');
        assert.deepEqual(names(), ['Kedi', 'Köpek', 'Kuş']);
        noCrash(await s.dispatch({ type: 'click', key: find(view(s.screen, 'rv').itemViews[0], 'sil').key }));
        assert.deepEqual(names(), ['Köpek', 'Kuş']);
        assert.equal((await s.dispatch({ type: 'click', key: view(s.screen, 'rv').itemViews[1].key })).title, 'tık Kuş');
        assert.equal((await s.dispatch({ type: 'itemClick', key: view(s.screen, 'rv').key, position: 0 })).title, 'tık Köpek');
    });

    test('RadioGroup exclusion, Switch, SeekBar, RatingBar and TextWatcher', async () => {
        const p = project({
            MainActivity: onCreate(`TextView t = findViewById(R.id.tv);
                ((RadioGroup) findViewById(R.id.grup)).setOnCheckedChangeListener((g, id) -> t.setText(((RadioButton) findViewById(id)).getText()));
                ((Switch) findViewById(R.id.sw)).setOnCheckedChangeListener((b, c) -> t.setText("sw " + c));
                ((SeekBar) findViewById(R.id.sb)).setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() { String iz = "";
                    @Override public void onStartTrackingTouch(SeekBar s) { iz = "["; }
                    @Override public void onProgressChanged(SeekBar s, int p, boolean u) { iz += p + ":" + u; }
                    @Override public void onStopTrackingTouch(SeekBar s) { t.setText(iz + "]"); } });
                ((RatingBar) findViewById(R.id.rb)).setOnRatingBarChangeListener((r, v, u) -> t.setText("puan " + v));
                EditText e = findViewById(R.id.et); e.addTextChangedListener(new TextWatcher() {
                    @Override public void beforeTextChanged(CharSequence s, int a, int c, int d) { }
                    @Override public void onTextChanged(CharSequence s, int a, int b, int c) { t.setText(s.length() + " harf"); }
                    @Override public void afterTextChanged(Editable s) { if (s.length() < 3) e.setError("Kısa"); else e.setError(null); } });`)
        }, {
            layouts: {
                activity_main: V('LinearLayout', {}, V('TextView', { id: 'tv' }), V('RadioGroup', { id: 'grup' }, V('RadioButton', { id: 'r1', text: 'Çay', checked: 'true' }), V('RadioButton', { id: 'r2', text: 'Kahve' })),
                    V('Switch', { id: 'sw' }), V('SeekBar', { id: 'sb', max: '50' }), V('RatingBar', { id: 'rb', numStars: '5' }), V('EditText', { id: 'et' }))
            }
        });
        const s = await start(p);
        noCrash(s.screen);
        const send = (t, id, x) => s.dispatch({ type: t, key: view(s.screen, id).key, ...x });
        const checked = (id) => String(attr(s.screen, id, 'checked')) === 'true';
        await send('toggle', 'r2', { checked: true });
        assert.deepEqual([checked('r1'), checked('r2'), textOf(s.screen, 'tv')], [false, true, 'Kahve']);
        await click(s, 'r1');
        assert.deepEqual([checked('r1'), checked('r2'), textOf(s.screen, 'tv')], [true, false, 'Çay']);
        assert.equal(textOf(await send('toggle', 'sw', { checked: true }), 'tv'), 'sw true');
        assert.equal(textOf(await send('progress', 'sb', { value: 30 }), 'tv'), '[30:true]');
        assert.equal(String(attr(s.screen, 'sb', 'progress')), '30');
        assert.equal(textOf(await send('rating', 'rb', { value: 3.5 }), 'tv'), 'puan 3.5');
        assert.equal(textOf(await type(s, 'et', 'şu'), 'tv'), '2 harf');
        assert.equal(attr(s.screen, 'et', 'error'), 'Kısa');
        await type(s, 'et', 'şuna');
        assert.ok(!attr(s.screen, 'et', 'error'));
    });

    test('runtime changes appear as xml attributes; views can be added and removed', async () => {
        const p = project({
            MainActivity: onCreate(`TextView t = findViewById(R.id.tv); LinearLayout k = findViewById(R.id.kutu);
                findViewById(R.id.btn).setOnClickListener(v -> {
                    t.setTextColor(Color.RED); t.setTextSize(24); t.setBackgroundColor(0x8000FF00); t.setVisibility(View.INVISIBLE); v.setEnabled(false);
                    ((ImageView) findViewById(R.id.resim)).setImageResource(R.drawable.kedi);
                    findViewById(R.id.resim).setBackgroundResource(R.drawable.zemin);
                    for (int i = 0; i < 3; i++) { Button b = new Button(this); b.setText("D" + i); int n = i; b.setOnClickListener(x -> { setTitle("D" + n); k.removeView(x); });
                        k.addView(b, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)); } });`)
        }, {
            layouts: { activity_main: V('LinearLayout', {}, V('TextView', { id: 'tv', text: 'x', textColor: '#000000' }), V('Button', { id: 'btn' }), V('ImageView', { id: 'resim' }), V('LinearLayout', { id: 'kutu' })) },
            drawables: { kedi: 1, zemin: 1 }
        });
        const s = await start(p);
        const r = noCrash(await click(s, 'btn'));
        assert.deepEqual(['textColor', 'textSize', 'background', 'visibility'].map((a) => attr(r, 'tv', a)), ['#FFFF0000', '24sp', '#8000FF00', 'invisible']);
        assert.equal(String(attr(r, 'btn', 'enabled')), 'false');
        assert.deepEqual([attr(r, 'resim', 'src'), attr(r, 'resim', 'background')], ['@drawable/kedi', '@drawable/zemin']);
        const kids = view(r, 'kutu').children;
        assert.deepEqual(kids.map((c) => [c.tag, c.attrs['android:text'], c.attrs['android:layout_width'], c.attrs['android:layout_height'], String(c.attrs['android:layout_weight'])]),
            [0, 1, 2].map((i) => ['Button', 'D' + i, '0dp', 'wrap_content', '1']));
        const r2 = await s.dispatch({ type: 'click', key: kids[1].key });
        assert.equal(r2.title, 'D1');
        assert.deepEqual(view(r2, 'kutu').children.map((c) => c.attrs['android:text']), ['D0', 'D2']);
        // A disabled button ignores taps.
        assert.equal(view(await click(s, 'btn'), 'kutu').children.length, 2);
    });

    test('a NullPointerException names the user file and line', async () => {
        const p = project({
            MainActivity: `String ad;
                ${onCreate('findViewById(R.id.btn).setOnClickListener(v -> {\n    System.out.print("önce");\n    int uzunluk = ad.length(); // HATA\n});')}`
        }, { layouts: { activity_main: V('LinearLayout', {}, V('Button', { id: 'btn' })) } });
        const s = await start(p);
        const r = await click(s, 'btn');
        assert.deepEqual([r.ok, r.alive, r.crashed.file, r.crashed.line], [false, false, 'MainActivity.java', p.lineOf('MainActivity', '// HATA')]);
        assert.match(r.crashed.message, /NullPointerException/);
        assert.match(r.crashed.stack, /MainActivity\.java/);
        assert.equal(r.stdout, 'önce');
        assert.ok(find(r.tree, 'btn'), 'the last screen stays visible');
        assert.equal((await s.dispatch({ type: 'click', key: 1 })).alive, false);

        const timer = project({ MainActivity: onCreate('new Handler(Looper.getMainLooper()).postDelayed(() -> { throw new IllegalStateException("zamanlı ş"); }, 100);') },
            { layouts: { activity_main: V('LinearLayout') } });
        const s2 = await start(timer, { onEvent: () => { throw new Error('a listener bug must not stop the session'); } });
        await until(() => s2.screen.crashed, 'pushed crash');
        assert.equal(s2.screen.crashed.message, 'IllegalStateException: zamanlı ş');

        const inCreate = project({ MainActivity: onCreate('((TextView) findViewById(R.id.yok)).setText("x"); // HATA') }, { layouts: { activity_main: V('LinearLayout'), diger: V('TextView', { id: 'yok' }) } });
        const s3 = await start(inCreate);
        assert.deepEqual([s3.screen.alive, s3.screen.crashed.line], [false, inCreate.lineOf('MainActivity', '// HATA')]);
    });

    test('an endless loop ends as ANR after about 5 seconds', async () => {
        const p = project({ MainActivity: onCreate('findViewById(R.id.btn).setOnClickListener(v -> {\n    int i = 0;\n    while (true) i++; // DÖNGÜ\n});') },
            { layouts: { activity_main: V('LinearLayout', {}, V('Button', { id: 'btn' })) } });
        const s = await start(p);
        const t0 = Date.now();
        const r = await click(s, 'btn');
        const took = Date.now() - t0;
        assert.equal(r.crashed.message, 'Uygulama yanıt vermiyor (ANR): sonsuz döngü olabilir');
        assert.deepEqual([r.alive, r.crashed.file, r.crashed.line], [false, 'MainActivity.java', p.lineOf('MainActivity', '// DÖNGÜ')]);
        assert.ok(took > 4500 && took < 8000, took + ' ms');
        await s._closed;
    });

    test('System.exit, unknown tags, external intents, a missing java and an ended process', async () => {
        const p = project({
            MainActivity: onCreate(`findViewById(R.id.web).setOnClickListener(v -> startActivity(new Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://example.com/ş"))));
                findViewById(R.id.cik).setOnClickListener(v -> System.exit(0));`)
        }, {
            layouts: { activity_main: V('LinearLayout', {}, V('Button', { id: 'web' }), V('Button', { id: 'cik' }), V('com.baska.Bilinmeyen', { id: 'garip' }, V('TextView', { id: 'ic', text: 'iç' })), V(`${PKG}.Ozel`, { id: 'ozel' })) }
        }, { Ozel: `package ${PKG};\npublic class Ozel extends android.widget.TextView { public Ozel(android.content.Context c, android.util.AttributeSet a) { super(c, a); setText("özel"); } }` });
        const s = await start(p);
        noCrash(s.screen);
        assert.deepEqual([textOf(s.screen, 'ic'), textOf(s.screen, 'ozel'), view(s.screen, 'garip').tag], ['iç', 'özel', 'com.baska.Bilinmeyen']);
        assert.ok(s.screen.warnings.some((w) => w.includes('com.baska.Bilinmeyen')));
        const r = noCrash(await click(s, 'web'));
        assert.deepEqual([r.external.action, r.external.data], ['android.intent.action.VIEW', 'https://example.com/ş']);
        assert.equal((await s.dispatch({ type: 'poll' })).external, null);
        const end = await click(s, 'cik');
        assert.deepEqual([end.alive, end.crashed, end.tree], [false, null, null]);

        await assert.rejects(start(p, { java: path.join(tmp, 'yok', 'java') }), /Java süreci başlatılamadı/);
        await assert.rejects(start(p, { sdkBuildDir: path.join(tmp, 'yok') }), /Java süreci başlatılamadı/);
        const s2 = await start(p);
        const pending = s2.dispatch({ type: 'poll' });
        await s2.stop();
        await pending;
        assert.equal((await s2.dispatch({ type: 'poll' })).alive, false);
    });

    test('all examples still run through LabRunner', { skip: !fs.existsSync(path.join(ROOT, 'dersler', 'ornekler')) && 'no lesson pack' }, async () => {
        const runner = new AndroidRunner(SDK_SRC);
        runner.sdkBuildDir = path.join(tmp, 'runner-sdk');
        runner.cacheDir = path.join(tmp, 'runner-builds');
        const examples = JSON.parse(fs.readFileSync(path.join(ROOT, 'dersler', 'ornekler', 'index.json'), 'utf8'));
        assert.equal(examples.length, 27);
        for (const ex of examples) {
            const r = await runner.run(fs.readFileSync(path.join(ROOT, 'dersler', 'ornekler', ex.file), 'utf8'), ex.widgets, 'RUN');
            assert.equal(r.ok, true, `${ex.id}: ${JSON.stringify(r).slice(0, 400)}`);
        }
    });
});
