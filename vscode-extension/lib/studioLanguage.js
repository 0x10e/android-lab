/*
 * Connects VS Code documents to the studio engine: completion, checks, quick fixes, navigation,
 * rename, formatting and outline for the Java and XML files of Android projects, plus Java help
 * for single lesson files.
 *
 * All studio offsets count a line break as one character, so documents with CRLF are converted.
 */
const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const { detectAndroidProject } = require('./projectManager');
const { StudioEngine, createWorld, completionText, textDiff, xmlClosing } = require('./studioEngine');

const JAVA = [{ language: 'java', scheme: 'file' }, { language: 'java', scheme: 'untitled' }];
const FILES = [{ language: 'java', scheme: 'file' }, { language: 'xml', scheme: 'file' }];
const lf = (s) => s.replace(/\r\n/g, '\n');
const crlf = (doc) => doc.eol === vscode.EndOfLine.CRLF;
const docText = (doc) => (crlf(doc) ? lf(doc.getText()) : doc.getText());
const toOffset = (doc, pos) => doc.offsetAt(pos) - (crlf(doc) ? pos.line : 0);
const keyOf = (file) => (process.platform === 'win32' ? path.normalize(file).toLowerCase() : path.normalize(file));

function ranger(text) {
    const starts = [0];
    for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
    const pos = (o) => {
        const at = Math.max(0, Math.min(o, text.length));
        let a = 0;
        let b = starts.length - 1;
        while (a < b) { const m = (a + b + 1) >> 1; if (starts[m] <= at) a = m; else b = m - 1; }
        return new vscode.Position(a, at - starts[a]);
    };
    return (start, end) => new vscode.Range(pos(start), pos(end));
}

const K = vscode.CompletionItemKind;
const KINDS = { method: K.Method, field: K.Field, variable: K.Variable, class: K.Class, interface: K.Interface, enum: K.Enum, keyword: K.Keyword, snippet: K.Snippet, package: K.Module, constant: K.Constant, attr: K.Property, tag: K.Class, value: K.Value, resource: K.Reference };
const S = vscode.SymbolKind;
const SYMBOLS = { class: S.Class, interface: S.Interface, enum: S.Enum, method: S.Method, constructor: S.Constructor, field: S.Field, constant: S.Constant, container: S.Namespace, view: S.Object };

/** One open Android project: keeps the engine and the VS Code documents equal in both directions. */
class ProjectLink {
    constructor(root, owner) {
        this.root = root;
        this.owner = owner;
        this.marked = new Set();
        this.moves = [];
        this.capturing = false;
        this.applying = false;
        this.published = new Set();
        this.looks = new Map();
    }
    async start() {
        const { api, publicDir, lang } = this.owner;
        this.engine = new StudioEngine({ publicDir, api, lang: lang(), host: this.host() });
        const { ws } = this.engine;
        ws.on('text', ({ path: rel, source }) => {
            if (source === 'host' || source === 'disk') return;
            this.marked.add(rel);
            this.later();
        });
        ws.on('diags', () => this.publish());
        ws.on('tree', () => this.pushDocuments());
        await this.engine.open(this.root);
        this.pushDocuments();
        return this;
    }

    uri(rel) { return vscode.Uri.file(path.join(this.root, ...rel.split('/'))); }
    rel(uri) { return path.relative(this.root, uri.fsPath).split(path.sep).join('/'); }
    document(rel) { const k = keyOf(this.uri(rel).fsPath); return vscode.workspace.textDocuments.find(d => d.uri.scheme === 'file' && !d.isClosed && keyOf(d.uri.fsPath) === k); }
    /** Path of a document inside the project when the studio knows the file. */
    known(doc) { const rel = this.rel(doc.uri); return this.engine.ws.text(rel) != null ? rel : null; }

    /** Like known(), but looks at the disk for a file that git or another program made a moment ago. */
    async find(doc) {
        const k = keyOf(doc.uri.fsPath);
        if (this.known(doc) == null && !(this.looks.has(k) && Date.now() - this.looks.get(k).at < 3000)) this.looks.set(k, { at: Date.now(), done: this.engine.ws.sync() });
        if (this.known(doc) == null) await this.looks.get(k).done;
        this.push(doc);
        return this.known(doc);
    }

