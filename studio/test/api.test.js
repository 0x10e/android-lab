'use strict';
/* node --test studio/test/api.test.js  (needs a JDK; APK tests also need the Android SDK) */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { createStudioApi } = require('../api');
const { asciiPath } = require('../asciiPath');
const { locateToolchain } = require('../../vscode-extension/lib/sdkLocator');

const REPO = path.join(__dirname, '..', '..');
const LESSONS = path.join(REPO, 'dersler', 'ornekler');
const examples = !fs.existsSync(LESSONS) ? [] : JSON.parse(fs.readFileSync(path.join(LESSONS, 'index.json'), 'utf8')).map(x => ({ ...x, code: fs.readFileSync(path.join(LESSONS, x.file), 'utf8') }));
const tc = locateToolchain();
let root;
let studio;
let call;

before(() => {
    // Spaces and Turkish letters on purpose: user folders look like this.
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'lab öğrenci ığş '));
    studio = createStudioApi({ root, sdkBuildDir: path.join(REPO, 'android-sdk', 'build'), loadExamples: () => examples });
    call = (name, body = {}) => studio.actions[name](body);
});
after(() => {
    studio.dispose();
    if (asciiPath(root) !== root) fs.rmdirSync(asciiPath(root)); // the alias, not the folder
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
});

const rejects = (promise, code) => assert.rejects(promise, (e) => { assert.equal(e.message, code); return true; });
const find = (node, fn) => (!node ? null : fn(node) ? node : (node.children || []).reduce((hit, c) => hit || find(c, fn), null));

for (const id of ['empty', 'login', 'calculator', 'timer', 'multiscreen', 'notes', 'database']) {
    test(`template ${id}: no problems, runs, builds a signed APK`, async (t) => {
        const { id: pid } = await call('create', { template: id, appName: 'Öğrenci ' + id, packageName: 'com.ornek.t' + id, minSdk: 24 });
        const { project, files } = await call('load', { id: pid });
        assert.ok(files.length >= 5);
        const main = files.find(f => f.path.endsWith('MainActivity.java'));
        const check = (await call('lang', { id: pid, op: 'check', path: main.path })).result;
        assert.deepEqual(check.diagnostics, []);
        const run = await call('run', { id: pid });
        assert.equal(run.ok, true, JSON.stringify(run.diagnostics));
        assert.equal(run.screen.crashed, null);
        assert.ok(run.screen.tree);
        await call('stop', { id: pid });
        if (!tc.canBuildApk) return t.diagnostic('Android SDK not found, APK build skipped');
        const built = await call('build', { id: pid });
        assert.equal(built.ok, true, built.stage + ': ' + built.error);
        const apk = path.join(path.join(asciiPath(root), path.relative(root, project.dir)), 'build', fs.readdirSync(path.join(project.dir, 'build')).find(f => f.endsWith('.apk')));
        const out = execFileSync(tc.jdk.java, ['--enable-native-access=ALL-UNNAMED', '-jar', tc.sdk.apksignerJar, 'verify', '--print-certs', apk], { encoding: 'utf8' });
        assert.match(out, /certificate SHA-256/);
    });
}

test('templates in English: no Turkish text left, no problems, they run', async () => {
    for (const template of ['empty', 'login', 'calculator', 'timer', 'multiscreen', 'notes', 'database', 'material', 'sections']) {
        const { id } = await call('create', { template, lang: 'en', appName: 'Demo ' + template, packageName: 'com.example.en' + template, minSdk: 24 });
        const { files } = await call('load', { id });
        for (const f of files.filter(f => /\.(java|xml)$/.test(f.path))) assert.doesNotMatch(f.text, /[çğıöşüÇĞİÖŞÜ]/, template + ' ' + f.path);
        for (const f of files.filter(f => f.path.endsWith('.java'))) assert.deepEqual((await call('lang', { id, op: 'check', path: f.path })).result.diagnostics, [], f.path);
        const run = await call('run', { id });
        assert.equal(run.ok, true, template + ': ' + JSON.stringify(run.diagnostics));
        assert.equal(run.screen.crashed, null, template);
        await call('stop', { id });
    }
});

