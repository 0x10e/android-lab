/*
 * The libraries of a Gradle project, read from app/build.gradle(.kts) and the version list of new Android Studio
 * projects (gradle/libs.versions.toml), and small edits of the dependencies block.
 */
const fs = require('fs');
const path = require('path');

const FILES = ['app/build.gradle', 'app/build.gradle.kts'];
const read = (file) => { try { return fs.readFileSync(file, 'utf8'); } catch (_) { return ''; } };
/** Same length, comments as spaces, so positions stay right. "https://" inside a text is no comment. */
const noComments = (text) => text.replace(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, (m) => (m[0] === '/' ? m.replace(/[^\n]/g, ' ') : m));

/** libs.androidx.core -> "androidx.core:core:1.16.0" */
function versionCatalog(rootDir) {
    const out = new Map();
    const versions = {};
    let part = '';
    for (const raw of read(path.join(rootDir, 'gradle', 'libs.versions.toml')).split(/\r?\n/)) {
        const line = raw.replace(/^((?:[^"'#]|"[^"]*"|'[^']*')*)#.*$/, '$1').trim();
        const head = /^\[([\w-]+)\]$/.exec(line);
        if (head) { part = head[1]; continue; }
        const m = /^["']?([\w.-]+)["']?\s*=\s*(.+)$/.exec(line);
        if (!m) continue;
        const at = (key) => { const v = new RegExp(`(?:^|[{,\\s])${key}\\s*=\\s*["']([^"']+)["']`).exec(m[2]); return v ? v[1] : ''; };
        const whole = /^["']([^"']+)["']$/.exec(m[2]);
        if (part === 'versions') versions[m[1]] = whole ? whole[1] : at('strictly') || at('require') || at('prefer');
        else if (part === 'libraries') {
            const name = whole ? '' : at('module') || `${at('group')}:${at('name')}`;
            const version = at('version\\.ref') ? versions[at('version\\.ref')] : at('version');
            const coord = whole ? whole[1] : version ? `${name}:${version}` : '';
            if (/^[^:\s]+:[^:\s]+:[^:\s]+$/.test(coord)) out.set('libs.' + m[1].replace(/[-_]/g, '.'), coord);
        }
    }
    return out;
}

/** def room_version = "2.6.1", ext.room = '2.6.1', val roomVersion = "2.6.1" */
function variables(rootDir, text) {
    const out = {};
    for (const t of [read(path.join(rootDir, 'gradle.properties')).replace(/^([\w.]+)=(.*)$/gm, '$1="$2"'), noComments(read(path.join(rootDir, 'build.gradle'))), noComments(read(path.join(rootDir, 'build.gradle.kts'))), text]) {
        for (const m of t.matchAll(/(?:^|[\s.;{])(\w+)\s*(?:by extra\(|=)\s*["']([\w.+-]+)["']/g)) out[m[1]] = m[2];
    }
    return out;
}

/** The dependencies { } block of the module, not the one of buildscript: { start, end } around its content. */
function dependencyBlock(text) {
    let depth = 0;
    for (const m of text.matchAll(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\bdependencies\s*\{|[{}]/g)) {
        if (/^["']/.test(m[0])) continue;
        if (m[0] === '}') { depth--; continue; }
        if (depth === 0 && m[0] !== '{') {
            const start = m.index + m[0].length;
            let open = 1;
            for (const n of text.slice(start).matchAll(/"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|[{}]/g)) {
                if (n[0] === '{') open++;
                else if (n[0] === '}' && --open === 0) return { start, end: start + n.index };
            }
            return null;
        }
        depth++;
    }
    return null;
}

/** { file, text, block, entries: [{ conf, coord, start, end }] } with the lines that name a library, or null without a Gradle file. */
function readGradle(rootDir) {
    const rel = FILES.find(f => fs.existsSync(path.join(rootDir, f)));
    if (!rel) return null;
    const file = path.join(rootDir, rel);
    const text = read(file);
    const code = noComments(text);
    const block = dependencyBlock(code);
    const entries = [];
    if (block) {
        const vars = variables(rootDir, code);
        const catalog = versionCatalog(rootDir);
        const fill = (s) => s.replace(/\$\{?(\w+)\}?/g, (all, k) => vars[k] || all);
        const inside = code.slice(block.start, block.end);
        for (const m of inside.matchAll(/(?<![\w.])(implementation|api|annotationProcessor)\b([^\n]*)/g)) {
            const rest = m[2];
            const quoted = /^\s*\(?\s*["']([^"']+)["']/.exec(rest);
            const alias = /^\s*\(?\s*(libs(?:\.\w+)+)/.exec(rest);
            const map = (k) => { const v = new RegExp(`\\b${k}\\s*[:=]\\s*["']([^"']+)["']`).exec(rest); return v ? fill(v[1]) : ''; };
            const coord = quoted ? fill(quoted[1]).replace(/@\w+$/, '') : alias ? catalog.get(alias[1].replace(/_/g, '.')) || '' : [map('group'), map('name'), map('version')].join(':');
            if (/^[\w.-]+:[\w.-]+:[\w.+-]+$/.test(coord)) entries.push({ conf: m[1], coord, start: block.start + m.index, end: block.start + m.index + m[0].trimEnd().length });
        }
    }
    return { file, text, block, entries };
}

const ga = (coord) => coord.split(':').slice(0, 2).join(':');

/** add: [{ coord, conf }], remove: ["group:artifact"]. Returns the new text of the file. */
function editGradle(gradle, { add = [], remove = [] }) {
    const kts = gradle.file.endsWith('.kts');
    const nl = gradle.text.includes('\r\n') ? '\r\n' : '\n';
    const line = (conf, coord) => (kts ? `${conf}("${coord}")` : `${conf} '${coord}'`);
    let { text } = gradle;
    const gone = (e) => remove.includes(ga(e.coord));
    const fresh = add.filter(a => !gradle.entries.some(e => e.conf === a.conf && ga(e.coord) === ga(a.coord) && !gone(e)));
    let at = gradle.block ? gradle.block.end : -1;
    if (fresh.length) {
        const lines = fresh.map(a => `    ${line(a.conf, a.coord)}${nl}`).join('');
        if (at < 0) text = `${text.replace(/\s*$/, '')}${nl}${nl}dependencies {${nl}${lines}}${nl}`;
        else {
            // In front of the line with the closing bracket.
            const start = text.lastIndexOf('\n', at - 1) + 1;
            const own = !text.slice(start, at).trim() && start >= gradle.block.start;
            text = own ? text.slice(0, start) + lines + text.slice(start) : text.slice(0, at) + nl + lines + text.slice(at);
        }
    }
    for (const e of [...gradle.entries].sort((a, b) => b.start - a.start)) {
        const want = add.find(a => a.conf === e.conf && ga(a.coord) === ga(e.coord));
        if (gone(e)) {
            const from = text.lastIndexOf('\n', e.start - 1) + 1;
            const next = text.indexOf('\n', e.end - 1);
            // Options in brackets after it ("{ exclude ... }") belong to it.
            const brace = text[e.end - 1] === '{' ? closing(text, e.end - 1) : -1;
            const to = brace >= 0 ? text.indexOf('\n', brace) : next;
            text = text.slice(0, from) + (to < 0 ? '' : text.slice(to + 1));
        } else if (want && want.coord !== e.coord) text = text.slice(0, e.start) + line(e.conf, want.coord) + (text[e.end - 1] === '{' ? ' {' : '') + text.slice(e.end);
    }
    return text;
}
function closing(text, open) {
    let depth = 0;
    for (let i = open; i < text.length; i++) { if (text[i] === '{') depth++; else if (text[i] === '}' && --depth === 0) return i; }
    return -1;
}

module.exports = { readGradle, editGradle };