    pushDocuments() { for (const d of vscode.workspace.textDocuments) if (d.uri.scheme === 'file' && this.owner.rootOf(d.uri.fsPath) === this.root) this.push(d); }
    push(doc) {
        if (this.applying) return;
        const rel = this.known(doc);
        if (rel) this.engine.ws.setText(rel, docText(doc), 'host');
    }
    /** Drops changes that VS Code did not take, for example after a cancelled rename. */
    pull() {
        if (this.marked.size || this.applying) return;
        const { ws } = this.engine;
        for (const rel of ws.dirtyPaths()) { const d = this.document(rel); ws.setText(rel, d ? docText(d) : ws.get(rel).saved, 'host'); }
    }

    /* ---------- edits made by the engine ---------- */
    later() { if (!this.capturing && !this.timer) this.timer = setTimeout(() => { this.timer = null; this.flush(); }, 15); }
    collect() {
        const edit = new vscode.WorkspaceEdit();
        const paths = [...this.marked];
        this.marked.clear();
        for (const rel of paths) {
            const f = this.engine.ws.get(rel);
            if (!f) continue;
            const doc = this.document(rel);
            const old = doc ? docText(doc) : f.saved;
            if (old === f.text) continue;
            const d = textDiff(old, f.text);
            edit.replace(this.uri(rel), ranger(old)(d.start, d.end), d.text);
        }
        for (const [from, to] of this.moves.splice(0)) edit.renameFile(this.uri(from), this.uri(to));
        return { edit, paths };
    }
    /** Writes the changes of the engine into the documents. Files that were closed are saved right away. */
    async flush() {
        if (this.running) return this.running;
        this.running = (async () => {
            while (this.marked.size || this.moves.length) {
                const { ws } = this.engine;
                const { edit, paths } = this.collect();
                const closed = paths.filter(p => !this.document(p));
                this.applying = true;
                try { if (edit.size) await vscode.workspace.applyEdit(edit); } finally { this.applying = false; }
                for (const rel of closed) { const d = this.document(rel); if (d && d.isDirty) await d.save(); }
                // Text typed in the meantime wins.
                for (const rel of paths) { const d = this.document(rel); if (d && !this.marked.has(rel) && ws.get(rel)) ws.setText(rel, docText(d), 'host'); }
            }
        })();
        try { await this.running; } finally { this.running = null; }
    }
    /** Runs an engine action and returns its changes as an edit instead of applying them. */
    async capture(run) {
        await this.flush();
        this.pull();
        this.capturing = true;
        try { await run(); return this.collect().edit; } finally { this.capturing = false; }
    }