test('AppCompat projects build with the bundled stand-in classes', async (t) => {
    const { id } = await call('create', { template: 'empty', appName: 'Uyum', packageName: 'com.ornek.uyum', minSdk: 24 });
    const { files } = await call('load', { id });
    const main = files.find(f => f.path.endsWith('MainActivity.java'));
    const text = main.text.replace('import android.app.Activity;', 'import androidx.appcompat.app.AppCompatActivity;').replace('extends Activity', 'extends AppCompatActivity');
    await call('write', { id, path: main.path, text, base: main.hash });
    assert.deepEqual((await call('lang', { id, op: 'check', path: main.path })).result.diagnostics, []);
    if (!tc.canBuildApk) return t.diagnostic('Android SDK not found, APK build skipped');
    const built = await call('build', { id });
    assert.equal(built.ok, true, built.stage + ': ' + built.error);
});

test('every lesson example becomes a project that runs', { skip: !examples.length && 'no lesson pack' }, async () => {
    assert.ok(examples.length >= 27);
    for (const ex of examples) {
        const { id } = await call('create', { template: 'empty', exampleId: ex.id, appName: ex.id, packageName: 'com.ornek.ders', minSdk: 24 });
        const run = await call('run', { id });
        assert.equal(run.ok, true, ex.id + ': ' + JSON.stringify(run.diagnostics));
        assert.equal(run.screen.crashed, null, ex.id);
        const button = find(run.screen.tree, n => n.hasClick);
        if (button && button.key != null) {
            const { screen } = await call('dispatch', { id, event: { type: 'click', key: button.key } });
            assert.equal(screen.crashed, null, ex.id + ' click: ' + JSON.stringify(screen.crashed));
        }
        await call('stop', { id });
    }
});

test('unsaved text is checked, broken code reports a position', async () => {
    const { id } = await call('create', { template: 'empty', appName: 'Hata', packageName: 'com.ornek.hata', minSdk: 24 });
    const { files } = await call('load', { id });
    const main = files.find(f => f.path.endsWith('MainActivity.java'));
    const text = main.text.replace('super.onCreate(savedInstanceState);', 'super.onCreate(savedInstanceState);\n        int x = "a";');
    const { result } = await call('lang', { id, op: 'check', path: main.path, overlay: { [main.path]: text } });
    const errors = result.diagnostics.filter(d => d.severity === 'error');
    assert.equal(errors.length, 1);
    assert.equal(text.split('\n')[errors[0].line - 1].trim(), 'int x = "a";');
    await call('write', { id, path: main.path, text, base: main.hash });
    const run = await call('run', { id });
    assert.equal(run.ok, false);
    assert.equal(run.stage, 'compile');
});

test('files: conflict, history, rename, trash, unsafe paths', async () => {
    const { id } = await call('create', { template: 'empty', appName: 'Dosya', packageName: 'com.ornek.dosya', minSdk: 24 });
    const { files, project } = await call('load', { id });
    const f = files.find(x => x.path.endsWith('strings.xml'));
    await call('write', { id, path: f.path, text: f.text + '\n', base: f.hash });
    await rejects(call('write', { id, path: f.path, text: 'x', base: f.hash }), 'conflict');
    const { items } = await call('history', { id, path: f.path });
    assert.equal(items.length, 1);
    assert.equal((await call('history', { id, path: f.path, ts: items[0].ts })).text, f.text);
    for (const p of ['../x.xml', 'C:/x.xml', '/x.xml', 'a/../../x.xml', '.git/config', 'a\\..\\..\\x.xml', 'a:b.xml', 'a./b.xml', '']) await rejects(call('write', { id, path: p, text: 'x' }), 'bad-path');
    await rejects(call('write', { id, path: 'a.exe', text: 'x' }), 'bad-extension');
    await call('write', { id, path: 'notlar/a.md', text: 'x' });
    await call('rename', { id, from: 'notlar/a.md', to: 'notlar/b.md' });
    await call('remove', { id, path: 'notlar' });
    assert.equal(fs.existsSync(path.join(project.dir, 'notlar')), false);
    assert.equal(fs.readdirSync(path.join(root, '.cache', 'studio', 'trash', id)).length, 1);
    await call('zip', { id });
    assert.ok(fs.statSync(path.join(root, '.cache', 'studio', 'zip', id + '.zip')).size > 500);
});

