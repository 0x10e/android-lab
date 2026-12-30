/*
 * Adds what the used libraries declare in their manifests (permissions, providers, activities ...) to the
 * manifest of the app, like the manifest merger of Android Studio. The text of the app itself stays in place,
 * so error messages still point to the right line.
 */
const TAG = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<\/([\w.:-]+)\s*>|<([\w.:-]+)((?:\s+[\w.:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g;

/** The tree of a file with the given outer tag, or null. */
function parse(text, tag = 'manifest') {
    const root = { tag: '', attrs: {}, children: [] };
    const stack = [root];
    for (const m of text.matchAll(TAG)) {
        const top = stack[stack.length - 1];
        if (m[1]) {
            if (stack.length > 1 && top.tag === m[1]) { top.closeStart = m.index; top.end = m.index + m[0].length; stack.pop(); }
        } else if (m[2]) {
            const attrs = {};
            for (const a of m[3].matchAll(/([\w.:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) attrs[a[1]] = a[2] === undefined ? a[3] : a[2];
            const node = { tag: m[2], attrs, children: [], start: m.index, openEnd: m.index + m[0].length };
            top.children.push(node);
            if (m[4]) node.end = node.openEnd; else stack.push(node);
        }
    }
    return root.children.find(n => n.tag === tag) || null;
}

const NAME = 'android:name';
const child = (node, tag) => node.children.find(n => n.tag === tag);
const COMPONENTS = new Set(['activity', 'activity-alias', 'service', 'receiver', 'provider']);
const fullName = (name, pkg) => (name.startsWith('.') ? pkg + name : name.includes('.') ? name : pkg + '.' + name);
const key = (node, pkg) => node.tag + ' ' + (COMPONENTS.has(node.tag) && node.attrs[NAME] ? fullName(node.attrs[NAME], pkg) : node.attrs[NAME] || JSON.stringify(node.attrs) + node.children.map(c => key(c, pkg)).join());

function write(node, pkg) {
    const attrs = Object.entries(node.attrs).filter(([k]) => !k.startsWith('tools:') && !k.startsWith('xmlns:'))
        .map(([k, v]) => ` ${k}="${(k === NAME && COMPONENTS.has(node.tag) ? fullName(v, pkg) : v).replace(/"/g, '&quot;')}"`).join('');
    const inner = node.children.filter(c => c.attrs['tools:node'] !== 'remove').map(c => write(c, pkg)).join('');
    return inner ? `<${node.tag}${attrs}>${inner}</${node.tag}>` : `<${node.tag}${attrs}/>`;
}

/** uses-sdk values written in a manifest: { min, target }, 0 when missing. */
function sdkLevels(text) {
    const root = parse(text);
    const sdk = root && child(root, 'uses-sdk');
    return { min: Number(sdk && sdk.attrs['android:minSdkVersion']) || 0, target: Number(sdk && sdk.attrs['android:targetSdkVersion']) || 0 };
}

/**
 * libs: [{ text, pkg }], the nearest first. The app always wins; tools:node="remove" in the app keeps something out.
 * theme: replaces the theme of the application. targetSdk: replaces a target the installed platform does not know.
 */
function mergeManifests(appText, appId, libs, { theme = '', targetSdk = 0 } = {}) {
    const app = parse(appText);
    const appPkg = app.attrs.package || appId;
    const application = child(app, 'application');
    const edits = [];
    const at = (start, end, text) => edits.push({ start, end, text });

    const top = new Map();
    const components = new Map();
    const extraAttrs = {};
    /** The first library that declares something wins, later ones may add children (the startup provider works like that). */
    const collect = (into, node, pkg) => {
        const k = key(node, pkg);
        if (node.attrs['tools:node'] === 'remove') return;
        const known = into.get(k);
        if (!known) { into.set(k, { node: { ...node, children: [...node.children] }, pkg }); return; }
        const have = new Set(known.node.children.map(c => key(c, known.pkg)));
        for (const c of node.children) if (!have.has(key(c, pkg))) known.node.children.push(c);
    };
    for (const lib of libs) {
        const root = parse(lib.text.replace(/\$\{applicationId\}|\$\{packageName\}/g, appId));
        if (!root) continue;
        const pkg = root.attrs.package || lib.pkg;
        for (const n of root.children) if (!['uses-sdk', 'application', 'supports-screens', 'instrumentation'].includes(n.tag)) collect(top, n, pkg);
        const a = child(root, 'application');
        if (!a) continue;
        if (a.attrs['android:appComponentFactory']) extraAttrs['android:appComponentFactory'] = extraAttrs['android:appComponentFactory'] || a.attrs['android:appComponentFactory'];
        for (const n of a.children) collect(components, n, pkg);
    }

    const place = (parent, found) => {
        const own = new Map(parent.children.map(n => [key(n, appPkg), n]));
        const added = [];
        for (const [k, { node, pkg }] of found) {
            const mine = own.get(k);
            if (!mine) { added.push(write(node, pkg)); continue; }
            if (mine.attrs['tools:node'] === 'remove' || mine.attrs['tools:node'] === 'replace') continue;
            const have = new Set(mine.children.map(c => key(c, appPkg)));
            const more = node.children.filter(c => !have.has(key(c, pkg))).map(c => write(c, pkg)).join('');
            if (!more) continue;
            if (mine.closeStart) at(mine.closeStart, mine.closeStart, more);
            else at(mine.openEnd - 2, mine.openEnd, `>${more}</${mine.tag}>`);
        }
        if (!added.length) return;
        if (parent.closeStart) at(parent.closeStart, parent.closeStart, added.join(''));
        else at(parent.openEnd - 2, parent.openEnd, `>${added.join('')}</${parent.tag}>`);
    };
    if (application) place(application, components);
    place(app, top);

    // Only instructions for the merger: the app must not contain these entries.
    const drop = (node) => { for (const c of node.children) { if (c.attrs['tools:node'] === 'remove') at(c.start, c.end, ''); else drop(c); } };
    drop(app);
    if (application) {
        const open = appText.slice(application.start, application.openEnd);
        const attrs = Object.entries(extraAttrs).filter(([k]) => !(k in application.attrs)).map(([k, v]) => ` ${k}="${v}"`).join('');
        const themed = !theme ? open : 'android:theme' in application.attrs ? open.replace(/(\bandroid:theme\s*=\s*)("[^"]*"|'[^']*')/, `$1"${theme}"`) : open.replace('<application', `<application android:theme="${theme}"`);
        const text = themed.replace('<application', '<application' + attrs);
        const selfClosed = !application.closeStart && edits.some(e => e.start === application.openEnd - 2);
        if (text !== open) at(application.start, selfClosed ? application.openEnd - 2 : application.openEnd, selfClosed ? text.slice(0, -2) : text);
    }
    const sdk = child(app, 'uses-sdk');
    if (sdk && targetSdk && Number(sdk.attrs['android:targetSdkVersion']) > targetSdk) {
        at(sdk.start, sdk.openEnd, appText.slice(sdk.start, sdk.openEnd).replace(/(android:targetSdkVersion\s*=\s*["'])\d+/, `$1${targetSdk}`));
    }
    let out = appText;
    for (const e of edits.map((x, i) => ({ ...x, i })).sort((a, b) => b.start - a.start || b.i - a.i)) out = out.slice(0, e.start) + e.text + out.slice(e.end);
    return out;
}

/** Themes named in the manifest, the one of the application first. */
function themesOf(text) {
    const root = parse(text);
    const a = root && child(root, 'application');
    if (!a) return { application: '', activities: [] };
    return { application: a.attrs['android:theme'] || '', activities: a.children.filter(n => n.tag === 'activity').map(n => n.attrs['android:theme']).filter(Boolean) };
}

module.exports = { mergeManifests, sdkLevels, themesOf, parse, fullName };
