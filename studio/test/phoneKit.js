'use strict';
/* Runs whole projects on the virtual phone the way the site does: files on disk, real compiler, real JVM. */
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createStudioApi } = require('../api');
const { asciiPath } = require('../asciiPath');
const { findJdk } = require('../../vscode-extension/lib/sdkLocator');
const { compileSdkSync } = require('../../vscode-extension/lib/sdkCompiler');

const REPO = path.join(__dirname, '..', '..');
const PKG = 'com.ornek.kit';
const NS = 'xmlns:android="http://schemas.android.com/apk/res/android" xmlns:app="http://schemas.android.com/apk/res-auto"';
const IMPORTS = ['android.app.*', 'android.content.*', 'android.os.*', 'android.util.*', 'android.view.*', 'android.widget.*', 'androidx.annotation.*', 'androidx.appcompat.app.*', 'androidx.fragment.app.Fragment', 'androidx.fragment.app.FragmentManager', 'java.util.*']
    .map(i => `import ${i};`).join('\n');

const size = (w, h) => `android:layout_width="${w}" android:layout_height="${h}"`;
const FULL = size('match_parent', 'match_parent');
/** What the browser says about its phone; without it the app falls back to estimated sizes. */
const GLASS = { w: 411.43, h: 914.29 };
const WRAP = size('match_parent', 'wrap_content');

function search(node, test) {
    if (!node) return null;
    if (test(node)) return node;
    for (const c of [...(node.children || []), ...(node.itemViews || [])]) { const hit = search(c, test); if (hit) return hit; }
    return null;
}

