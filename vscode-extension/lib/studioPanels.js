/*
 * The studio pages of the site inside VS Code editor tabs: the whole studio, the designer of one
 * layout file, the virtual phone and its databases. The pages come from a local server (studio/host.js); this file
 * passes messages between them and the VS Code documents. See public/studio/bridge.js for the messages.
 */
const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { textDiff } = require('./studioEngine');
const { docText, toOffset, ranger, keyOf } = require('./studioLanguage');
const { L } = require('./language');

const title = (mode) => ({ full: 'Android Lab', phone: L('Sanal Telefon', 'Virtual Phone'), data: L('Veritabanı', 'Database'), libs: L('Kütüphaneler', 'Libraries') })[mode];
const isPhysicalFile = (d) => d.uri.scheme === 'file' && !d.isClosed;

/** options: { api, output, icon, getHost() -> Promise<host>, rootOf(file), run(root), debug(root), create(root, kind) }. onLogs(root, lines) may be set later. */
class StudioPanels {
    constructor(options) {
        Object.assign(this, options);
        this.panels = new Map(); // key -> { mode, root, rel, panel, id, ready, queue }
    }

    register(context) {
        const on = (d) => context.subscriptions.push(d);
        on(vscode.workspace.onDidChangeTextDocument((e) => { if (e.contentChanges.length && isPhysicalFile(e.document)) this.pushText(e.document); }));
        on(vscode.window.onDidChangeTextEditorSelection((e) => {
            if (e.kind !== vscode.TextEditorSelectionChangeKind.Mouse && e.kind !== vscode.TextEditorSelectionChangeKind.Keyboard) return;
            for (const p of this.panels.values()) if (p.mode === 'design' && p.ready && keyOf(this.file(p)) === keyOf(e.textEditor.document.uri.fsPath)) this.send(p, 'select', { offset: toOffset(e.textEditor.document, e.selections[0].active) });
        }));
        for (const mode of ['full', 'design', 'phone', 'data', 'libs']) {
            on(vscode.window.registerWebviewPanelSerializer('androidLab.' + mode, {
                deserializeWebviewPanel: async (panel, state) => {
                    if (!state || (mode !== 'full' && !fs.existsSync(path.join(state.root || '', state.rel || '')))) { panel.dispose(); return; }
                    await this.attach(panel, mode, state.root || '', state.rel || '');
                }
            }));
        }
        on({ dispose: () => { for (const p of [...this.panels.values()]) p.panel.dispose(); } });
    }

    file(p) { return path.join(p.root, ...p.rel.split('/')); }
    key(mode, root, rel) { return mode === 'full' ? mode : mode + '|' + keyOf(path.join(root, rel)); }
    get(mode, root = '', rel = '') { return this.panels.get(this.key(mode, root, rel)); }

    /** mode: "full" (root optional), "design" (rel: layout file), "phone", "data" or "libs". */
    async show(mode, root = '', rel = '', { column = vscode.ViewColumn.Beside, focus = false } = {}) {
        let p = this.get(mode, root, rel);
        if (p) { p.panel.reveal(undefined, !focus); return p; }
        const name = mode === 'design' ? `${path.basename(rel)} (${L('Tasarım', 'Design')})` : title(mode);
        const panel = vscode.window.createWebviewPanel('androidLab.' + mode, name, { viewColumn: column, preserveFocus: !focus }, { enableScripts: true, retainContextWhenHidden: true });
        return this.attach(panel, mode, root, rel);
    }

    async attach(panel, mode, root, rel) {
        const key = this.key(mode, root, rel);
        const p = { mode, root, rel, panel, ready: false, waiting: [], runs: new Map(), own: 0 };
        this.panels.set(key, p);
        panel.onDidDispose(() => { this.panels.delete(key); for (const done of p.runs.values()) done(false); });
        panel.webview.options = { enableScripts: true };
        panel.iconPath = this.icon;
        const host = await this.getHost();
        if (root) p.id = (await this.api.actions.open({ dir: root })).id;
        panel.webview.onDidReceiveMessage((m) => this.receive(p, m).catch((e) => { console.error('[Android Lab]', e); vscode.window.showErrorMessage(e.message); }));
        panel.webview.html = page(host, host.url({ embed: mode, ...(rel ? { path: rel } : {}) }, p.id), { root, rel });
        return p;
    }
    send(p, type, data = {}) { p.panel.webview.postMessage({ type, ...data }); }
    /** Runs a job once the page has loaded its project. */
    whenReady(p, job) { if (p.ready) job(); else p.waiting.push(job); }

    /** Runs the app on the phone; resolves with whether it started. data: { activity, debug } */
    async runPhone(root, data) {
        const p = await this.show('phone', root);
        return new Promise((resolve) => {
            const id = crypto.randomUUID();
            p.runs.set(id, resolve);
            this.whenReady(p, () => this.send(p, 'run', { ...data, id }));
        });
    }

