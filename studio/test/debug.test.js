'use strict';
/* node --test studio/test/debug.test.js  The debugger with real apps in real JVMs (needs a JDK). */
const { test, before, after, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createStudioApi } = require('../api');
const { asciiPath } = require('../asciiPath');
const { parse, javaDouble, typeName } = require('../debug/evaluate');

const REPO = path.join(__dirname, '..', '..');
const SOURCE = `package com.ornek.ayikla;

import android.app.Activity;
import android.os.Bundle;
import android.os.Handler;
import android.widget.Button;
import android.widget.LinearLayout;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class MainActivity extends Activity {
    static final double KDV = 0.20;
    static int sayac = 7;
    private String baslik = "Öğrenci \\"A\\"";
    private int toplam;
    private Button dugme;
    enum Renk { KIRMIZI, MAVI }

    static class Ogrenci {
        String ad; int not; Ogrenci sonraki;
        Ogrenci(String ad, int not) { this.ad = ad; this.not = not; }
        boolean gecti() { return not >= 50; }
        boolean gecti(int sinir) { return not >= sinir; }
        static int enYuksek(int a, long b) { return a > b ? a : (int) b; }
    }
    static class Yazili extends Ogrenci {
        Yazili(String ad) { super(ad, 1); }
        @Override public String toString() { return "Yazili(" + ad + ")"; }
    }

    @Override
    protected void onCreate(Bundle kayit) {
        super.onCreate(kayit);
        LinearLayout kok = new LinearLayout(this);
        dugme = new Button(this);
        kok.addView(dugme);
        setContentView(kok);
        int x = 5;
        long buyuk = 1L << 40;
        double pi = 3.14;
        float kesir = 0.1f;
        char harf = 'ş';
        Integer kutu = 42;
        String bos = null;
        int[] sayilar = {3, 1, 2};
        String[] adlar = {"Ali", null};
        Renk renk = Renk.MAVI;
        List<Ogrenci> liste = new ArrayList<>();
        liste.add(new Ogrenci("Ayşe", 85));
        liste.add(new Yazili("Can"));
        Map<String, Integer> notlar = new HashMap<>();
        notlar.put("mat", 90);
        toplam = topla(x, 10); // DUR
        dugme.setText("Hazır");
        final String selam = bos == null ? "Merhaba" : bos;
        dugme.setOnClickListener(v -> {
            int tik = sayac + 1; // TIK
            sayac = tik;
            dugme.setText(selam + tik); // TIK2
        });
        dugme.setOnLongClickListener(new android.view.View.OnLongClickListener() {
            @Override public boolean onLongClick(android.view.View v) {
                toplam++; // UZUN
                return selam.isEmpty();
            }
        });
    }

    int topla(int a, int b) {
        int sonuc = a + b; // TOPLA
        return sonuc;
    }

    @Override public boolean onCreateOptionsMenu(android.view.Menu menu) {
        menu.add(0, 1, 0, "Dongu");
        menu.add(0, 2, 0, "Hata");
        menu.add(0, 3, 0, "Yakala");
        menu.add(0, 4, 0, "Sonsuz");
        menu.add(0, 5, 0, "Sonra");
        return true;
    }
    @Override public boolean onOptionsItemSelected(android.view.MenuItem item) {
        switch (item.getItemId()) {
            case 1:
                for (int i = 0; i < 5; i++) {
                    toplam += i; // DONGU
                }
                zincir();
                break;
            case 2:
                int n = Integer.parseInt("abc"); // HATA
                break;
            case 3:
                try { Integer.parseInt("xyz"); } catch (NumberFormatException e) { toplam = -1; }
                break;
            case 4:
                while (toplam != 123456) {
                    sayac++;
                }
                break;
            case 5:
                new Handler().postDelayed(() -> dugme.setText("gec"), 100); // SONRA
                break;
        }
        return true;
    }
    void zincir() {
        String s = new StringBuilder() // ZINCIR
            .append("a")
            .append("b")
            .toString();
        dugme.setText(s);
    }
}
`;
const FILE = 'src/com/ornek/ayikla/MainActivity.java';
const lineOf = (mark) => SOURCE.split('\n').findIndex(l => l.includes('// ' + mark)) + 1;

