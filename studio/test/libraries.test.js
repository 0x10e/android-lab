'use strict';
/*
 * Real Android libraries without Gradle. The first tests need nothing; the last ones build APKs and need the
 * Android SDK and, the first time, the internet (LAB_OFFLINE=1 skips them).
 */
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const lib = path.join(__dirname, '..', '..', 'vscode-extension', 'lib');
const { wanted, compareVersions, resolve, labHome } = require(path.join(lib, 'androidLibs'));
const { mergeManifests, sdkLevels } = require(path.join(lib, 'manifest'));
const { themeFixes } = require(path.join(lib, 'themes'));
const { readZip, writeZip, entry, unpack, extract } = require(path.join(lib, 'zip'));
const { locateToolchain } = require(path.join(lib, 'sdkLocator'));
const { createStudioApi } = require('../api');
const { asciiPath } = require('../asciiPath');

const tc = locateToolchain();
const online = !process.env.LAB_OFFLINE && tc.canBuildApk;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lab ığş '));
const studio = createStudioApi({ root, sdkBuildDir: path.join(__dirname, '..', '..', 'android-sdk', 'build'), loadExamples: () => [], fetchLibraries: true });
const call = (name, body) => studio.actions[name](body);
after(() => {
    studio.dispose();
    if (asciiPath(root) !== root) fs.rmdirSync(asciiPath(root));
    fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
});

const java = (text) => ({ path: 'src/A.java', text });
const names = (w) => w.roots.map(r => r.split(':')[1]);

test('versions are ordered like in Gradle', () => {
    const list = ['1.0-alpha01', '1.0-beta02', '1.0-rc01', '1.0', '1.0.1', '1.9.0', '1.10.0', '9999.0-empty-to-avoid-conflict-with-guava'];
    assert.deepEqual([...list].reverse().sort(compareVersions), list);
    assert.equal(compareVersions('1.0', '1.0.0'), 0);
});

test('the code and the layouts say which libraries a project needs', () => {
    assert.deepEqual(wanted({ files: [java('import android.app.Activity; // androidx.room.Room')] }), { roots: [], processors: [], standIns: false });
    assert.equal(wanted({ files: [java('import androidx.appcompat.app.AppCompatActivity;')] }).standIns, true, 'simple apps stay small');
    assert.deepEqual(names(wanted({ files: [java('import androidx.appcompat.app.AppCompatActivity; class A { void x() { getSupportFragmentManager(); } }')] })), ['appcompat']);
    assert.deepEqual(names(wanted({ files: [{ path: 'res/layout/a.xml', text: '<androidx.recyclerview.widget.RecyclerView/><!-- androidx.cardview.widget.CardView -->' }] })), ['recyclerview']);
    assert.deepEqual(names(wanted({ files: [{ path: 'res/values/t.xml', text: '<style name="A" parent="Theme.Material3.DayNight"/>' }] })), ['material']);
    const room = wanted({ files: [java('import androidx.room.Room;')], dependencies: ['androidx.room:room-runtime:2.6.0'] });
    assert.deepEqual(room.roots, ['androidx.room:room-runtime:2.6.0'], 'the version in the project wins');
    assert.equal(room.processors.length, 1);
});

test('ZIP files survive reading and writing, unsafe names are refused', () => {
    const file = path.join(root, 'a.zip');
    writeZip(file, [entry('a/ğ.txt', Buffer.from('merhaba'.repeat(50))), entry('b.bin', Buffer.from([1, 2, 3]), true)]);
    assert.deepEqual(readZip(file).map(e => [e.name, e.method, unpack(e).length]), [['a/ğ.txt', 8, 350], ['b.bin', 0, 3]]);
    writeZip(file, [entry('../out.txt', Buffer.from('x'))]);
    assert.throws(() => extract(file, path.join(root, 'to')), /Unsafe/);
});

