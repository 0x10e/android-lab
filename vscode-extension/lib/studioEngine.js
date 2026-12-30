/*
 * Runs the editor intelligence of the site (public/studio/*.js) inside Node for one project.
 *
 * VS Code and the site therefore share one implementation of completion, checks, quick fixes,
 * navigation and rename. Nothing in this file depends on VS Code: `host` receives the few things
 * that need a window.
 *
 * host: { prompt(options), confirm(options), menu(items), toast(text, kind, action), openUrl(url), saveAll(),
 *         selection(path) -> [start, end], open(path, options), createItem(kind, name), newValue(type, name),
 *         moveFile(from, to), removePath(path, uses), showInDesign(path, nodePath), showUses(title, items) }
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const FILES = ['xml', 'syntax', 'editor', 'android', 'theme', 'render', 'workspace', 'intel', 'debug'];
const scripts = new Map();

function loadScript(publicDir, name) {
    const file = path.join(publicDir, 'studio', name + '.js');
    if (!scripts.has(file)) scripts.set(file, new vm.Script(fs.readFileSync(file, 'utf8'), { filename: file }));
    return scripts.get(file);
}

/** One window-like world. api: result of createStudioApi, or null when only the parsers are needed. */
function createWorld({ publicDir, api = null, lang = 'tr', host = {} }) {
    const world = {
        console, setTimeout, clearTimeout, setInterval, clearInterval, URL, URLSearchParams, Blob,
        innerWidth: 0, innerHeight: 0, location: { search: '', hash: '' }, open: (url) => host.openUrl && host.openUrl(url),
        STUDIO_STORE: { mobil11_studio_prefs_v1: { lang, autosave: false } },
        StudioUI: {
            esc: (s) => String(s == null ? '' : s), el: () => null, dialog: () => {}, prompt: (o) => host.prompt(o), confirm: (o) => host.confirm(o),
            menu: (_x, _y, items) => host.menu(items.filter(i => i && i !== '-')), toast: (text, kind, action) => host.toast(text, kind, action)
        },
        StudioTools: {},
        fetch: async (url, options) => {
            const action = String(url).replace(/^\/api\/studio\//, '');
            try {
                const data = JSON.parse(JSON.stringify({ ok: true, ...(await api.actions[action](JSON.parse(options.body))) }));
                return { ok: true, json: async () => data };
            } catch (e) {
                return { ok: false, json: async () => ({ ok: false, error: e.message, ...(e.extra || {}) }) };
            }
        },
        EventSource: class {
            constructor(url) { this.leave = api.subscribe(new URL(url, 'http://localhost').searchParams.get('id'), (m) => { if (this.onmessage) this.onmessage({ data: JSON.stringify(m) }); }); }
            close() { this.leave(); }
        }
    };
    world.window = world;
    vm.createContext(world);
    for (const f of FILES) loadScript(publicDir, f).runInContext(world);
    return world;
}

class StudioEngine {
    constructor({ publicDir, api, lang, host }) {
        const world = createWorld({ publicDir, api, lang, host });
        this.world = world;
        this.api = api;
        this.xml = world.StudioXml;
        this.L = world.StudioCore.L;
        this.errorText = world.StudioCore.errorText;
        const ws = this.ws = new world.StudioCore.Workspace();
        ws.hosted = true;
        ws.saveAll = () => host.saveAll();
        ws.save = () => host.saveAll();
        this.app = {
            ws,
            edit: (file, edits) => {
                let s = ws.text(file);
                for (const e of [...edits].sort((a, b) => b.start - a.start)) s = s.slice(0, e.start) + e.text + s.slice(e.end);
                ws.setText(file, s, 'tool');
            },
            replaceText: (file, text) => ws.setText(file, text, 'tool'),
            tab: (file) => {
                const [selectionStart, selectionEnd] = host.selection(file);
                return { editor: { ta: { selectionStart, selectionEnd }, tokenAt: (o) => this.tokenAt(file, o), coords: () => ({ x: 0, y: 0 }), stage: { getBoundingClientRect: () => ({ left: 0, top: 0 }) } } };
            },
            open: (file, options) => host.open(file, options || {}),
            createItem: (kind, name) => host.createItem(kind, name),
            newValue: (type, name) => host.newValue(type, name),
            moveFile: (from, to) => host.moveFile(from, to),
            removePath: (file, uses) => host.removePath(file, uses),
            showInDesign: (file, nodePath) => host.showInDesign(file, nodePath),
            debug: { hover: async () => null }, // VS Code shows the values of a paused app itself
            dock: { show() {} }, find: { show: (title, items) => host.showUses(title, items) }
        };
        this.intel = new world.StudioIntel(this.app);
    }

    async open(dir) {
        const { id } = await this.api.actions.open({ dir });
        await this.ws.load(id);
        return this;
    }
    get project() { return this.ws.project; }
    tokenAt(file, offset) {
        const text = this.ws.text(file) || '';
        return this.world.StudioSyntax.tokenize(text, this.world.StudioSyntax.langOf(file)).find(t => offset > t.start && offset < t.end) || null;
    }
    provider(file) { return this.intel.provider(file); }

    /** Formatted text, or null when the file cannot be formatted. */
    async format(file) {
        const text = this.ws.text(file);
        if (file.endsWith('.java')) return (await this.ws.lang('format', { text })).text;
        if (this.xml.parse(text).errors.length) return null;
        return this.xml.format(text);
    }

    /** Where a name in a file is defined: [{ path, start, end }]. */
    async definition(file, offset) {
        const { ws, intel } = this;
        const res = (type, name) => {
            const w = ws.res.where.get(type + '/' + name) || ws.res.where.get(type + '/' + name.replace(/_/g, '.'));
            return w ? [{ path: w.path, start: w.start || 0, end: w.end || 0 }] : [];
        };
        if (file.endsWith('.xml')) {
            const x = intel.xmlTarget(file, offset);
            if (!x) return [];
            if (x.type) return x.id ? ws.resourceUses(x.type, x.name).filter(u => u.path !== file || u.start !== x.start) : res(x.type, x.name);
            for (const f of ws.javaFiles()) {
                const m = x.method ? new RegExp(`\\bvoid\\s+${x.method}\\s*\\(`).exec(f.text) : f.path.endsWith('/' + x.cls + '.java') ? new RegExp(`\\b(?:class|interface|enum)\\s+${x.cls}\\b`).exec(f.text) : null;
                if (m) { const name = x.method || x.cls; const start = m.index + m[0].indexOf(name); return [{ path: f.path, start, end: start + name.length }]; }
            }
            return [];
        }
        const r = await ws.lang('definition', { path: file, offset });
        if (!r || r.external) return [];
        return r.resource ? res(r.resource.type, r.resource.name) : [r];
    }

    async references(file, offset) {
        const { ws, intel } = this;
        if (file.endsWith('.xml')) {
            const x = intel.xmlTarget(file, offset);
            return x && x.type ? ws.resourceUses(x.type, x.name) : [];
        }
        const def = await ws.lang('definition', { path: file, offset });
        if (def && def.resource) return ws.resourceUses(def.resource.type, def.resource.name);
        const r = await ws.lang('references', { path: file, offset });
        return r ? r.items : [];
    }

    /** The name under the caret that rename would change, or null. */
    async renameTarget(file, offset) {
        if (file.endsWith('.xml')) {
            const x = this.intel.xmlTarget(file, offset);
            return x && (x.type || x.method) ? { start: x.start, end: x.end } : null;
        }
        const text = this.ws.text(file);
        let start = offset;
        let end = offset;
        while (start > 0 && /[\w$\u00c0-\u024f]/.test(text[start - 1])) start--;
        while (end < text.length && /[\w$\u00c0-\u024f]/.test(text[end])) end++;
        return end > start ? { start, end } : null;
    }

    /** Names for the outline: [{ name, detail, kind, start, end, nameStart, nameEnd, children }]. */
    async outline(file) {
        if (file.endsWith('.java')) return (await this.ws.lang('outline', { path: file })) || [];
        const X = this.xml;
        const walk = (n) => {
            const id = (X.getAttr(n, 'android:id') || X.getAttr(n, 'android:name') || X.getAttr(n, 'name') || '').replace(/^@\+?id\//, '');
            return { name: id || n.tag, detail: id ? n.tag : '', kind: n.children.length ? 'container' : 'view', start: n.start, end: n.end, nameStart: n.nameStart, nameEnd: n.nameEnd, children: n.children.map(walk) };
        };
        const { root } = X.parse(this.ws.text(file));
        return root ? [walk(root)] : [];
    }

    dispose() { this.ws.close(); }
}

/**
 * Turns a completion item of the studio into the text to insert.
 * Returns { snippet, caretAfterParen } where snippet uses VS Code snippet syntax.
 */
function completionText(item, follow) {
    let text = item.insert;
    let caret = text.indexOf('$0');
    if (caret !== -1) text = text.replace('$0', '');
    else caret = text.length;
    // Do not repeat the parentheses that already follow the caret.
    if (follow.startsWith('(')) {
        if (/\(\)?$/.test(text)) { text = text.replace(/\(\)?$/, ''); caret = Math.min(caret, text.length); }
        if (/\);?$/.test(text) && /^\w+\(/.test(text)) { text = text.slice(0, text.indexOf('(')); caret = text.length; }
    }
    const escape = (s) => s.replace(/[\\$}]/g, '\\$&');
    return { snippet: escape(text.slice(0, caret)) + (caret < text.length ? '$0' : '') + escape(text.slice(caret)), afterParen: text.slice(0, caret).endsWith('(') };
}

/** The smallest single replacement that turns one text into another. */
function textDiff(from, to) {
    let a = 0;
    const max = Math.min(from.length, to.length);
    while (a < max && from.charCodeAt(a) === to.charCodeAt(a)) a++;
    let b = 0;
    while (b < max - a && from.charCodeAt(from.length - 1 - b) === to.charCodeAt(to.length - 1 - b)) b++;
    return { start: a, end: from.length - b, text: to.slice(a, to.length - b) };
}

/** Closing tag to add after ">" or "</" was typed at `offset`, or ''. Same rules as the site editor. */
function xmlClosing(text, offset) {
    const before = text.slice(0, offset);
    if (before.endsWith('>')) {
        const m = /<([A-Za-z_][\w.\-:]*)(?:\s[^<>]*)?>$/.exec(before);
        return m && !m[0].endsWith('/>') && !text.startsWith(`</${m[1]}>`, offset) ? { text: `</${m[1]}>`, caret: 'before' } : null;
    }
    if (!before.endsWith('</')) return null;
    const stack = [];
    for (const m of before.slice(0, -2).replace(/<!--[\s\S]*?-->/g, c => ' '.repeat(c.length)).matchAll(/<(\/?)([A-Za-z_][\w.\-:]*)((?:"[^"]*"|'[^']*'|[^<>"'])*?)(\/?)>/g)) {
        if (m[1]) stack.pop(); else if (!m[4]) stack.push(m[2]);
    }
    const name = stack.pop();
    return name && !/^[\w>]/.test(text.slice(offset)) ? { text: name + '>', caret: 'after' } : null;
}

module.exports = { StudioEngine, createWorld, completionText, textDiff, xmlClosing };