let root; let studio; let id; let leave;
const events = [];
const call = (name, body = {}) => studio.actions[name]({ id, ...body });
const debug = (op, body = {}) => call('debug', { op, ...body });
/** Waits for the next event (after those already used) that fits. */
let used = 0;
async function event(fits, what) {
    const end = Date.now() + 15000;
    while (Date.now() < end) {
        const at = events.findIndex((e, i) => i >= used && fits(e));
        if (at >= 0) { used = at + 1; return events[at]; }
        await new Promise(r => setTimeout(r, 10));
    }
    throw new Error(`no event: ${what}\n${events.slice(-5).map(e => JSON.stringify(e).slice(0, 300)).join('\n')}`);
}
const paused = () => event(e => e.type === 'debug' && e.state === 'paused', 'paused');
const screen = () => event(e => e.type === 'screen', 'screen');
const where = (p) => { const f = p.frames.find(x => x.user); return `${f.method}:${f.line}`; };
const breakpoints = (list, more = {}) => debug('breakpoints', { breakpoints: list.map((b, i) => ({ id: String(i + 1), path: FILE, ...(typeof b === 'string' ? { line: lineOf(b) } : b) })), ...more });
const evaluate = async (text, frame = 0) => { const { result } = await debug('evaluate', { text, frame }); return result.error ? 'HATA ' + result.error : result.value; };
const run = async (list, more) => { await breakpoints(list, more); used = events.length; const r = await call('run', { debug: true }); assert.equal(r.ok, true, JSON.stringify(r.diagnostics)); return r; };
const menu = (n) => call('dispatch', { event: { type: 'menu', id: n } });
const text = (s) => { const b = []; (function walk(n) { if (!n) return; b.push(n.attrs['android:text']); (n.children || []).forEach(walk); })(s.tree); return b.find(Boolean); };

before(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'lab ayıkla '));
    studio = createStudioApi({ root, sdkBuildDir: path.join(REPO, 'android-sdk', 'build'), loadExamples: () => [] });
    id = (await studio.actions.create({ template: 'empty', appName: 'Ayıkla', packageName: 'com.ornek.ayikla', minSdk: 24 })).id;
    const { files } = await call('load');
    const main = files.find(f => f.path === FILE);
    await call('write', { path: FILE, text: SOURCE, base: main.hash });
    leave = studio.subscribe(id, (m) => events.push(m));
});
afterEach(() => call('stop'));
after(() => {
    leave();
    studio.dispose();
    if (asciiPath(root) !== root) fs.rmdirSync(asciiPath(root));
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
});

test('stops in onCreate, shows variables, and the phone gets its screen afterwards', async () => {
    const r = await run(['DUR']);
    assert.equal(r.paused, true);
    const set = events.find((e, i) => i >= used - 3 && e.state === 'breakpoints');
    assert.deepEqual(set.breakpoints, [{ id: '1', line: lineOf('DUR'), verified: true }]);
    const p = await paused();
    assert.equal(p.reason, 'breakpoint');
    assert.equal(p.breakpoint, '1');
    assert.equal(where(p), 'onCreate:' + lineOf('DUR'));
    assert.equal(p.frames[p.frame].path, FILE);
    assert.equal(p.thread.name, 'main');
    assert.deepEqual((await call('load')).debug.state, 'paused');

    const { items } = await debug('variables', { frame: 0 });
    const v = Object.fromEntries(items.map(i => [i.name, i]));
    assert.equal(v.x.value, '5');
    assert.equal(v.buyuk.value, '1099511627776');
    assert.equal(v.pi.value, '3.14');
    assert.equal(v.kesir.value, '0.1');
    assert.equal(v.harf.value, "'ş'");
    assert.equal(v.kutu.value, '42');
    assert.equal(v.kutu.type, 'Integer');
    assert.equal(v.bos.value, 'null');
    assert.equal(v.sayilar.value, 'int[3] {3, 1, 2}');
    assert.equal(v.adlar.value, 'String[2] {"Ali", null}');
    assert.equal(v.renk.value, 'MAVI');
    assert.equal(v.liste.value, 'ArrayList (2)');
    assert.equal(v.notlar.value, 'HashMap (1)');
    assert.ok(!('selam' in v), 'a variable that has no value yet is not shown');

    const list = (await debug('children', { ref: v.liste.ref })).items;
    assert.deepEqual(list.map(i => [i.name, i.value, i.type]), [['[0]', 'MainActivity.Ogrenci {ad="Ayşe", not=85, sonraki=null}', 'MainActivity.Ogrenci'], ['[1]', 'Yazili(Can)', 'MainActivity.Yazili']]);
    assert.deepEqual((await debug('children', { ref: list[1].ref })).items.map(i => i.name), ['ad', 'not', 'sonraki']);
    assert.deepEqual((await debug('children', { ref: v.notlar.ref })).items.map(i => [i.name, i.value]), [['"mat"', '90']]);
    const self = (await debug('children', { ref: v.this.ref })).items;
    assert.equal(self.find(i => i.name === 'baslik').value, '"Öğrenci \\"A\\""');
    assert.equal(self.find(i => i.name === 'sayac').value, '7');
    const android = self.find(i => i.kind === 'group');
    assert.equal(android.name, 'Activity');
    assert.ok((await debug('children', { ref: android.ref })).items.length > 3);

    await debug('resume');
    const s = await screen();
    assert.equal(s.screen.crashed, null);
    assert.equal(text(s.screen), 'Hazır');
    await assert.rejects(debug('variables'), /not-paused/);
});