    /* ---------- documents ---------- */
    documents(root) { return vscode.workspace.textDocuments.filter(d => isPhysicalFile(d) && this.rootOf(d.uri.fsPath) === root); }
    pushText(doc) {
        for (const p of this.panels.values()) {
            if (p.mode !== 'design' || !p.ready || p.own || this.rootOf(doc.uri.fsPath) !== p.root) continue;
            this.send(p, 'text', { path: path.relative(p.root, doc.uri.fsPath).split(path.sep).join('/'), text: docText(doc) });
        }
    }
    /** A change made in the designer. Edits run one after the other, so quick drags keep their order. */
    edit(p, rel, text) {
        p.own++;
        p.chain = (p.chain || Promise.resolve()).then(async () => {
            const uri = vscode.Uri.file(path.join(p.root, ...rel.split('/')));
            const open = vscode.workspace.textDocuments.some(d => isPhysicalFile(d) && keyOf(d.uri.fsPath) === keyOf(uri.fsPath));
            const doc = await vscode.workspace.openTextDocument(uri);
            const old = docText(doc);
            if (old === text) return;
            const d = textDiff(old, text);
            const change = new vscode.WorkspaceEdit();
            change.replace(uri, ranger(old)(d.start, d.end), d.text);
            await vscode.workspace.applyEdit(change);
            if (!open) await doc.save();
            p.last = { doc, text };
        }).finally(() => {
            p.own--;
            // Something typed in the editor at the same moment wins.
            if (!p.own && p.last && docText(p.last.doc) !== p.last.text) this.pushText(p.last.doc);
        });
        return p.chain;
    }
    async saveAll(root) {
        let ok = true;
        for (const d of this.documents(root)) if (d.isDirty) ok = (await d.save()) && ok;
        return ok;
    }

    /* ---------- messages from the pages ---------- */
    async receive(p, m) {
        switch (m.type) {
        case 'ready':
            p.ready = true;
            if (p.mode === 'design') for (const d of this.documents(p.root)) if (d.isDirty) this.pushText(d);
            for (const job of p.waiting.splice(0)) job();
            break;
        case 'edit': await this.edit(p, m.path, m.text); break;
        case 'save':
            await p.chain;
            this.send(p, 'reply', { id: m.id, result: await this.saveAll(p.root) });
            break;
        case 'open': await this.openFile(p.root, m); break;
        case 'selected': {
            await p.chain;
            const editor = vscode.window.visibleTextEditors.find(e => keyOf(e.document.uri.fsPath) === keyOf(this.file(p)));
            if (!editor) break;
            const range = ranger(docText(editor.document))(m.start, m.start);
            editor.selection = new vscode.Selection(range.start, range.start);
            editor.revealRange(range, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
            break;
        }
        case 'run': await this.run(p.root); break;
        case 'build': await vscode.commands.executeCommand('androidLab.buildApk'); break;
        case 'debug': await this.debug(p.root); break;
        case 'libraries': if (this.onLibraries) await this.onLibraries(p.root); break;
        case 'create': await this.create(p.root, m.kind); break;
        case 'ran': if (p.runs.has(m.id)) { p.runs.get(m.id)(m.ok); p.runs.delete(m.id); } break;
        case 'problems': await vscode.commands.executeCommand('workbench.actions.view.problems'); break;
        case 'logs': for (const l of m.lines) this.output.appendLine(`${l.level}/${l.tag}: ${l.message}`); if (this.onLogs) this.onLogs(p.root, m.lines); break;
        case 'external': if (/^https?:/.test(m.url)) await vscode.env.openExternal(vscode.Uri.parse(m.url)); break;
        case 'folder': await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.file(m.dir), { forceNewWindow: Boolean(vscode.workspace.workspaceFolders) }); break;
        case 'download': {
            const { file, name } = this.api.artifact(m.kind, m.project, m.name);
            await this.saveAs(name, (to) => fs.promises.copyFile(file, to));
            break;
        }
        case 'saveAs': {
            const image = /^data:[^,]*;base64,/.exec(m.content);
            await this.saveAs(path.basename(m.name), (to) => fs.promises.writeFile(to, image ? Buffer.from(m.content.slice(image[0].length), 'base64') : m.content));
            break;
        }
        }
    }
    async saveAs(name, write) {
        const to = await vscode.window.showSaveDialog({ defaultUri: vscode.Uri.file(path.join(os.homedir(), 'Downloads', name)) });
        if (!to) return;
        await write(to.fsPath);
        const show = L('Klasörde Göster', 'Show in Folder');
        vscode.window.showInformationMessage(`${L('Kaydedildi', 'Saved')}: ${path.basename(to.fsPath)}`, show).then((a) => { if (a === show) vscode.commands.executeCommand('revealFileInOS', to); });
    }
    async openFile(root, { path: rel, line, col, start, end }) {
        const doc = await vscode.workspace.openTextDocument(path.join(root, ...rel.split('/')));
        const at = start != null ? ranger(docText(doc))(start, end == null ? start : end) : line ? new vscode.Range(line - 1, (col || 1) - 1, line - 1, (col || 1) - 1) : undefined;
        await vscode.window.showTextDocument(doc, { selection: at, viewColumn: vscode.ViewColumn.One });
    }
}

/** The page of the tab: a frame with the studio and a relay for its messages. */
function page(host, url, state) {
    const nonce = crypto.randomBytes(12).toString('hex');
    const json = (v) => JSON.stringify(v).replace(/</g, '\\u003c');
    return `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src ${host.origin}; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'">
<style>html, body { margin: 0; padding: 0; height: 100%; overflow: hidden } iframe { display: block; width: 100%; height: 100%; border: 0 }</style></head>
<body><iframe src="${url.replace(/&/g, '&amp;')}" allow="clipboard-read; clipboard-write"></iframe>
<script nonce="${nonce}">
const vs = acquireVsCodeApi();
const frame = document.querySelector('iframe');
vs.setState(${json(state)});
window.addEventListener('message', (e) => {
    if (e.source !== frame.contentWindow) { frame.contentWindow.postMessage(e.data, ${json(host.origin)}); return; }
    if (e.data.type !== 'key') { vs.postMessage(e.data); return; }
    // VS Code listens for keys on this window; the frame has another origin.
    const key = new KeyboardEvent('keydown', { ...e.data.event, bubbles: true });
    Object.defineProperty(key, 'keyCode', { get: () => e.data.event.keyCode });
    window.dispatchEvent(key);
});
window.addEventListener('focus', () => frame.focus());
</script></body></html>`;
}

module.exports = { StudioPanels };
