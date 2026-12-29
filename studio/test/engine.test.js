'use strict';
/* node --test studio/test/engine.test.js : the site's editor intelligence as the VS Code extension uses it (needs a JDK and the Android SDK) */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createStudioApi } = require('../api');
const { AndroidRunner } = require('../../vscode-extension/lib/androidRunner');
const { StudioEngine, completionText, textDiff, xmlClosing } = require('../../vscode-extension/lib/studioEngine');

const REPO = path.join(__dirname, '..', '..');
const MAIN = 'src/com/ornek/deneme/MainActivity.java';
const LAYOUT = 'res/layout/activity_main.xml';
let tmp;
let api;
let e;
let answer = '';
const messages = [];

before(async () => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'engine-'));
    const runner = new AndroidRunner(path.join(REPO, 'android-sdk', 'src'));
    api = createStudioApi({ root: REPO, sdkBuildDir: runner.sdkBuildDir, prepareSdk: () => runner.prepareSdk(), loadExamples: () => [], projectsDir: path.join(tmp, 'projects'), cacheRoot: path.join(tmp, 'cache') });
    const { dir } = await api.actions.create({ appName: 'Deneme', packageName: 'com.ornek.deneme', template: 'login' });
    const host = { prompt: async () => answer, toast: (t) => messages.push(t), menu() {}, saveAll: async () => true, selection: () => [0, 0], open() {}, moveFile: async () => {}, showUses() {} };
    e = await new StudioEngine({ publicDir: path.join(REPO, 'public'), api, lang: 'en', host }).open(dir);
});
after(() => {
    e.dispose();
    api.dispose();
    fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
});

/** Puts code at the end of the main class for one check. */
async function withCode(code, run) {
    const text = e.ws.text(MAIN);
    const at = text.lastIndexOf('}');
    e.ws.setText(MAIN, text.slice(0, at) + code + text.slice(at), 'host');
    try { await run(at + code.length); } finally { e.ws.setText(MAIN, text, 'host'); }
}

test('a new project has no problems', async () => {
    e.ws.checkXml();
    await e.ws.checkJava();
    assert.deepEqual([...e.ws.diags], []);
});
test('completion knows classes and methods that only the real android.jar has', async () => {
    await withCode('    void a() { new android.hardware.biometrics.BiometricPrompt.Builder(this).setNegat', async (at) => {
        const { items } = await e.provider(MAIN).complete(at, {});
        assert.match(items[0].label, /^setNegativeButton/);
    });
    await withCode('    void a() { PowerMan', async (at) => {
        const { items } = await e.provider(MAIN).complete(at, {});
        const item = items.find(i => i.label === 'PowerManager');
        assert.equal(item.import, 'android.os.PowerManager');
        assert.match(e.intel.importEdits(MAIN, item.import)[0].text, /import android\.os\.PowerManager;/);
    });
});
test('errors come with quick fixes', async () => {
    await withCode('    java.util.List<String> a = new ArrayList<>();\n', async () => {
        let list;
        for (let i = 0; i < 100 && !(list = e.ws.diags.get(MAIN)); i++) await new Promise(r => setTimeout(r, 100));
        const [d] = list;
        assert.equal(d.severity, 'error');
        const fix = e.intel.fixes({ ...d, path: MAIN }).find(f => /ArrayList/.test(f.title));
        await fix.run();
        assert.match(e.ws.text(MAIN), /import java\.util\.ArrayList;/);
    });
});
test('definitions and references cross between Java and XML', async () => {
    const xml = e.ws.text(LAYOUT);
    const [method] = await e.definition(LAYOUT, xml.indexOf('android:onClick="') + 18);
    assert.equal(method.path, MAIN);
    const at = e.ws.text(MAIN).indexOf('R.id.') + 6;
    assert.equal((await e.definition(MAIN, at))[0].path, LAYOUT);
    assert.deepEqual([...new Set((await e.references(MAIN, at)).map(r => r.path))].sort(), [LAYOUT, MAIN].sort());
});
test('renaming a click method changes the layout too', async () => {
    answer = 'oturumAc';
    await e.intel.rename(MAIN, e.ws.text(MAIN).search(/void giris/) + 6);
    assert.match(e.ws.text(MAIN), /void oturumAc\(/);
    assert.match(e.ws.text(LAYOUT), /android:onClick="oturumAc"/);
});
test('xml completion, outline and format', async () => {
    const xml = e.ws.text(LAYOUT);
    const values = await e.provider(LAYOUT).complete(xml.indexOf('android:layout_width="') + 22, {});
    assert.ok(values.items.some(i => i.label === 'match_parent'));
    assert.equal((await e.outline(LAYOUT))[0].children.length, 5);
    assert.equal(await e.format(LAYOUT), xml);
});
test('text helpers', () => {
    assert.deepEqual(completionText({ insert: 'setText($0)' }, ''), { snippet: 'setText($0)', afterParen: true });
    assert.equal(completionText({ insert: 'setText($0)' }, '("x")').snippet, 'setText');
    assert.equal(completionText({ insert: 'a${b}$0' }, '').snippet, 'a\\${b\\}');
    assert.deepEqual(textDiff('abcd', 'abXcd'), { start: 2, end: 2, text: 'X' });
    assert.deepEqual(textDiff('aaa', 'aa'), { start: 2, end: 3, text: '' });
    assert.deepEqual(xmlClosing('<A><B>', 6), { text: '</B>', caret: 'before' });
    assert.deepEqual(xmlClosing('<A><B/></', 9), { text: 'A>', caret: 'after' });
    assert.equal(xmlClosing('<A/>', 4), null);
});
test('new blocks are indented by their depth', () => {
    const X = e.xml;
    const text = '<A>\n\n    <B />\n\n</A>\n';
    assert.equal(X.insertChild(text, X.parse(text).root, 1, '<C\n    x="1"\n    y="2" />'), '<A>\n\n    <B />\n\n    <C\n        x="1"\n        y="2" />\n\n</A>\n');
    assert.equal(X.insertChild(text, X.parse(text).root, 1, '<C\n    x="1">\n</C>'), '<A>\n\n    <B />\n\n    <C\n        x="1">\n    </C>\n\n</A>\n');
});