test('expressions behave like Java', async () => {
    await run(['DUR']);
    await paused();
    const cases = {
        'x + 2 * 3': '11', '7 / 2': '3', '7 / 2.0': '3.5', '-7 % 3': '-1', '1 + "a" + 2': '"1a2"', '"a" + \'b\' + 1.0f + null': '"ab1.0null"', "'a' + 1": '98', "(char) ('a' + 1)": "'b'",
        '2147483647 + 1': '-2147483648', '1L + 2147483647': '2147483648', '0xFF & 0x0F': '15', '-16 >>> 28': '15', '~5': '-6', '1e10': '1.0E10', '100.0': '100.0', '1 / 3f': '0.33333334', '(int) 3.99': '3', '(byte) 200': '-56',
        'x > 3 && bos == null': 'true', 'bos != null && bos.length() > 0': 'false', '!(x == 5)': 'false', 'x > 3 ? "büyük" : "küçük"': '"büyük"',
        'baslik.length()': '11', 'this.baslik.substring(0, 7).toUpperCase()': '"ÖĞRENCI"', 'liste.get(0).ad': '"Ayşe"', 'liste.size()': '2', 'liste.get(0).gecti()': 'true', 'liste.get(0).gecti(90)': 'false',
        'liste.get(1) instanceof Yazili': 'true', '((Ogrenci) liste.get(1)).not': '1', 'notlar.get("mat") + 1': '91', 'notlar.containsKey("fen")': 'false', 'sayilar[1] + sayilar.length': '4', 'kutu == 42': 'true', 'kutu * 2': '84',
        'Ogrenci.enYuksek(3, 9)': '9', 'Math.max(x, 8)': '8', 'Integer.parseInt("12")': '12', 'java.util.Collections.max(java.util.Arrays.asList(kutu))': '42', 'String.format("%d-%s", x, "a")': '"5-a"', 'String.format("bos")': '"bos"', 'KDV': '0.2', 'MainActivity.sayac': '7', 'renk == Renk.MAVI': 'true', 'Renk.KIRMIZI.name()': '"KIRMIZI"',
        'topla(2, 3)': '5', 'new Ogrenci("Efe", 40).gecti()': 'false', 'new ArrayList<String>().isEmpty()': 'true', 'String.valueOf(pi)': '"3.14"', 'x == 5.0': 'true', 'harf': "'ş'", 'buyuk + 1': '1099511627777', 'getClass().getSimpleName()': '"MainActivity"',
        'x += 1.5': '6', 'x++': '6', 'x': '7', 'sayilar[0] = 9': '9', 'sayilar[0]': '9', 'toplam = x': '7', 'this.toplam': '7', 'x = 5;': '5'
    };
    const got = {};
    for (const k of Object.keys(cases)) got[k] = await evaluate(k);
    // toUpperCase() uses the language of the computer.
    got['this.baslik.substring(0, 7).toUpperCase()'] = got['this.baslik.substring(0, 7).toUpperCase()'].replace('İ', 'I');
    assert.deepEqual(got, cases);
    for (const [k, re] of Object.entries({
        yok: /"yok" burada tanımlı değil/, 'x +': /eksik/, 'x y': /Beklenmeyen "y"/, 'bos.length()': /"bos" null/, 'sayilar[7]': /7\. elemanı yok/, 'x / 0': /Sıfıra bölme/, 'Integer.parseInt("a")': /NumberFormatException: For input string/, 'x.a': /int bir nesne değil/,
        'baslik.olmaz()': /"olmaz" metodu bulunamadı/, 'baslik.charAt("a")': /charAt\(String\) için uygun metot yok/, 'bos = 5': /Integer|int, String yerine/, '(Ogrenci) liste.get(0) + ': /eksik/, '(Yazili) liste.get(0)': /ClassCastException/, Ogrenci: /bir sınıf/, '': /boş/, '#': /karakter/
    })) assert.match(await evaluate(k), new RegExp('^HATA .*(' + re.source + ')'), k);
});

