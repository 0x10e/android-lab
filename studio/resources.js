'use strict';
const fs = require('fs');
const path = require('path');
const Xml = require('../public/studio/xml.js');
const Theme = require('../public/studio/theme.js');

const TYPE_BASE = {
    id: 0x7f010000, layout: 0x7f020000, string: 0x7f030000, color: 0x7f040000, drawable: 0x7f050000,
    dimen: 0x7f060000, menu: 0x7f070000, array: 0x7f080000, integer: 0x7f090000, bool: 0x7f0a0000,
    style: 0x7f0b0000, mipmap: 0x7f0c0000, raw: 0x7f0d0000, font: 0x7f0e0000, anim: 0x7f0f0000, xml: 0x7f100000, animator: 0x7f110000, attr: 0x7f120000
};

const JAVA_NAME = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
const fieldName = (n) => String(n).replace(/[.\-:]/g, '_');

/** Android string escapes: \n, \', \", \u1234 and surrounding quotes. */
function unescapeAndroidString(s) {
    let t = String(s).trim();
    const quoted = t.length >= 2 && t.startsWith('"') && t.endsWith('"');
    if (quoted) t = t.slice(1, -1);
    else t = t.replace(/\s+/g, ' ');
    return t.replace(/\\(u[0-9a-fA-F]{4}|.)/g, (_, e) => {
        if (e[0] === 'u' && e.length === 5) return String.fromCharCode(parseInt(e.slice(1), 16));
        if (e === 'n') return '\n';
        if (e === 't') return '\t';
        return e;
    });
}

/** Of the picture folders, in dots per inch; 0 = drawable-nodpi, which is never scaled. */
const DENSITY = { ldpi: 120, mdpi: 160, hdpi: 240, xhdpi: 320, xxhdpi: 480, xxxhdpi: 640, tvdpi: 213, nodpi: 0 };
const PHONE_DPI = 420;
/** Smaller is better: the next larger picture first, then the largest of the small ones. */
const misfit = (d) => (d === 0 ? 0 : d >= PHONE_DPI ? d - PHONE_DPI : 1000 + PHONE_DPI - d);

/** A vector file with its paths, for drawing it into a Bitmap. */
const vectorTree = (n) => ({ ...Xml.attrsObject(n), tag: n.tag, children: n.children.map(vectorTree) });

/** What the Java side has to know about a drawable file; the browser draws it from the file itself. */
function drawableInfo(root) {
    const at = (n, k) => Xml.getAttr(n, 'android:' + k);
    if (!root) return {};
    if (root.tag === 'vector') return { kind: 'vector', w: at(root, 'width'), h: at(root, 'height'), vector: vectorTree(root) };
    if (root.tag === 'shape') return { kind: 'shape', shape: { shape: Xml.attrsObject(root), ...Object.fromEntries(root.children.map(c => [c.tag, Xml.attrsObject(c)])) } };
    if (root.tag === 'layer-list') return { kind: 'layer-list', layers: root.children.map(c => at(c, 'drawable')).filter(Boolean) };
    if (root.tag === 'animation-list') return { kind: 'animation-list', oneshot: at(root, 'oneshot') === 'true', frames: root.children.map(c => ({ drawable: at(c, 'drawable'), duration: at(c, 'duration') })) };
    return ['selector', 'ripple'].includes(root.tag) ? { kind: root.tag } : {};
}

/**
 * Builds every resource table the runtime and the R class need.
 * files: [{ path, text|null }] with paths relative to rootDir; resPrefix ends with '/'.
 * theme: name of the theme of the app.
 * libs: [{ pkg, res, symbols }] unpacked Android libraries; what the app defines itself wins.
 */
