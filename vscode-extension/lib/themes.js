/*
 * Two things that make an app look right on the virtual phone and wrong on a real one. The builder repairs both
 * with a small extra resource file, the files of the project are not changed:
 *
 * 1. From Android 15 on an app that targets API 35 is drawn behind the status bar, the title bar and the gesture bar.
 *    Code that does not handle that loses its first rows, so such an app keeps the classic layout.
 * 2. AppCompatActivity and the Material views stop with an error when the theme does not come from their library.
 */
const { parse, themesOf } = require('./manifest');

const HANDLES_BARS = /\b(?:EdgeToEdge|WindowInsets\w*|setDecorFitsSystemWindows|OnApplyWindowInsets\w*)\b|fitsSystemWindows\s*=|windowOptOutEdgeToEdgeEnforcement/;
const styleName = (ref) => String(ref || '').replace(/^@(?:\+?style\/|\*?android:style\/)/, '');
const isFramework = (ref) => /^@?\*?android:/.test(ref);

/** Every style of the project: name -> Map of folder ("values", "values-night" ...) -> { parent, items }. */
function readStyles(files) {
    const out = new Map();
    for (const f of files) {
        const folder = (/[\\/]res[\\/](values[^\\/]*)[\\/][^\\/]+\.xml$/.exec(f.path) || [])[1];
        if (!folder) continue;
        for (const m of f.text.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<style\b([^>]*)\/>|<style\b([^>]*)>([\s\S]*?)<\/style>/g)) {
            const attrs = m[1] || m[2] || '';
            const name = (/\bname\s*=\s*["']([^"']+)/.exec(attrs) || [])[1];
            if (!name) continue;
            const parent = /\bparent\s*=\s*["']([^"']*)/.exec(attrs);
            const items = new Map([...(m[3] || '').matchAll(/<item\b[^>]*\bname\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/item>/g)].map(i => [i[1], i[2].trim()]));
            if (!out.has(name)) out.set(name, new Map());
            // Without a parent attribute the name itself says it: "AppTheme.Dark" continues "AppTheme".
            out.get(name).set(folder, { parent: parent ? parent[1] : name.includes('.') ? name.slice(0, name.lastIndexOf('.')) : '', items });
        }
    }
    return out;
}

/** The library theme that looks like a theme of Android itself. */
function libraryTheme(framework, material) {
    const n = styleName(framework);
    const light = !n || /Light/.test(n) ? '.Light' : /DayNight/.test(n) ? '.DayNight' : '';
    const kind = /Dialog/.test(n) ? '.Dialog' : /NoActionBar|NoTitleBar|Fullscreen/.test(n) ? '.NoActionBar' : light && (!n || /DarkActionBar/.test(n)) ? '.DarkActionBar' : '';
    return material ? `Theme.MaterialComponents${light}${kind}.Bridge` : `Theme.AppCompat${light}${kind}`;
}

/**
 * files: [{ path, text }]; libs: names of the prepared libraries.
 * Returns { values, theme }: files to put on top of the resources (folder -> text), and the application theme when it has to change.
 */
function themeFixes({ project, files, targetApi, platformApi, libs, log = () => {} }) {
    const manifest = files.find(f => f.path === project.manifestPath).text;
    if (!parse(manifest)) return { values: {}, theme: '' };
    const styles = readStyles(files);
    const used = themesOf(manifest);
    const code = files.filter(f => f.path.endsWith('.java')).map(f => f.text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')).join('\n');
    const layouts = files.filter(f => /[\\/]res[\\/]/.test(f.path)).map(f => f.text).join('\n');

    const main = (name) => styles.get(name).get('values') || [...styles.get(name).values()][0];
    /** Styles of the project from the used one down to the last own parent. */
    const chain = (ref) => {
        const list = [];
        while (ref && !isFramework(ref)) {
            const name = styleName(ref);
            if (!styles.has(name) || list.includes(name)) break;
            list.push(name);
            ref = main(name).parent;
        }
        return list;
    };
    const changed = new Map(); // folder -> Map of style -> { parent, items }
    const change = (folder, name, parent, items) => {
        if (!changed.has(folder)) changed.set(folder, new Map());
        const known = changed.get(folder).get(name);
        changed.get(folder).set(name, { parent: known ? known.parent : parent, items: new Map([...(known ? known.items : []), ...items]) });
    };
    let theme = '';

    // 2. a theme that fits the library
    const hasCompat = libs.some(n => n.startsWith('androidx.appcompat:appcompat:'));
    const material = libs.some(n => n.startsWith('com.google.android.material:'));
    if (hasCompat && (/\bAppCompatActivity\b/.test(code) || /com\.google\.android\.material/.test(layouts + code))) {
        for (const ref of new Set([used.application, ...used.activities])) {
            const own = chain(ref);
            const base = own[own.length - 1];
            const last = base ? main(base).parent : ref;
            if (last && !isFramework(last)) continue; // comes from a library already
            if (base) {
                const colors = new Map();
                for (const n of own) for (const k of ['colorPrimary', 'colorPrimaryDark', 'colorAccent']) { const v = main(n).items.get('android:' + k); if (v && !colors.has(k)) colors.set(k, v); }
                // Without this the bottom menu of the library is black.
                if (material) colors.set('bottomNavigationStyle', '@style/Widget.MaterialComponents.BottomNavigationView');
                for (const [folder, st] of styles.get(base)) change(folder, base, libraryTheme(st.parent, material), colors);
            } else if (ref === used.application) {
                theme = '@style/LabAppTheme';
                change('values', 'LabAppTheme', libraryTheme(last, material), material ? [['bottomNavigationStyle', '@style/Widget.MaterialComponents.BottomNavigationView']] : []);
            } else continue;
            log(`Theme: ${base || 'the app'} now comes from ${libraryTheme(last, material)}, because AppCompatActivity and Material views need it.`);
        }
    }

    // 1. the classic layout below the system bars
    if (targetApi > 35 && !HANDLES_BARS.test(code) && !HANDLES_BARS.test(layouts)) log(`Screen: targetSdk ${targetApi} draws the app behind the status bar and the gesture bar. Use targetSdk 35, or keep the content clear with android:fitsSystemWindows="true".`);
    if (targetApi === 35 && platformApi >= 35 && !HANDLES_BARS.test(code) && !HANDLES_BARS.test(layouts)) {
        const item = [['android:windowOptOutEdgeToEdgeEnforcement', 'true']];
        for (const ref of new Set([used.application, ...used.activities])) {
            const [own] = chain(ref);
            if (own) for (const [folder, st] of styles.get(own)) change(folder, own, st.parent, item);
            else if (ref === used.application) {
                theme = '@style/LabAppTheme';
                change('values', 'LabAppTheme', ref || '@android:style/Theme.DeviceDefault.Light.DarkActionBar', item);
            }
        }
        if (changed.size) log('Screen: the app keeps clear of the status bar and the gesture bar on Android 15 and later.');
    }

    const parentRef = (p) => (!p || /^[@?]/.test(p) ? p : isFramework(p) ? '@' + p.replace(/^android:(?!style\/)/, 'android:style/') : '@style/' + p);
    const values = {};
    for (const [folder, map] of changed) {
        const lines = [...map].flatMap(([name, st]) => [`    <style name="${name}" parent="${parentRef(st.parent)}">`, ...[...st.items].map(([k, v]) => `        <item name="${k}">${v}</item>`), '    </style>']);
        values[folder] = `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n${lines.join('\n')}\n</resources>\n`;
    }
    return { values, theme };
}

module.exports = { themeFixes };