    /* ---------- what the engine asks from a window ---------- */
    host() {
        const L = (tr, en) => this.engine.L(tr, en);
        return {
            openUrl: (url) => vscode.env.openExternal(vscode.Uri.parse(url)),
            prompt: async ({ title, label, value, hint, validate }) => {
                if (this.answer !== undefined) {
                    const error = validate ? await validate(this.answer) : '';
                    if (error) throw new Error(error);
                    return this.answer;
                }
                const v = await vscode.window.showInputBox({ title, prompt: [label, hint].filter(Boolean).join(' · '), value, ignoreFocusOut: true, validateInput: async (s) => { const e = validate ? await validate(s.trim()) : ''; return e && e.trim() ? e : undefined; } });
                return v === undefined ? null : v.trim();
            },
            confirm: async ({ title, text, ok }) => (await vscode.window.showWarningMessage(title, { modal: true, detail: text }, ok)) === ok,
            menu: async (items) => { const p = await vscode.window.showQuickPick(items.filter(i => !i.disabled).map(i => ({ label: i.label, item: i }))); if (p) await p.item.run(); },
            toast: async (text, kind, action) => {
                if (this.answer !== undefined && kind === 'error') { this.failure = text; return; }
                const show = kind === 'error' ? vscode.window.showErrorMessage : vscode.window.showInformationMessage;
                if ((await show(text, ...(action ? [action.label] : []))) && action) action.run();
            },
            saveAll: () => this.saveAll(),
            selection: (rel) => { const e = vscode.window.visibleTextEditors.find(x => x.document === this.document(rel)); return e ? [toOffset(e.document, e.selection.start), toOffset(e.document, e.selection.end)] : [0, 0]; },
            open: (rel, o) => this.open(rel, o),
            createItem: (kind, name) => this.create(kind, name),
            newValue: async (type, name) => {
                const { ws, intel } = this.engine;
                const n = name || await intel.askName(type, { string: 'metin', color: 'renk', dimen: 'bosluk' }[type]);
                if (!n) return null;
                const value = await vscode.window.showInputBox({ title: `${type}/${n}`, prompt: L('Değer', 'Value'), value: { string: '', color: '#2BD987', dimen: '16dp' }[type], ignoreFocusOut: true, validateInput: (v) => (type === 'color' && !/^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|@color\/\w+)$/i.test(v) ? L('Renk #RRGGBB biçiminde olmalı', 'The color must look like #RRGGBB') : type === 'dimen' && !/^-?[\d.]+(dp|sp|px)$/.test(v) ? L('Ölçü 16dp gibi olmalı', 'The dimension must look like 16dp') : undefined) });
                if (value === undefined) return null;
                await ws.setValue(type, n, value);
                return n;
            },
            moveFile: async (from, to) => { if (from === to) return; this.engine.intel.updatePackage(from, to); this.moves.push([from, to]); this.later(); },
            removePath: async (rel, uses) => {
                const ok = L('Sil', 'Delete');
                if ((await vscode.window.showWarningMessage(L(`${rel} silinsin mi?`, `Delete ${rel}?`), { modal: true, detail: uses ? L(`${uses} yerde kullanılıyor.`, `Used in ${uses} places.`) : '' }, ok)) !== ok) return;
                await vscode.workspace.fs.delete(this.uri(rel), { useTrash: true });
            },
            showInDesign: (rel, nodePath) => this.owner.showInDesign(this, rel, nodePath),
            showUses: (_title, items) => {
                const editor = vscode.window.activeTextEditor;
                if (editor && items.length) vscode.commands.executeCommand('editor.action.showReferences', editor.document.uri, editor.selection.start, this.locations(items));
            }
        };
    }
    async open(rel, { line, col, start, end } = {}) {
        await this.flush();
        const doc = await vscode.workspace.openTextDocument(this.uri(rel));
        const at = start != null ? ranger(docText(doc))(start, end == null ? start : end) : line ? new vscode.Range(line - 1, (col || 1) - 1, line - 1, (col || 1) - 1) : undefined;
        const beside = vscode.window.activeTextEditor ? vscode.window.activeTextEditor.viewColumn : vscode.ViewColumn.One;
        await vscode.window.showTextDocument(doc, { selection: at, viewColumn: beside });
    }
    async create(kind, name, folder = '') {
        const { ws, errorText } = this.engine;
        const v = name || await vscode.window.showInputBox({ prompt: this.engine.L('Ad', 'Name'), value: this.engine.L({ activity: 'IkinciActivity', class: 'Ogrenci', layout: 'satir_ogrenci', sqlite: 'Veritabani' }, { activity: 'SecondActivity', class: 'Student', layout: 'row_student', sqlite: 'AppDatabase' })[kind] || '' });
        if (!v) return [];
        await this.saveAll();
        try {
            const r = await this.owner.api.actions.newItem({ id: ws.project.id, kind, name: v, folder, lang: this.engine.L('tr', 'en') });
            await ws.sync();
            for (const f of r.files) await this.open(f);
            this.owner.changed();
            return r.files;
        } catch (e) { vscode.window.showErrorMessage(errorText({ code: e.message, message: e.message, data: e.extra || {} })); return []; }
    }
    async saveAll() {
        await this.flush();
        let ok = true;
        for (const d of vscode.workspace.textDocuments) if (d.isDirty && d.uri.scheme === 'file' && this.owner.rootOf(d.uri.fsPath) === this.root) ok = (await d.save()) && ok;
        if (ok) await this.engine.ws.sync();
        return ok;
    }

    /* ---------- results for VS Code ---------- */
    locations(items) {
        const by = new Map();
        return items.map(i => {
            if (!by.has(i.path)) by.set(i.path, ranger(this.engine.ws.text(i.path) || ''));
            return new vscode.Location(this.uri(i.path), by.get(i.path)(i.start, i.end));
        });
    }
    publish() {
        if (!this.owner.enabled()) return;
        const { ws } = this.engine;
        const now = new Set(ws.diags.keys());
        for (const rel of this.published) if (!now.has(rel)) this.owner.diagnostics.delete(this.uri(rel));
        for (const [rel, list] of ws.diags) this.owner.diagnostics.set(this.uri(rel), toDiagnostics(list, ws.text(rel) || ''));
        this.published = now;
    }
    dispose() {
        clearTimeout(this.timer);
        if (this.engine) this.engine.dispose();
        for (const rel of this.published) this.owner.diagnostics.delete(this.uri(rel));
    }
}