test('library manifests are merged into the manifest of the app', () => {
    const app = `<?xml version="1.0"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.a">
    <uses-sdk android:minSdkVersion="26" android:targetSdkVersion="37" />
    <uses-permission android:name="android.permission.INTERNET" />
    <application android:label="A">
        <activity android:name=".Main" />
        <provider android:name="androidx.startup.InitializationProvider" android:authorities="x"><meta-data android:name="mine" /></provider>
        <service android:name="com.lib.Unwanted" tools:node="remove" />
    </application>
</manifest>`;
    const one = '<manifest package="com.lib"><uses-sdk android:minSdkVersion="21"/><uses-permission android:name="android.permission.INTERNET"/><permission android:name="${applicationId}.P"/><application android:appComponentFactory="F"><service android:name="com.lib.Unwanted"/><activity android:name=".LibActivity"/><provider android:name="androidx.startup.InitializationProvider" tools:node="merge"><meta-data android:name="one"/></provider></application></manifest>';
    const two = '<manifest package="com.two"><application><provider android:name="androidx.startup.InitializationProvider"><meta-data android:name="two"/></provider></application></manifest>';
    const out = mergeManifests(app, 'com.app', [{ text: one }, { text: two }], { theme: '@style/T', targetSdk: 36 });
    const count = (s) => out.split(s).length - 1;
    assert.equal(count('android.permission.INTERNET'), 1);
    assert.equal(count('"com.app.P"'), 1);
    assert.equal(count('"com.lib.LibActivity"'), 1);
    assert.equal(count('InitializationProvider'), 1);
    for (const n of ['mine', 'one', 'two']) assert.equal(count(`"${n}"`), 1, n);
    assert.equal(count('Unwanted'), 0);
    assert.match(out, /<application android:appComponentFactory="F" android:theme="@style\/T" android:label="A">/);
    assert.deepEqual(sdkLevels(out), { min: 26, target: 36 });
    assert.equal(out.split('\n').findIndex(l => l.includes('.Main')), app.split('\n').findIndex(l => l.includes('.Main')), 'line numbers stay the same');
    assert.match(mergeManifests('<manifest package="a"><application/></manifest>', 'a', [{ text: two }], {}), /<application><provider .*<\/provider><\/application>/);
});