test('step over, into and out; changing a variable changes the app', async () => {
    await run(['DUR']);
    await paused();
    await debug('into');
    let p = await paused();
    assert.equal(p.reason, 'step');
    assert.equal(where(p), 'topla:' + lineOf('TOPLA'));
    assert.deepEqual((await debug('variables', { frame: 0 })).items.map(i => i.name + '=' + i.value).slice(0, 2), ['a=5', 'b=10']);
    assert.equal((await debug('assign', { frame: 0, name: 'b', text: '95' })).result.value, '95');
    await debug('over');
    p = await paused();
    assert.equal(where(p), 'topla:' + (lineOf('TOPLA') + 1));
    assert.equal(await evaluate('sonuc'), '100');
    assert.equal(await evaluate('x', 1), '5', 'a variable of the calling method');
    await debug('out');
    p = await paused();
    assert.equal(where(p), 'onCreate:' + lineOf('DUR'));
    await debug('over');
    p = await paused();
    assert.equal(where(p), 'onCreate:' + (lineOf('DUR') + 1));
    assert.equal(await evaluate('toplam'), '100');
    await debug('runTo', { path: FILE, line: lineOf('TIK2') + 2 });
    p = await paused();
    assert.equal(where(p), 'onCreate:' + (lineOf('TIK2') + 2));
    assert.equal(await evaluate('selam'), '"Merhaba"');
    const vars = (await debug('variables', { frame: 0 })).items;
    const array = vars.find(i => i.name === 'sayilar');
    assert.equal((await debug('assign', { frame: 0, ref: array.ref, name: '[2]', text: 'x * 10' })).result.value, '50');
    const self = vars.find(i => i.name === 'this');
    assert.equal((await debug('assign', { frame: 0, ref: self.ref, name: 'baslik', text: '"Yeni"' })).result.value, '"Yeni"');
    assert.match((await debug('assign', { frame: 0, ref: self.ref, name: 'toplam', text: '"a"' })).result.error, /String, int yerine/);
    assert.equal(await evaluate('baslik + sayilar[2]'), '"Yeni50"');
});

test('a lambda and an anonymous class see the variables around them', async () => {
    const r = await run(['TIK', 'UZUN']);
    assert.equal(r.paused, undefined);
    const key = (function find(n) { if (/Button$/.test(n.tag)) return n.key; for (const c of n.children || []) { const k = find(c); if (k) return k; } return null; })(r.screen.tree);
    const answer = await call('dispatch', { event: { type: 'click', key } });
    assert.equal(answer.paused, true);
    let p = await paused();
    assert.equal(where(p), 'onCreate (lambda):' + lineOf('TIK'));
    assert.equal(await evaluate('selam + sayac'), '"Merhaba7"');
    await debug('over'); await paused();
    await debug('over'); p = await paused();
    assert.equal(where(p), 'onCreate (lambda):' + lineOf('TIK2'));
    // Past the end of the listener the app simply goes on.
    await debug('over');
    p = await event(e => e.type === 'screen' || e.state === 'paused', 'end of the listener');
    if (p.type === 'debug') { assert.equal(where(p), 'onCreate (lambda):' + (lineOf('TIK2') + 1)); await debug('over'); p = await event(e => e.type === 'screen' || e.state === 'paused', 'screen'); }
    assert.equal(text(p.screen), 'Merhaba8');
    await call('dispatch', { event: { type: 'longClick', key } });
    p = await paused();
    assert.equal(where(p), 'onLongClick:' + lineOf('UZUN'));
    assert.equal(await evaluate('selam.length() + toplam'), '22');
    assert.equal(await evaluate('MainActivity.this.toplam'), '15');
    assert.ok((await debug('variables', { frame: 0 })).items.some(i => i.name === 'selam' && i.value === '"Merhaba"'));
});