function toDiagnostics(list, text) {
    const range = ranger(text);
    const Sev = vscode.DiagnosticSeverity;
    return list.map(d => {
        const x = new vscode.Diagnostic(range(d.start, Math.max(d.end, d.start + 1)), d.message + (d.hint ? `\n${d.hint.replace('Alt+Enter', 'Ctrl+.')}` : ''), d.severity === 'error' ? Sev.Error : d.severity === 'warning' ? Sev.Warning : Sev.Information);
        x.source = 'Android';
        if (d.code) x.code = d.code;
        if (/unused/.test(d.code || '')) x.tags = [vscode.DiagnosticTag.Unnecessary];
        return x;
    });
}

function toCompletion(items, from, to, text, offset, importsOf) {
    const range = ranger(text);
    const typed = text.slice(from, offset);
    const lead = /^[^\w@$\u00c0-\u024f]*/.exec(typed)[0];
    const list = items.map((it, i) => {
        const pkg = it.import ? it.import.replace(/\.[^.]+$/, '') : '';
        const c = new vscode.CompletionItem({ label: it.label, description: pkg || (it.detail && it.detail.length < 40 ? it.detail : undefined) }, it.swatch ? K.Color : KINDS[it.kind] || K.Text);
        const { snippet, afterParen } = completionText(it, text.slice(to));
        c.insertText = new vscode.SnippetString(snippet);
        c.keepWhitespace = Boolean(it.raw); // Java text comes already indented
        c.range = { inserting: range(from, offset), replacing: range(from, to) };
        c.filterText = lead && !it.label.startsWith(lead) ? lead + it.label : it.label;
        c.sortText = String(i).padStart(4, '0');
        c.detail = it.import || it.detail || undefined;
        if (it.swatch) c.documentation = it.swatch;
        if (it.import) c.additionalTextEdits = importsOf(it.imports || it.import).map(e => new vscode.TextEdit(range(e.start, e.end), e.text));
        if (it.again) c.command = { command: 'editor.action.triggerSuggest', title: '' };
        else if (afterParen) c.command = { command: 'editor.action.triggerParameterHints', title: '' };
        return c;
    });
    return new vscode.CompletionList(list, true);
}

function toHover(h, text) {
    if (!h) return null;
    const md = new vscode.MarkdownString();
    if (h.signature) {
        md.appendCodeblock(h.signature, 'java');
        if (h.owner && /^(android|java)/.test(h.owner)) {
            const page = h.owner.split('.').join('/').replace(/\/([A-Z]\w*)\/(?=[A-Z])/g, '/$1.');
            md.appendMarkdown(`[${h.owner}](https://developer.android.com/reference/${page})`);
        } else if (h.owner) md.appendText(h.owner);
    } else md.appendText(h.html.replace(/<\/div>/g, '\n').replace(/<[^>]+>/g, '').trim());
    return new vscode.Hover(md, ranger(text)(h.start, h.end));
}

function toSignature(s) {
    if (!s || !s.overloads || !s.overloads.length) return null;
    const help = new vscode.SignatureHelp();
    help.signatures = s.overloads.map(o => {
        const info = new vscode.SignatureInformation(o.label);
        // Parameters are given as positions, because the same type may occur twice.
        let at = o.label.lastIndexOf('(', o.label.indexOf(o.params[0] || '(')) + 1;
        info.parameters = o.params.map(p => { const i = o.label.indexOf(p, at); at = i + p.length; return new vscode.ParameterInformation([i, at]); });
        return info;
    });
    help.activeSignature = Math.max(0, s.active);
    help.activeParameter = Math.max(0, s.param);
    return help;
}

/**
 * options: { api, publicDir, diagnostics, lang(), loose(code, doc) -> { files, path, text, shift } | null, showInDesign(link, rel, nodePath), changed() }
 */
class StudioLanguage {
    constructor(options) {
        Object.assign(this, options);
        this.links = new Map();
        this.roots = new Map();
        this.looseTimers = new Map();
        this.world = createWorld({ publicDir: this.publicDir, lang: this.lang() });
        this.fixes = new Map();
        this.nextFix = 1;
    }
    enabled() { return vscode.workspace.getConfiguration('androidLab').get('languageFeatures', true); }

    /** Root folder of the Android project around a file, remembered per folder. */
    rootOf(file) {
        const dir = path.dirname(file);
        if (!this.roots.has(dir)) { const p = detectAndroidProject(dir); this.roots.set(dir, p ? path.resolve(p.rootDir) : null); }
        return this.roots.get(dir);
    }
    forget() { this.roots.clear(); }
    /** Files or libraries changed on the disk. */
    reload() { this.forget(); for (const l of this.links.values()) l.then(x => x.engine.ws.sync()).catch(() => {}); }