test('themes: classic layout below the bars, library themes for library views', () => {
    const manifestPath = '/p/AndroidManifest.xml';
    const run = (styles, code, options = {}) => themeFixes({
        project: { manifestPath }, targetApi: 35, platformApi: 36, libs: [], ...options,
        files: [{ path: manifestPath, text: `<manifest><application ${options.theme === undefined ? 'android:theme="@style/AppTheme"' : options.theme}><activity android:name=".A"/></application></manifest>` },
            ...Object.entries(styles).map(([f, text]) => ({ path: `/p/res/${f}/styles.xml`, text })), { path: '/p/src/A.java', text: code }]
    });
    const own = { values: '<style name="AppTheme" parent="@android:style/Theme.Material.Light.DarkActionBar"><item name="android:colorPrimary">#123456</item></style>', 'values-night': '<style name="AppTheme" parent="@android:style/Theme.Material" />' };
    const plain = run(own, 'class A extends Activity {}');
    assert.deepEqual(Object.keys(plain.values), ['values', 'values-night'], 'dark mode as well');
    assert.match(plain.values.values, /parent="@android:style\/Theme\.Material\.Light\.DarkActionBar">\s*<item name="android:windowOptOutEdgeToEdgeEnforcement">true/);
    assert.deepEqual(run(own, 'EdgeToEdge.enable(this);').values, {}, 'the app handles the bars itself');
    assert.deepEqual(run(own, '', { targetApi: 34 }).values, {});
    assert.deepEqual(run(own, '', { platformApi: 34 }).values, {}, 'an older platform does not know the attribute');
    const none = run({}, '', { theme: '' });
    assert.equal(none.theme, '@style/LabAppTheme');
    assert.match(none.values.values, /Theme\.DeviceDefault\.Light\.DarkActionBar/);
    const compat = run(own, 'class A extends AppCompatActivity {}', { libs: ['androidx.appcompat:appcompat:1.7.1'] });
    assert.match(compat.values.values, /parent="@style\/Theme\.AppCompat\.Light\.DarkActionBar">\s*<item name="colorPrimary">#123456/);
    assert.match(compat.values['values-night'], /parent="@style\/Theme\.AppCompat"/);
    const material = run({ values: '<style name="AppTheme" parent="Theme.Material3.DayNight"/>' }, 'EdgeToEdge.enable(this); class A extends AppCompatActivity {}', { libs: ['androidx.appcompat:appcompat:1.7.1'] });
    assert.deepEqual(material, { values: {}, theme: '' }, 'a library theme stays as it is');
});

test('a wrong library name gives a clear message', async () => {
    await assert.rejects(resolve(labHome(), ['androidx.cardview'], () => {}), /is not a library name/);
    if (online) await assert.rejects(resolve(labHome(), ['androidx.cardview:cardview:77.0'], () => {}), /Library not found: androidx\.cardview:cardview:77\.0/);
});

test('template material: real libraries in the APK, on the virtual phone and in the editor', { skip: !online && 'needs the Android SDK and the internet' }, async () => {
    const { id } = await call('create', { template: 'material', appName: 'Öğrenci', packageName: 'com.ornek.material', minSdk: 24 });
    const run = await call('run', { id });
    assert.equal(run.ok, true, JSON.stringify(run.diagnostics));
    assert.equal(run.screen.crashed, null);
    await call('stop', { id });
    const built = await call('build', { id });
    assert.equal(built.ok, true, built.stage + ': ' + built.error);
    const { files, project } = await call('load', { id });
    const main = files.find(f => f.path.endsWith('MainActivity.java'));
    assert.deepEqual((await call('lang', { id, op: 'check', path: main.path })).result.diagnostics, []);

    const apk = path.join(asciiPath(root), path.relative(root, project.dir), 'build', 'app-debug.apk');
    const entries = readZip(apk);
    assert.ok(entries.some(e => e.name === 'classes2.dex'), 'the libraries have their own .dex');
    assert.equal(entries.find(e => e.name === 'resources.arsc').method, 0, 'Android 11 refuses a compressed resource table');
    execFileSync(tc.sdk.zipalign, ['-c', '4', apk]);
    assert.match(execFileSync(tc.jdk.java, ['--enable-native-access=ALL-UNNAMED', '-jar', tc.sdk.apksignerJar, 'verify', '--verbose', apk], { encoding: 'utf8' }), /v2 scheme \(APK Signature Scheme v2\): true/);
    const dump = (what) => execFileSync(tc.sdk.aapt2, ['dump', ...what, apk], { encoding: 'utf8', maxBuffer: 1 << 26 });
    assert.match(dump(['xmltree', '--file', 'AndroidManifest.xml']), /androidx\.startup\.InitializationProvider/);

    // The compiled library reads its resources by number, so the number has to be the same in the app.
    const set = fs.readdirSync(path.join(labHome(), 'libs', 'sets')).filter(n => !n.endsWith('.json')).map(n => path.join(labHome(), 'libs', 'sets', n)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    const table = dump(['resources']);
    const known = set.some((dir) => { const m = /string\/androidx_startup = (0x[0-9a-f]+)/.exec(fs.readFileSync(path.join(dir, 'ids.txt'), 'utf8')); return m && table.includes(`${m[1]} string/androidx_startup`); });
    assert.ok(known);
});

test('a library only a real device has: good code, only for a device', { skip: !online && 'needs the Android SDK and the internet' }, async () => {
    const { id } = await call('create', { template: 'empty', appName: 'Gson', packageName: 'com.ornek.gson', minSdk: 24 });
    const { files } = await call('load', { id });
    const main = files.find(f => f.path.endsWith('MainActivity.java'));
    const text = main.text.replace('import android.app.Activity;', 'import android.app.Activity;\nimport androidx.preference.PreferenceManager;').replace('setContentView(R.layout.activity_main);', 'setContentView(R.layout.activity_main);\n        setTitle("" + PreferenceManager.KEY_HAS_SET_DEFAULT_VALUES);');
    await call('write', { id, path: main.path, text, base: main.hash });
    const run = await call('run', { id });
    assert.deepEqual([run.ok, run.onlyOnDevice, run.left.map(x => x.split(':')[0])], [false, true, ['androidx.preference']], 'waits for the library when it is not here yet');
    assert.deepEqual((await call('lang', { id, op: 'check', path: main.path })).result.diagnostics, []);
    assert.equal((await call('build', { id })).ok, true);
});
