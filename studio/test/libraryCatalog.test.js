'use strict';
// The "Libraries" window: Gradle files, android-project.json, versions and the search.
const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const lib = path.join(__dirname, '..', '..', 'vscode-extension', 'lib');
const { readGradle, editGradle } = require(path.join(lib, 'gradleFile'));
const catalog = require(path.join(lib, 'libraryCatalog'));
const pm = require(path.join(lib, 'projectManager'));
const { wanted } = require(path.join(lib, 'androidLibs'));
const { createStudioApi } = require('../api');

const online = !process.env.LAB_OFFLINE;
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lab lib '));
const api = createStudioApi({ root, sdkBuildDir: path.join(__dirname, '..', '..', 'android-sdk', 'build'), loadExamples: () => [] });
after(() => { api.dispose(); fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); });
let n = 0;
/** A folder with the given files. */
function folder(files) {
    const dir = path.join(root, 'p' + ++n);
    for (const [name, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true }); fs.writeFileSync(path.join(dir, name), text); }
    return dir;
}
const MANIFEST = '<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.ornek.kit"><application><activity android:name=".MainActivity"/></application></manifest>';
const gradleProject = (files) => pm.detectAndroidProject(folder({ 'app/src/main/AndroidManifest.xml': MANIFEST, 'app/src/main/res/values/strings.xml': '<resources/>', ...files }));

test('Gradle: every way to write a library is read', () => {
    const p = gradleProject({
        'gradle/libs.versions.toml': '[versions]\nappcompat = "1.7.1" # newest\nroom = { strictly = "2.6.1" }\n[libraries]\nandroidx-appcompat = { group = "androidx.appcompat", name = "appcompat", version.ref = "appcompat" }\nroom_runtime = { module = "androidx.room:room-runtime", version.ref = "room" }\ngson = "com.google.code.gson:gson:2.11.0"\n[plugins]\nandroid = { id = "com.android.application", version = "8.7.0" }\n',
        'build.gradle': 'buildscript {\n  ext.glide = "4.16.0"\n  repositories { maven { url "https://jitpack.io" } }\n  dependencies { classpath "com.android.tools.build:gradle:8.7.0" }\n}\n',
        'app/build.gradle': `buildscript { dependencies { classpath 'a.b:c:1' } }
android { defaultConfig { applicationId "com.ornek.kit" } }
dependencies {
    def okhttp = '4.12.0'
    implementation libs.androidx.appcompat
    implementation(libs.room.runtime)
    implementation libs.gson
    implementation "com.github.bumptech.glide:glide:$glide" // pictures
    api("com.squareup.okhttp3:okhttp:\${okhttp}") {
        exclude group: 'x', module: 'y'
    }
    implementation group: 'org.jsoup', name: 'jsoup', version: '1.22.2'
    // implementation 'not.this:one:1.0'
    /* implementation 'or.this:one:1.0' */
    testImplementation 'junit:junit:4.13.2'
    implementation project(':lib')
    annotationProcessor "androidx.room:room-compiler:2.6.1"
}
`
    });
    assert.deepEqual(p.dependencies, ['androidx.appcompat:appcompat:1.7.1', 'androidx.room:room-runtime:2.6.1', 'com.google.code.gson:gson:2.11.0', 'com.github.bumptech.glide:glide:4.16.0', 'com.squareup.okhttp3:okhttp:4.12.0', 'org.jsoup:jsoup:1.22.2']);
    assert.deepEqual(p.annotationProcessors, ['androidx.room:room-compiler:2.6.1']);

    const g = readGradle(p.rootDir);
    const out = editGradle(g, { add: [{ conf: 'implementation', coord: 'com.google.code.gson:gson:2.13.1' }, { conf: 'implementation', coord: 'com.jakewharton.timber:timber:5.0.1' }], remove: ['com.squareup.okhttp3:okhttp', 'org.jsoup:jsoup'] });
    assert.equal(out, g.text
        .replace("implementation libs.gson", "implementation 'com.google.code.gson:gson:2.13.1'")
        .replace(/ {4}api\([\s\S]*?\n {4}\}\n/, '')
        .replace(/ {4}implementation group[^\n]*\n/, '')
        .replace("room-compiler:2.6.1\"\n", "room-compiler:2.6.1\"\n    implementation 'com.jakewharton.timber:timber:5.0.1'\n"));
});

test('Gradle: Kotlin files, Windows line ends, no block, a block in one line', () => {
    const edit = (name, text, change) => editGradle(readGradle(folder({ ['app/' + name]: text })), change);
    const add = [{ conf: 'implementation', coord: 'a.b:c:1.0' }];
    assert.equal(edit('build.gradle.kts', 'dependencies {\r\n    implementation("x.y:z:1")\r\n}\r\n', { add }), 'dependencies {\r\n    implementation("x.y:z:1")\r\n    implementation("a.b:c:1.0")\r\n}\r\n');
    assert.equal(edit('build.gradle', 'android { }\n', { add }), "android { }\n\ndependencies {\n    implementation 'a.b:c:1.0'\n}\n");
    assert.equal(edit('build.gradle', "dependencies { implementation 'x.y:z:1' }\n", { add }), "dependencies { implementation 'x.y:z:1' \n    implementation 'a.b:c:1.0'\n}\n");
    assert.equal(edit('build.gradle', "dependencies {\n    implementation 'a.b:c:0.9'\n}", { add }), "dependencies {\n    implementation 'a.b:c:1.0'\n}");
    assert.equal(edit('build.gradle', "dependencies {\n    implementation 'a.b:c:0.9'\n}", { remove: ['a.b:c'] }), 'dependencies {\n}');
});