function buildResources(files, resPrefix, packageName, rootDir = '', libs = [], theme = '') {
    const table = {};
    const styleables = new Map(); // name -> attributes ("android:text", "barColor")
    for (const t of Object.keys(TYPE_BASE)) table[t] = new Map();
    const add = (type, name, extra = {}) => {
        const m = table[type];
        if (!m.has(name)) m.set(name, { id: TYPE_BASE[type] + 1 + m.size, ...extra });
        else Object.assign(m.get(name), extra);
        return m.get(name);
    };
    const parsedLayouts = new Map();
    const parsedMenus = new Map();

    // Default-configuration folders win over qualified ones (values-en, layout-land ...).
    const sorted = (list) => list
        .map(f => {
            const rel = f.path.slice(resPrefix.length);
            const slash = rel.indexOf('/');
            const folder = slash === -1 ? '' : rel.slice(0, slash);
            return { ...f, folder, type: folder.split('-')[0], qualified: folder.includes('-'), base: rel.slice(slash + 1) };
        })
        .sort((a, b) => Number(b.qualified) - Number(a.qualified) || (a.path < b.path ? -1 : 1));
    const attr = (node) => {
        const name = Xml.getAttr(node, 'name') || '';
        const values = Object.fromEntries(node.children.filter(c => c.tag === 'enum' || c.tag === 'flag').map(c => [Xml.getAttr(c, 'name'), Xml.getAttr(c, 'value')]));
        if (name && !name.startsWith('android:')) add('attr', name, Object.keys(values).length ? { values } : {});
        return name;
    };
    const ordered = [...libs.slice().reverse().flatMap(l => sorted(libraryFiles(l.res, resPrefix))), ...sorted(files.filter(f => f.path.startsWith(resPrefix)))];

    for (const f of ordered) {
        const name = f.base.replace(/\.9\.png$|\.[^.]+$/, '');
        if (f.type === 'values') {
            if (f.text == null) continue;
            const { root } = Xml.parse(f.text);
            if (!root) continue;
            for (const n of root.children) {
                const key = Xml.getAttr(n, 'name');
                if (!key) continue;
                const kind = n.tag === 'item' ? (Xml.getAttr(n, 'type') || '') : n.tag;
                const raw = n.children.length
                    ? f.text.slice(n.openEnd, n.closeStart).replace(/<[^>]+>/g, '')
                    : Xml.innerText(f.text, n);
                if (kind === 'string') add('string', key, { value: unescapeAndroidString(raw) });
                else if (kind === 'color') add('color', key, { value: raw });
                else if (kind === 'dimen') add('dimen', key, { value: raw });
                else if (kind === 'integer') add('integer', key, { value: raw });
                else if (kind === 'bool') add('bool', key, { value: raw });
                else if (kind === 'style') add('style', key, { parent: Xml.getAttr(n, 'parent') || '', items: Object.fromEntries(n.children.filter(c => c.tag === 'item').map(c => [Xml.getAttr(c, 'name') || '', unescapeAndroidString(Xml.innerText(f.text, c))])) });
                else if (kind === 'attr') attr(n);
                else if (kind === 'declare-styleable') styleables.set(key, [...new Set([...(styleables.get(key) || []), ...n.children.filter(c => c.tag === 'attr').map(attr)])]);
                else if (kind === 'id') add('id', key);
                else if (/^(string-|integer-)?array$/.test(kind)) {
                    add('array', key, { items: n.children.filter(c => c.tag === 'item').map(c => unescapeAndroidString(Xml.innerText(f.text, c))) });
                }
            }
            continue;
        }
        if (!TYPE_BASE[f.type] || f.type === 'id') continue;
        if (!name) continue;
        const entry = add(f.type, name);
        const full = f.file || path.join(rootDir, ...f.path.split('/'));
        if (f.type === 'raw') entry.file = full;
        if (f.type === 'drawable' || f.type === 'mipmap') {
            if (f.text == null && /\.(png|jpe?g|gif|webp|bmp)$/i.test(f.base)) {
                const density = Object.entries(DENSITY).reduce((d, [k, v]) => (f.folder.split('-').includes(k) ? v : d), 160);
                if (entry.kind !== 'bitmap' || misfit(density) < misfit(entry.density)) Object.assign(entry, { kind: 'bitmap', file: full, density });
            } else if (f.text != null && f.path.endsWith('.xml')) Object.assign(entry, drawableInfo(Xml.parse(f.text).root));
        }
        if (f.text == null || !f.path.endsWith('.xml')) continue;
        for (const m of f.text.matchAll(/"@\+id\/([A-Za-z_][A-Za-z0-9_.]*)"/g)) add('id', m[1]);
        if (f.type === 'layout') parsedLayouts.set(name, Xml.parse(f.text).root);
        if (f.type === 'anim' || f.type === 'animator') { const { root } = Xml.parse(f.text); if (root) entry.tree = Xml.toPlain(root); }
        if (f.type === 'menu') parsedMenus.set(name, Xml.parse(f.text).root);
    }

    for (const l of libs) librarySymbols(l.symbols, table, add, styleables);

    const strings = Object.fromEntries(table.string);
    const str = (v) => {
        const m = /^@string\/(.+)$/.exec(v || '');
        return m && strings[m[1]] ? strings[m[1]].value : (v || '');
    };

    const layouts = {};
    const styles = Object.fromEntries(table.style);
    for (const s of table.style.values()) if (!s.items) Object.assign(s, { parent: '', items: {} });
    for (const [name, root] of parsedLayouts) {
        if (!root) continue;
        layouts[name] = {
            id: table.layout.get(name).id,
            tree: Theme.styleTree(Xml.toPlain(root, (inc) => parsedLayouts.get(inc) || null), styles, theme)
        };
    }

    const menuItems = (node, group = {}) => node.children.flatMap(c => {
        if (c.tag === 'group') {
            const idName = (Xml.getAttr(c, 'android:id') || '').replace(/^@\+?id\//, '');
            const behavior = Xml.getAttr(c, 'android:checkableBehavior') || 'none';
            return menuItems(c, {
                group: table.id.has(idName) ? table.id.get(idName).id : 0, checkable: behavior !== 'none', exclusive: behavior === 'single',
                visible: Xml.getAttr(c, 'android:visible') !== 'false', enabled: Xml.getAttr(c, 'android:enabled') !== 'false'
            });
        }
        if (c.tag !== 'item') return [];
        const idName = (Xml.getAttr(c, 'android:id') || '').replace(/^@\+?id\//, '');
        const sub = c.children.find(x => x.tag === 'menu');
        return [{
            id: idName && table.id.has(idName) ? table.id.get(idName).id : 0,
            idName,
            title: str(Xml.getAttr(c, 'android:title')),
            icon: Xml.getAttr(c, 'android:icon') || '',
            showAsAction: Xml.getAttr(c, 'app:showAsAction') || Xml.getAttr(c, 'android:showAsAction') || 'never',
            ...group,
            order: Number(Xml.getAttr(c, 'android:orderInCategory')) || 0,
            checkable: Xml.getAttr(c, 'android:checkable') === 'true' || Boolean(group.checkable),
            checked: Xml.getAttr(c, 'android:checked') === 'true',
            visible: Xml.getAttr(c, 'android:visible') !== 'false' && group.visible !== false,
            enabled: Xml.getAttr(c, 'android:enabled') !== 'false' && group.enabled !== false,
            ...(sub ? { items: menuItems(sub) } : {})
        }];
    });
    const menus = {};
    for (const [name, root] of parsedMenus) if (root) menus[name] = { id: table.menu.get(name).id, items: menuItems(root) };

    const lines = ['', '/** Generated from res/. Do not edit. */', 'public final class R {'];
    for (const type of Object.keys(TYPE_BASE)) {
        lines.push(`    public static final class ${type} {`);
        for (const [name, v] of table[type]) {
            const fn = fieldName(name);
            if (JAVA_NAME.test(fn)) lines.push(`        public static final int ${fn} = ${v.id};`);
        }
        lines.push('    }');
    }
    if (styleables.size) {
        lines.push('    public static final class styleable {');
        const id = (a) => (a.startsWith('android:') ? 'android.R.attr.' + a.slice(8) : 'attr.' + fieldName(a));
        for (const [name, attrs] of styleables) {
            const fn = fieldName(name);
            lines.push(`        public static final int[] ${fn} = {${attrs.map(id).join(', ')}};`);
            attrs.forEach((a, i) => lines.push(`        public static final int ${fn}_${fieldName(a)} = ${i};`));
        }
        lines.push('    }');
    }
    lines.push('}', '');
    const rSource = (pkg) => `package ${pkg};\n${lines.join('\n')}`;

    return {
        rSource: rSource(packageName),
        libSources: [...new Set(libs.map(l => l.pkg).filter(p => p && p !== packageName))].map(pkg => ({ pkg, text: rSource(pkg) })),
        names: Object.fromEntries(Object.keys(TYPE_BASE).map(t => [t, [...table[t].keys()]])),
        spec: {
            ids: Object.fromEntries([...table.id].map(([k, v]) => [k, v.id])),
            layouts, menus, strings,
            colors: Object.fromEntries(table.color),
            dimens: Object.fromEntries(table.dimen),
            integers: Object.fromEntries(table.integer),
            bools: Object.fromEntries(table.bool),
            arrays: Object.fromEntries([...table.array].map(([k, v]) => [k, { id: v.id, items: v.items || [] }])),
            drawables: Object.fromEntries([...table.drawable, ...table.mipmap].map(([k, v]) => [k, v])),
            raws: Object.fromEntries(table.raw), anims: Object.fromEntries(table.anim), animators: Object.fromEntries(table.animator),
            attrs: Object.fromEntries(table.attr), styles, themeColors: Theme.libraryColors(theme, styles)
        }
    };
}

/** The resource files of an unpacked library, as if they were in the res folder of the app. */
function libraryFiles(dir, resPrefix) {
    if (!dir) return [];
    return fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory()).flatMap(folder => fs.readdirSync(path.join(dir, folder.name)).map((name) => {
        const file = path.join(dir, folder.name, name);
        return { path: `${resPrefix}${folder.name}/${name}`, text: name.endsWith('.xml') ? fs.readFileSync(file, 'utf8') : null, file };
    }));
}

/** Names the code of a library uses although they belong to a library the virtual phone replaces. */
function librarySymbols(file, table, add, styleables) {
    if (!file) return;
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
    const missing = new Map();
    // Names with dots ("Theme.App") are already there from the values files.
    const named = new Map();
    const has = (type, name) => { if (!named.has(type)) named.set(type, new Set([...table[type].keys()].map(fieldName))); return named.get(type).has(name); };
    for (const line of lines) {
        const m = /^int(\[\])? (\w+) (\w+) /.exec(line);
        if (!m) continue;
        if (m[1]) { if (!styleables.has(m[3])) missing.set(m[3], []); }
        else if (m[2] !== 'styleable') { if (TYPE_BASE[m[2]] && !has(m[2], m[3])) { add(m[2], m[3]); named.get(m[2]).add(m[3]); } }
        else {
            const owner = [...missing.keys()].filter(k => m[3].startsWith(k + '_')).sort((a, b) => b.length - a.length)[0];
            if (owner) missing.get(owner)[Number(line.split(' ')[3])] = m[3].slice(owner.length + 1).replace(/^android_/, 'android:');
        }
    }
    for (const [name, attrs] of missing) {
        const list = [...attrs].map(a => a || 'android:id');
        for (const a of list) if (!a.startsWith('android:')) add('attr', a);
        styleables.set(name, list);
    }
}

module.exports = { buildResources, unescapeAndroidString };