test('new items: an activity is registered in the manifest, bad names are refused', async () => {
    const { id } = await call('create', { template: 'empty', appName: 'Yeni', packageName: 'com.ornek.yeni', minSdk: 24 });
    const { files } = await call('newItem', { id, kind: 'activity', name: 'IkinciActivity' });
    assert.ok(files.some(f => f.endsWith('IkinciActivity.java')));
    const loaded = await call('load', { id });
    assert.ok(loaded.project.activities.some(a => a.name.endsWith('IkinciActivity')));
    await assert.rejects(call('newItem', { id, kind: 'activity', name: 'IkinciActivity' }));
    await assert.rejects(call('newItem', { id, kind: 'class', name: '1Kotu' }));
    await assert.rejects(call('newItem', { id, kind: 'layout:LinearLayout', name: 'Büyük Ad' }));
    for (const kind of ['class', 'interface', 'enum', 'adapter', 'sqlite']) await call('newItem', { id, kind, name: 'Deneme' + kind });
    for (const kind of ['layout:LinearLayout', 'layout:ScrollView', 'menu', 'shape', 'selector', 'vector', 'values']) await call('newItem', { id, kind, name: 'deneme_' + kind.replace(/\W.*/, '') + (kind.endsWith('ScrollView') ? '2' : '') });
    const main = (await call('load', { id })).files.find(f => f.path.endsWith('MainActivity.java'));
    assert.deepEqual((await call('lang', { id, op: 'check', path: main.path })).result.diagnostics.filter(d => d.severity === 'error'), []);
    if (tc.canBuildApk) { const built = await call('build', { id }); assert.equal(built.ok, true, built.stage + ': ' + built.error); }
});

test('a lesson sent from the lesson page becomes a project with the edited code', async () => {
    const widgets = [{ id: 'editText_Ad', type: 'EditText', text: 'Ayşe' }, { id: 'button_1', type: 'Button', text: 'Yaz', onClick: 'yaz' }, { id: 'textView_1', type: 'TextView', text: '-' }];
    const code = `import android.os.Bundle;
import android.view.View;
import android.widget.*;
import androidx.appcompat.app.AppCompatActivity;

public class MainActivity extends AppCompatActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
    }

    public void yaz(View view) {
        EditText ad = findViewById(R.id.editText_Ad);
        TextView sonuc = findViewById(R.id.textView_1);
        sonuc.setText("Merhaba " + ad.getText());
    }
}
`;
    for (const source of [
        { mode: 'activity', title: 'Selam', widgets, code },
        { mode: 'snippet', title: 'Selam', widgets, code: 'textView_1.setText("Merhaba " + editText_Ad.getText());\n' }
    ]) {
        const { id } = await call('create', { template: 'example', appName: 'Selam ' + source.mode, packageName: 'com.ornek.selam' + source.mode, source });
        const { files } = await call('load', { id });
        const main = files.find(f => f.path.endsWith('MainActivity.java'));
        assert.match(main.text, /"Merhaba " \+/);
        assert.deepEqual((await call('lang', { id, op: 'check', path: main.path })).result.diagnostics.filter(d => d.severity === 'error'), []);
        let run = await call('run', { id });
        assert.equal(run.ok, true, JSON.stringify(run.diagnostics));
        const button = find(run.screen.tree, n => n.idName === 'button_1');
        run = await call('dispatch', { id, event: { type: 'click', key: button.key } });
        assert.equal(find(run.screen.tree, n => n.idName === 'textView_1').attrs['android:text'], 'Merhaba Ayşe');
    }
});

test('preferences survive a restart until the data is cleared', async () => {
    const { id } = await call('create', { template: 'login', appName: 'Kayit', packageName: 'com.ornek.kayit', minSdk: 24 });
    const launch = async () => (await call('run', { id })).screen;
    const byId = (s, name) => find(s.tree, n => n.idName === name);
    let s = await launch();
    const send = async (type, name, extra) => { s = (await call('dispatch', { id, event: { type, key: byId(s, name).key, ...extra } })).screen; };
    await send('text', 'editText_Kullanici', { value: 'admin' });
    await send('text', 'editText_Sifre', { value: '1234' });
    await send('toggle', 'checkBox_Hatirla', { checked: true });
    await send('click', 'button_Giris');
    assert.equal(s.stackDepth, 2);
    s = await launch();
    assert.equal(byId(s, 'editText_Kullanici').attrs['android:text'], 'admin');
    await call('clearData', { id });
    s = await launch();
    assert.equal(byId(s, 'editText_Kullanici').attrs['android:text'] || '', '');
});