test('android-project.json: add, replace and remove; the generator goes with its library', async () => {
    const { dir, id } = await api.actions.create({ appName: 'Kit', packageName: 'com.ornek.kit', template: 'empty' });
    const file = path.join(dir, 'android-project.json');
    const first = fs.readFileSync(file, 'utf8');
    const meta = () => JSON.parse(fs.readFileSync(file, 'utf8'));
    const room = catalog.CATALOG.find(c => c.name === 'Room');
    let r = await api.actions.libraryChange({ id, add: [...room.libs, 'com.google.code.gson:gson'], processors: room.processors });
    assert.deepEqual(meta().dependencies, ['androidx.room:room-runtime:2.6.1', 'com.google.code.gson:gson:2.11.0']);
    assert.deepEqual(meta().annotationProcessors, ['androidx.room:room-compiler:2.6.1']);
    assert.deepEqual(r.own.map(o => [o.coord, Boolean(o.processor), o.device]), [['androidx.room:room-runtime:2.6.1', false, false], ['com.google.code.gson:gson:2.11.0', false, false], ['androidx.room:room-compiler:2.6.1', true, false]]);
    r = await api.actions.libraryChange({ id, remove: ['androidx.room:room-runtime', 'com.google.code.gson:gson'] });
    assert.deepEqual(r.own, []);
    assert.equal(fs.readFileSync(file, 'utf8'), first, 'the rest of the file is as before');
    await assert.rejects(api.actions.libraryChange({ id, add: ['no-name'] }), (e) => e.message === 'library' && /not a library name/.test(e.extra.detail));

    fs.appendFileSync(path.join(dir, 'src', 'com', 'ornek', 'kit', 'MainActivity.java'), '\n// \nclass X { com.google.gson.Gson g; }\n');
    assert.ok((await api.actions.libraries({ id })).found.some(f => f.coord.startsWith('com.google.code.gson:gson:')), 'a library that is only used in the code');
});

test('the code generator gets the version of its library', () => {
    const files = [{ path: 'A.java', text: 'import androidx.room.Room;' }];
    assert.deepEqual(wanted({ files, dependencies: ['androidx.room:room-runtime:2.5.2'] }).processors, ['androidx.room:room-compiler:2.5.2']);
    assert.deepEqual(wanted({ files }).processors, ['androidx.room:room-compiler:2.6.1']);
});

test('the list is complete: both languages, versions, known groups', () => {
    for (const c of catalog.CATALOG) {
        assert.ok(c.tr && c.en && catalog.GROUPS[c.group], c.name);
        for (const l of [...c.libs, ...c.processors]) assert.match(String(l), /^[\w.-]+:[\w.-]+:[\w.-]+$/, c.name);
    }
    const names = catalog.CATALOG.flatMap(c => c.libs);
    assert.equal(new Set(names).size, names.length);
    assert.equal(catalog.CATALOG.find(c => c.name === 'WorkManager').device, true);
    assert.equal(catalog.CATALOG.find(c => c.name === 'Gson').device, false);
});

test('search and versions in the real repositories', { skip: !online && 'needs the internet' }, async () => {
    const names = async (text) => (await api.actions.librarySearch({ text })).items.map(i => i.name);
    const [work, joda, pasted, jitpack, none, v] = await Promise.all([names('work runtime'), names('joda time'), api.actions.librarySearch({ text: "implementation 'org.jsoup:jsoup:1.17.2'" }), api.actions.librarySearch({ text: 'com.github.GrenderG:Toasty' }), names('com.example.nothing:here'), api.actions.libraryVersions({ name: 'androidx.work:work-runtime' })]);
    assert.ok(work.slice(0, 3).includes('androidx.work:work-runtime'), work.slice(0, 5).join());
    assert.ok(joda.slice(0, 3).includes('joda-time:joda-time'), joda.slice(0, 5).join());
    assert.deepEqual(pasted.items, [{ name: 'org.jsoup:jsoup', version: '1.17.2', device: false }]);
    assert.match(jitpack.items[0].version, /^\d/);
    assert.deepEqual(none, []);
    assert.match(v.latest, /^\d+\.\d+\.\d+$/);
    const { id } = await api.actions.create({ appName: 'Two', packageName: 'com.ornek.two', template: 'empty' });
    await assert.rejects(api.actions.libraryChange({ id, add: ['org.jsoup:jsoup:99.0'] }), (e) => /has no version 99.0/.test(e.extra.detail));
    await assert.rejects(api.actions.libraryChange({ id, add: ['com.example.nothing:here:1.0'] }), (e) => /was not found/.test(e.extra.detail));
    const r = await api.actions.libraryChange({ id, add: ['joda-time:joda-time'] });
    assert.match(r.own[0].coord, /^joda-time:joda-time:\d/);
});