    link(root) {
        const key = keyOf(root);
        if (!this.links.has(key)) {
            const l = new ProjectLink(root, this);
            this.links.set(key, l.start().catch((e) => { this.links.delete(key); this.report(e); throw e; }));
        }
        return this.links.get(key);
    }
    report(e) { console.error('[Android Lab]', e); }

    /** { link, rel } for a document of an Android project, otherwise null. */
    async at(doc) {
        if (!this.enabled() || doc.uri.scheme !== 'file') return null;
        const root = this.rootOf(doc.uri.fsPath);
        if (!root) return null;
        const link = await this.link(root);
        await link.flush();
        const rel = await link.find(doc);
        return rel ? { link, engine: link.engine, rel, text: docText(doc) } : null;
    }
    /** Single Java files outside a project are checked with the wrapper code of the lesson runner. */
    single(doc) {
        if (!this.enabled() || doc.languageId !== 'java' || (doc.uri.scheme === 'file' && this.rootOf(doc.uri.fsPath))) return null;
        return this.loose(docText(doc), doc);
    }
    async javaOp(op, doc, offset) {
        const s = this.single(doc);
        if (!s) return null;
        const engine = await this.api.getLang();
        const r = await engine[op]({ files: s.files, cp: 'android', path: s.path, offset: (offset || 0) + s.shift, key: doc.uri.toString() });
        return { r, ...s };
    }

    checkSingle(doc, wait = 350) {
        const key = doc.uri.toString();
        clearTimeout(this.looseTimers.get(key));
        this.looseTimers.set(key, setTimeout(async () => {
            this.looseTimers.delete(key);
            if (doc.isClosed) return;
            const text = docText(doc);
            try {
                const x = await this.javaOp('check', doc);
                if (!x || x.r.superseded || doc.isClosed || docText(doc) !== text) return;
                const list = x.r.diagnostics.filter(d => d.path === x.path && d.start >= x.shift && d.start <= x.shift + text.length).map(d => this.world.StudioCore.explainJava({ ...d, start: d.start - x.shift, end: Math.min(d.end - x.shift, text.length) }));
                this.diagnostics.set(doc.uri, toDiagnostics(list, text));
            } catch (e) { this.report(e); }
        }, wait));
    }

    touch(doc) {
        if (!this.enabled() || !['java', 'xml'].includes(doc.languageId)) return;
        if (doc.uri.scheme === 'file' && this.rootOf(doc.uri.fsPath)) { this.link(this.rootOf(doc.uri.fsPath)).then(l => l.find(doc)).catch(() => {}); return; }
        if (doc.languageId === 'java' && ['file', 'untitled'].includes(doc.uri.scheme)) this.checkSingle(doc);
    }

    /** Settings that pick another JDK or SDK need a new language engine and new checks. */
    async restart() {
        await this.api.actions.rescanTools();
        for (const l of this.links.values()) (await l).engine.ws.checkJava();
        vscode.workspace.textDocuments.forEach(d => this.touch(d));
    }

    /** The setting androidLab.languageFeatures was changed. */
    toggled() {
        if (this.enabled()) vscode.workspace.textDocuments.forEach(d => this.touch(d));
        else this.diagnostics.clear();
        for (const l of this.links.values()) l.then(x => x.publish(), () => {});
    }
    /** Edits that add imports to a text that belongs to no project. */
    importEdits(text, names) { return this.world.StudioIntel.prototype.importEdits.call({ ws: { text: () => text } }, '', names); }