test('conditions, loops, chained calls, changes while the app runs, and muting', async () => {
    await run([{ line: lineOf('DONGU'), condition: 'i == 3' }, 'ZINCIR']);
    await menu(1);
    let p = await paused();
    assert.equal(await evaluate('i'), '3');
    await debug('resume');
    p = await paused();
    assert.equal(where(p), 'zincir:' + lineOf('ZINCIR'));
    await debug('resume');
    assert.equal(text((await screen()).screen), 'ab', 'a call over several lines stops once');

    const news = await breakpoints([{ line: lineOf('DONGU') - 1 }, { line: 9999 }, { line: 0 }]);
    assert.deepEqual(news.breakpoints.map(b => b.verified), [true, false, false], 'line 0: typed after the app was started');
    await menu(1);
    p = await paused();
    assert.equal(where(p), 'onOptionsItemSelected:' + (lineOf('DONGU') - 1));
    await breakpoints([{ line: lineOf('DONGU'), condition: 'i = 1' }]);
    await debug('resume');
    p = await paused();
    assert.match(p.error, /Koşul/);
    await breakpoints(['DONGU'], { muted: true });
    await debug('resume');
    await screen();
    const r = await menu(1);
    assert.equal(r.paused, undefined);
});

test('exceptions: the line that would crash the app, not the ones that are handled', async () => {
    await run([], { exceptions: 'uncaught' });
    assert.equal((await menu(3)).paused, undefined);
    assert.equal((await menu(2)).paused, true);
    let p = await paused();
    assert.equal(p.reason, 'exception');
    assert.equal(p.exception.type, 'NumberFormatException');
    assert.match(p.exception.message, /abc/);
    assert.equal(p.frames[p.frame].line, lineOf('HATA'));
    assert.match((await debug('variables', { frame: p.frame })).items[0].value, /NumberFormatException/);
    await debug('resume');
    await event(e => e.state === 'ended', 'ended');
    const s = await event(e => e.type === 'screen' && e.screen.crashed, 'crash');
    assert.equal(s.screen.crashed.line, lineOf('HATA'));
    assert.equal((await call('load')).debug, null);

    await run([], { exceptions: 'all' });
    await menu(3);
    p = await paused();
    assert.equal(p.exception.type, 'NumberFormatException');
    assert.match(p.exception.message, /xyz/);
});

test('pause finds an endless loop and stop ends a paused app', async () => {
    await run([]);
    const waiting = menu(4);
    await new Promise(r => setTimeout(r, 300));
    await debug('pause');
    const p = await paused();
    assert.equal(p.reason, 'pause');
    assert.match(where(p), /^onOptionsItemSelected:/);
    assert.equal((await waiting).paused, true);
    await debug('assign', { frame: p.frame, name: 'toplam', text: '123456' });
    await debug('resume');
    await screen();

    // Nothing runs now: the app can still be paused, but it cannot run methods.
    await debug('pause');
    const idle = await paused();
    assert.equal(idle.canCall, false);
    await debug('resume');
    assert.equal((await menu(5)).paused, undefined);
    assert.equal(text((await event(e => e.type === 'screen' && text(e.screen) === 'gec', 'later screen')).screen), 'gec');
    await debug('pause');
    await paused();
    await call('stop');
    await event(e => e.state === 'ended', 'ended');
    await assert.rejects(debug('resume'), /not-debugging/);
});

test('a normal run has no debugger and ignores breakpoints', async () => {
    await breakpoints(['DUR']);
    const r = await call('run');
    assert.equal(r.paused, undefined);
    assert.equal(text(r.screen), 'Hazır');
    await assert.rejects(debug('pause'), /not-debugging/);
});

test('number formats and type names', () => {
    assert.deepEqual([1, 0.001, 1e7, 1.5e-5, -0, 123456.789, Infinity].map(n => javaDouble(n)), ['1.0', '0.001', '1.0E7', '1.5E-5', '-0.0', '123456.789', 'Infinity']);
    assert.equal(javaDouble(Math.fround(3.14), true), '3.14');
    assert.deepEqual(['I', '[[I', 'Ljava/util/Map$Entry;', 'Lcom/a/B$1;'].map(typeName), ['int', 'int[][]', 'Map.Entry', 'B$1']);
    assert.equal(parse('(a) + b', (tr) => tr).op, 'binary');
    assert.equal(parse('(List<String>) b', (tr) => tr).type, 'List');
});