class Kit {
    constructor() {
        this.root = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-kit-'));
        this.api = null;
        this.count = 0;
    }
    async open() {
        const sdkBuildDir = path.join(REPO, 'android-sdk', 'build');
        compileSdkSync(findJdk().javac, path.join(REPO, 'android-sdk', 'src'), sdkBuildDir);
        this.api = createStudioApi({ root: this.root, sdkBuildDir, loadExamples: () => [] });
    }
    close() {
        if (this.api) this.api.dispose();
        if (asciiPath(this.root) !== this.root) fs.rmdirSync(asciiPath(this.root));
        fs.rmSync(this.root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    }
    /**
     * java: { MainActivity: 'class text without package and imports' }, res: { 'layout/activity_main': xml },
     * manifest: more permissions, components: more entries inside <application>, application: its attributes.
     */
    async project({ java, res = {}, manifest = '', components = '', application = '', files = {} }) {
        const name = 'kit' + ++this.count;
        const { id } = await this.api.actions.create({ template: 'empty', appName: name, packageName: PKG, minSdk: 24 });
        const { project } = await this.api.actions.load({ id });
        const at = (p) => path.join(project.dir, ...p.split('/'));
        const put = (p, text) => { fs.mkdirSync(path.dirname(at(p)), { recursive: true }); fs.writeFileSync(at(p), text); };
        const src = project.srcPrefix + PKG.split('.').join('/') + '/';
        for (const [cls, text] of Object.entries(java)) put(`${src}${cls}.java`, `package ${PKG};\n${IMPORTS}\n${text}\n`);
        for (const [p, text] of Object.entries(res)) put(`${project.resPrefix}${p}.xml`, text.replace(/^<([\w.]+)/, `<$1 ${NS}`));
        for (const [p, data] of Object.entries(files)) put(p, data);
        const activities = Object.keys(java).filter(c => /^class \w+Activity|\n\s*public class \w+Activity|public class \w+Activity/.test(java[c]));
        put(project.manifest, `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="${PKG}">
    <uses-sdk android:minSdkVersion="24" android:targetSdkVersion="34" />
    ${manifest}
    <application android:label="${name}" android:theme="@style/AppTheme" ${application}>
        ${activities.map((a, i) => `<activity android:name=".${a}" android:exported="${i === 0}">${i ? '' : '<intent-filter><action android:name="android.intent.action.MAIN" /><category android:name="android.intent.category.LAUNCHER" /></intent-filter>'}</activity>`).join('\n        ')}
        ${components}
    </application>
</manifest>`);
        return { id, project, put };
    }
    /** glass: true = the test tells the sizes itself with place(), like the browser. */
    async start(spec) {
        const p = await this.project(spec);
        const app = new App(this.api, p.id);
        app.put = p.put;
        await app.run(spec.glass ? { display: GLASS } : {});
        return app;
    }
}

class App {
    constructor(api, id) {
        this.api = api;
        this.id = id;
        this.logs = [];
        this.warnings = [];
        this.toasts = [];
    }
    async run(more = {}) {
        this.screen = null;
        this.leave = this.api.subscribe(this.id, (m) => { if (m.type === 'screen') this.take(m.screen); });
        const r = await this.api.actions.run({ id: this.id, ...more });
        assert.equal(r.ok, true, (r.diagnostics || []).filter(d => d.severity === 'error').map(d => `${d.path}:${d.line} ${d.message}`).join('\n'));
        this.take(r.screen);
    }
    take(screen) {
        // What is delivered once counts even when the screen is an old one.
        if (!this.screen || screen.seq >= this.screen.seq) this.screen = screen;
        this.logs.push(...screen.logs);
        this.logs.sort((a, b) => a.time - b.time);
        this.warnings.push(...screen.warnings);
        this.toasts.push(...screen.toasts.map(t => t.text));
    }
    /** Sends an event; the app must survive it unless crash is allowed. */
    async send(event, { crash = false } = {}) {
        const { screen } = await this.api.actions.dispatch({ id: this.id, event });
        this.take(screen);
        if (!crash) this.ok();
        return this;
    }
    ok() { assert.equal(this.screen.crashed, null, this.screen.crashed && this.screen.crashed.stack); return this; }
    all() { return [this.screen.dialog && this.screen.dialog.view, this.screen.tree]; }
    seek(idName) { for (const t of this.all()) { const n = search(t, x => x.idName === idName); if (n) return n; } return null; }
    byText(text) { for (const t of this.all()) { const n = search(t, x => x.attrs['android:text'] === text); if (n) return n; } return null; }
    byTag(tag) { for (const t of this.all()) { const n = search(t, x => (x.base || x.tag) === tag || x.tag.endsWith(tag)); if (n) return n; } return null; }
    view(idName) { const n = this.seek(idName); assert.ok(n, `${idName} is not on screen: ${JSON.stringify(this.screen.crashed || this.screen.tree)}`); return n; }
    text(idName) { return this.view(idName).attrs['android:text']; }
    tap(idName) { return this.send({ type: 'click', key: this.view(idName).key }); }
    type(idName, value) { return this.send({ type: 'text', key: this.view(idName).key, value }); }
    /** Tells the app where its views are on the glass, like the browser does: { idName: [left, top, width, height] } in pixels. */
    place(boxes) { return this.send({ type: 'bounds', list: Object.fromEntries(Object.entries(boxes).map(([id, box]) => [this.view(id).key, box])), origin: [0, 210], display: GLASS }); }
    /** A finger on a view: action 0 down, 1 up, 2 move, 3 cancel; points [x, y, ms] on the screen. */
    touch(idName, action, ...points) {
        const n = this.view(idName);
        return this.send({ type: 'touch', action, key: n.key, points, origins: { [n.key]: this.corner || [0, 0] } });
    }
    back() { return this.send({ type: 'back' }); }
    /** The entries written with Log.d("K", ...) since the last call. */
    marks() { const out = this.logs.filter(l => l.tag === 'K').map(l => l.message); this.logs.length = 0; return out; }
    async until(check, what = 'condition', ms = 6000) {
        const end = Date.now() + ms;
        while (Date.now() < end) { const v = check(this); if (v) return v; await new Promise(r => setTimeout(r, 25)); }
        assert.fail(`timed out: ${what} ${JSON.stringify(this.screen.crashed || '')} ${JSON.stringify(this.logs.slice(-6))}`);
    }
    async stop() { if (this.leave) this.leave(); await this.api.actions.stop({ id: this.id }); }
}

module.exports = { Kit, App, FULL, WRAP, size, PKG, search };
