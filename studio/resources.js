'use strict';
const Xml = require('../public/studio/xml.js');

const TYPE_BASE = {
    id: 0x7f010000, layout: 0x7f020000, string: 0x7f030000, color: 0x7f040000, drawable: 0x7f050000,
    dimen: 0x7f060000, menu: 0x7f070000, array: 0x7f080000, integer: 0x7f090000, bool: 0x7f0a0000,
    style: 0x7f0b0000, mipmap: 0x7f0c0000, raw: 0x7f0d0000, font: 0x7f0e0000, anim: 0x7f0f0000, xml: 0x7f100000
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

/**
 * Builds every resource table the runtime and the R class need.
 * files: [{ path, text|null }] with paths relative to the project root; resPrefix ends with '/'.
 */
function buildResources(files, resPrefix, packageName, javaFiles = []) {
    const table = {};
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
    const ordered = files
        .filter(f => f.path.startsWith(resPrefix))
        .map(f => {
            const rel = f.path.slice(resPrefix.length);
            const slash = rel.indexOf('/');
            const folder = slash === -1 ? '' : rel.slice(0, slash);
            return { ...f, folder, type: folder.split('-')[0], qualified: folder.includes('-'), base: rel.slice(slash + 1) };
        })
        .sort((a, b) => Number(b.qualified) - Number(a.qualified) || (a.path < b.path ? -1 : 1));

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
                else if (kind === 'style') add('style', key);
                else if (kind === 'id') add('id', key);
                else if (/^(string-|integer-)?array$/.test(kind)) {
                    add('array', key, { items: n.children.filter(c => c.tag === 'item').map(c => unescapeAndroidString(Xml.innerText(f.text, c))) });
                }
            }
            continue;
        }
        if (!TYPE_BASE[f.type] || f.type === 'id') continue;
        if (!name) continue;
        add(f.type, name);
        if (f.text == null || !f.path.endsWith('.xml')) continue;
        for (const m of f.text.matchAll(/"@\+id\/([A-Za-z_][A-Za-z0-9_.]*)"/g)) add('id', m[1]);
        if (f.type === 'layout') parsedLayouts.set(name, Xml.parse(f.text).root);
        if (f.type === 'menu') parsedMenus.set(name, Xml.parse(f.text).root);
    }

    const strings = Object.fromEntries(table.string);
    const str = (v) => {
        const m = /^@string\/(.+)$/.exec(v || '');
        return m && strings[m[1]] ? strings[m[1]].value : (v || '');
    };

    const layouts = {};
    for (const [name, root] of parsedLayouts) {
        if (!root) continue;
        layouts[name] = {
            id: table.layout.get(name).id,
            tree: Xml.toPlain(root, (inc) => parsedLayouts.get(inc) || null)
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

    const lines = [`package ${packageName};`, '', '/** Generated from res/. Do not edit. */', 'public final class R {'];
    for (const type of Object.keys(TYPE_BASE)) {
        lines.push(`    public static final class ${type} {`);
        for (const [name, v] of table[type]) {
            const fn = fieldName(name);
            if (JAVA_NAME.test(fn)) lines.push(`        public static final int ${fn} = ${v.id};`);
        }
        lines.push('    }');
    }
    lines.push('}', '');

    return {
        rSource: lines.join('\n'),
        names: Object.fromEntries(Object.keys(TYPE_BASE).map(t => [t, [...table[t].keys()]])),
        spec: {
            ids: Object.fromEntries([...table.id].map(([k, v]) => [k, v.id])),
            layouts, menus, strings,
            colors: Object.fromEntries(table.color),
            dimens: Object.fromEntries(table.dimen),
            integers: Object.fromEntries(table.integer),
            bools: Object.fromEntries(table.bool),
            arrays: Object.fromEntries([...table.array].map(([k, v]) => [k, { id: v.id, items: v.items || [] }])),
            drawables: Object.fromEntries([...table.drawable, ...table.mipmap].map(([k, v]) => [k, { id: v.id }]))
        }
    };
}

module.exports = { buildResources, unescapeAndroidString };