    register(context) {
        const guard = (fn) => async (...args) => { try { return await fn(...args); } catch (e) { this.report(e); return null; } };
        const on = (d) => context.subscriptions.push(d);
        const lang = vscode.languages;

        on(vscode.workspace.onDidOpenTextDocument(d => this.touch(d)));
        on(vscode.workspace.onDidChangeTextDocument((e) => { if (e.contentChanges.length) { this.touch(e.document); this.closeTag(e); } }));
        on(vscode.workspace.onDidCloseTextDocument((d) => {
            const root = d.uri.scheme === 'file' && this.enabled() && this.rootOf(d.uri.fsPath);
            if (root && this.links.has(keyOf(root))) this.link(root).then((l) => { const f = l.engine.ws.get(l.rel(d.uri)); if (f && f.text != null && !l.marked.has(f.path)) l.engine.ws.setText(f.path, f.saved, 'host'); }, () => {});
            else if (!root) this.diagnostics.delete(d.uri);
        }));
        for (const ev of [vscode.workspace.onDidCreateFiles, vscode.workspace.onDidDeleteFiles, vscode.workspace.onDidRenameFiles]) on(ev(() => this.reload()));
        vscode.workspace.textDocuments.forEach(d => this.touch(d));

        on(lang.registerCompletionItemProvider(JAVA, { provideCompletionItems: guard(async (doc, pos, _token, ctx) => {
            const offset = toOffset(doc, pos);
            const p = await this.at(doc);
            const text = docText(doc);
            const token = this.world.StudioSyntax.tokenize(text, 'java').find(t => offset > t.start && offset < t.end);
            if (token && ['cmt', 'str', 'num'].includes(token.cls) && ctx.triggerKind !== vscode.CompletionTriggerKind.Invoke) return null;
            if (p) {
                const r = await p.engine.provider(p.rel).complete(offset, {});
                return r && toCompletion(r.items, r.from, r.to == null ? offset : r.to, text, offset, (n) => p.engine.intel.importEdits(p.rel, n));
            }
            const x = await this.javaOp('complete', doc, offset);
            if (!x || !x.r) return null;
            return toCompletion(x.r.items.map(i => ({ ...i, raw: true })), x.r.from - x.shift, (x.r.to == null ? offset + x.shift : x.r.to) - x.shift, text, offset, (n) => (x.wrapped ? [] : this.importEdits(text, n)));
        }) }, '.', '@'));
        on(lang.registerCompletionItemProvider({ language: 'xml', scheme: 'file' }, { provideCompletionItems: guard(async (doc, pos) => {
            const p = await this.at(doc);
            if (!p) return null;
            const offset = toOffset(doc, pos);
            const r = await p.engine.provider(p.rel).complete(offset, {});
            return r && toCompletion(r.items, r.from, r.to == null ? offset : r.to, p.text, offset, () => []);
        }) }, '<', ':', '"', '@', '/', ' ', '|'));

        on(lang.registerHoverProvider([...JAVA, FILES[1]], { provideHover: guard(async (doc, pos) => {
            const p = await this.at(doc);
            const offset = toOffset(doc, pos);
            if (p) return toHover(await p.engine.provider(p.rel).hover(offset), p.text);
            const x = await this.javaOp('hover', doc, offset);
            return x && x.r && x.r.start >= x.shift ? toHover({ ...x.r, start: x.r.start - x.shift, end: x.r.end - x.shift }, docText(doc)) : null;
        }) }));
        on(lang.registerSignatureHelpProvider(JAVA, { provideSignatureHelp: guard(async (doc, pos) => {
            const p = await this.at(doc);
            const offset = toOffset(doc, pos);
            if (p) return toSignature(await p.engine.provider(p.rel).signature(offset));
            const x = await this.javaOp('signature', doc, offset);
            return x && toSignature(x.r);
        }) }, '(', ','));

        on(lang.registerDefinitionProvider(FILES, { provideDefinition: guard(async (doc, pos) => { const p = await this.at(doc); return p && p.link.locations(await p.engine.definition(p.rel, toOffset(doc, pos))); }) }));
        on(lang.registerReferenceProvider(FILES, { provideReferences: guard(async (doc, pos) => { const p = await this.at(doc); return p && p.link.locations(await p.engine.references(p.rel, toOffset(doc, pos))); }) }));
        on(lang.registerDocumentHighlightProvider(FILES, { provideDocumentHighlights: guard(async (doc, pos) => {
            const p = await this.at(doc);
            if (!p) return null;
            const range = ranger(p.text);
            return (await p.engine.references(p.rel, toOffset(doc, pos))).filter(i => i.path === p.rel).map(i => new vscode.DocumentHighlight(range(i.start, i.end)));
        }) }));
        on(lang.registerDocumentSymbolProvider(FILES, { provideDocumentSymbols: guard(async (doc) => {
            const p = await this.at(doc);
            if (!p) return null;
            const range = ranger(p.text);
            const conv = (n) => { const s = new vscode.DocumentSymbol(n.name || '?', n.detail || '', SYMBOLS[n.kind] || S.Field, range(n.start, n.end), range(n.nameStart, n.nameEnd)); s.children = (n.children || []).map(conv); return s; };
            return (await p.engine.outline(p.rel)).map(conv);
        }) }));
        on(lang.registerRenameProvider(FILES, {
            prepareRename: async (doc, pos) => {
                const p = await this.at(doc);
                const t = p && await p.engine.renameTarget(p.rel, toOffset(doc, pos));
                if (!t) throw new Error(this.world.StudioCore.L('Burada yeniden adlandırılacak bir ad yok', 'There is nothing to rename here'));
                return ranger(p.text)(t.start, t.end);
            },
            provideRenameEdits: async (doc, pos, name) => {
                const p = await this.at(doc);
                if (!p) return null;
                const offset = toOffset(doc, pos);
                p.link.failure = '';
                p.link.answer = name;
                try {
                    const edit = await p.link.capture(async () => {
                        // Resource names start a rename of their own that intel.rename() does not wait for.
                        const x = p.rel.endsWith('.xml') ? p.engine.intel.xmlTarget(p.rel, offset) : await p.engine.ws.lang('definition', { path: p.rel, offset }).then(d => d && d.resource);
                        if (x && x.type) await p.engine.intel.renameResource(x.type, x.name);
                        else if (x && x.method) { const [d] = await p.engine.definition(p.rel, offset); if (d) await p.engine.intel.rename(d.path, d.start); } else await p.engine.intel.rename(p.rel, offset);
                    });
                    if (p.link.failure) throw new Error(p.link.failure);
                    return edit;
                } finally { p.link.answer = undefined; }
            }
        }));
        on(lang.registerDocumentFormattingEditProvider(FILES, { provideDocumentFormattingEdits: guard(async (doc) => {
            const p = await this.at(doc);
            if (!p && doc.languageId !== 'java') return null;
            const text = docText(doc);
            const out = p ? await p.engine.format(p.rel) : (await (await this.api.getLang()).format({ text })).text;
            if (out == null || out === text) return [];
            const d = textDiff(text, out);
            return [new vscode.TextEdit(ranger(text)(d.start, d.end), d.text)];
        }) }));

        const { QuickFix, RefactorRewrite, SourceOrganizeImports } = vscode.CodeActionKind;
        on(lang.registerCodeActionsProvider(FILES, { provideCodeActions: guard(async (doc, range, ctx) => {
            const p = await this.at(doc);
            if (!p) return null;
            const a = toOffset(doc, range.start);
            const b = toOffset(doc, range.end);
            const out = [];
            const add = (title, kind, run, extra = {}) => { const id = this.nextFix++; this.fixes.set(id, { link: p.link, run }); const c = new vscode.CodeAction(title, kind); c.command = { command: 'androidLab.applyFix', title, arguments: [id] }; Object.assign(c, extra); out.push(c); };
            while (this.fixes.size > 300) this.fixes.delete(this.fixes.keys().next().value);
            const wants = (k) => !ctx.only || ctx.only.contains(k);
            const near = (p.engine.ws.diags.get(p.rel) || []).filter(d => d.start <= b && Math.max(d.end, d.start + 1) >= a);
            if (wants(QuickFix)) for (const d of near) for (const f of p.engine.intel.fixes({ ...d, path: p.rel })) add(f.title, QuickFix, f.run, { diagnostics: ctx.diagnostics.filter(x => x.message.startsWith(d.message)), isPreferred: true });
            if (wants(RefactorRewrite)) for (const f of await p.engine.intel.intentions(p.rel, a)) add(f.title, RefactorRewrite, f.run);
            if (doc.languageId === 'java' && ctx.only && ctx.only.contains(SourceOrganizeImports)) {
                const c = new vscode.CodeAction(this.world.StudioCore.L('Importları düzenle', 'Organise imports'), SourceOrganizeImports);
                c.edit = await p.link.capture(() => p.engine.intel.organize(p.rel, { quiet: true }));
                out.push(c);
            }
            return out;
        }) }, { providedCodeActionKinds: [QuickFix, RefactorRewrite, SourceOrganizeImports] }));

        on(lang.registerColorProvider(FILES, {
            provideDocumentColors: guard(async (doc) => {
                if (!(await this.at(doc))) return null;
                const text = docText(doc);
                const range = ranger(text);
                return [...text.matchAll(/["'>](#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4}))(?=["'<])/g)].map(m => {
                    const h = m[1].slice(1);
                    const full = h.length < 6 ? [...h].map(c => c + c).join('') : h;
                    const n = full.match(/../g).map(x => parseInt(x, 16) / 255);
                    const [alpha, r, g, b] = n.length === 4 ? n : [1, ...n]; // Android writes #AARRGGBB
                    return new vscode.ColorInformation(range(m.index + 1, m.index + 1 + m[1].length), new vscode.Color(r, g, b, alpha));
                });
            }),
            provideColorPresentations: (c) => { const x = (v) => Math.round(v * 255).toString(16).padStart(2, '0').toUpperCase(); return [new vscode.ColorPresentation('#' + (c.alpha < 1 ? x(c.alpha) : '') + x(c.red) + x(c.green) + x(c.blue))]; }
        }));

        const active = async () => { const e = vscode.window.activeTextEditor; const p = e && await this.at(e.document); if (!p) vscode.window.showInformationMessage(this.world.StudioCore.L('Önce bir Android projesindeki Java veya XML dosyasını aç', 'Open a Java or XML file of an Android project first')); return p && { ...p, editor: e }; };
        const java = async () => { const p = await active(); return p && p.rel.endsWith('.java') ? p : null; };
        on(vscode.commands.registerCommand('androidLab.applyFix', async (id) => { const f = this.fixes.get(id); if (f) { f.link.pull(); await f.run(); await f.link.flush(); } }));
        on(vscode.commands.registerCommand('androidLab.organizeImports', async () => { const p = await java(); if (p) { await p.engine.intel.organize(p.rel); await p.link.flush(); } }));
        on(vscode.commands.registerCommand('androidLab.surroundWithTry', async () => { const p = await java(); if (p) { const { ta } = p.engine.app.tab(p.rel).editor; p.engine.intel.surround(p.rel, ta.selectionStart, ta.selectionEnd, 'Exception'); await p.link.flush(); } }));
        on(vscode.commands.registerCommand('androidLab.generateCode', async () => { const p = await java(); if (p) await this.generate(p); }));
        on(vscode.commands.registerCommand('androidLab.goRelated', async () => {
            const p = await active();
            if (!p) return;
            const { ws } = p.engine;
            if (ws.kind(p.rel) === 'layout') { await p.link.open(ws.layoutOwner(p.rel)); return; }
            const m = /R\.layout\.(\w+)/.exec(p.text);
            const w = m && ws.res.where.get('layout/' + m[1]);
            if (w) await p.link.open(w.path);
        }));
        on({ dispose: () => { for (const l of this.links.values()) l.then(x => x.dispose(), () => {}); for (const t of this.looseTimers.values()) clearTimeout(t); } });
    }

    async generate({ engine, link, rel }) {
        const g = await engine.intel.generator(rel);
        if (!g) return;
        const L = engine.L;
        const head = (label) => ({ label, kind: vscode.QuickPickItemKind.Separator });
        const what = await vscode.window.showQuickPick([
            ...(g.fields.length ? [{ label: 'Getter', id: 'get', picked: !g.activity }, { label: 'Setter', id: 'set', picked: !g.activity }] : []),
            ...(g.activity ? [] : [{ label: 'Constructor', id: 'ctor' }, { label: 'toString()', id: 'str' }]),
            ...(g.activity ? [head(L('Yaşam döngüsü', 'Lifecycle')), ...g.life.map(l => ({ label: l + '()', life: l }))] : [])
        ], { canPickMany: true, title: `${L('Kod üret', 'Generate')}: ${g.name}` });
        if (!what || !what.length) return;
        const has = (id) => what.some(w => w.id === id);
        let fields = [];
        if (g.fields.length && ['get', 'set', 'ctor', 'str'].some(has)) {
            const pick = await vscode.window.showQuickPick(g.fields.map((f, i) => ({ label: f.name, description: f.type, i, picked: true })), { canPickMany: true, title: L('Alanlar', 'Fields') });
            if (!pick) return;
            fields = pick.map(f => f.i);
        }
        g.apply({ fields, get: has('get'), set: has('set'), ctor: has('ctor'), str: has('str'), life: what.filter(w => w.life).map(w => w.life) });
        await link.flush();
    }

    /** Adds the closing tag after ">" and completes "</" in project XML files, like the site editor. */
    async closeTag(e) {
        const c = e.contentChanges[0];
        const editor = vscode.window.activeTextEditor;
        if (e.document.languageId !== 'xml' || e.contentChanges.length !== 1 || !['>', '/'].includes(c.text) || e.reason || !editor || editor.document !== e.document || !this.enabled() || !this.rootOf(e.document.uri.fsPath)) return;
        const text = docText(e.document);
        const offset = toOffset(e.document, c.range.start) + 1;
        const add = xmlClosing(text, offset);
        if (!add) return;
        const at = ranger(text)(offset, offset).start;
        const safe = add.text.replace(/[\\$}]/g, '\\$&');
        await editor.insertSnippet(new vscode.SnippetString(add.caret === 'before' ? '$0' + safe : safe + '$0'), at, { undoStopBefore: false, undoStopAfter: true });
    }
}

module.exports = { StudioLanguage, toOffset, docText, ranger, keyOf };
