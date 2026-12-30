/*
 * Real Android libraries (AndroidX, Material and anything else on Google Maven or Maven Central) without Gradle.
 *
 * wanted(project)   which libraries the code, the layouts and android-project.json ask for
 * resolve(...)      finds every library they need themselves and picks one version of each, like Gradle: the highest
 * prepare(...)      unpacks, compiles the resources and turns the classes into .dex once; later builds reuse it
 * forPhone(...)     the class files and resources for the virtual phone
 *
 * Everything is kept in ~/.mobil-lab-android/libs, so the internet is needed only the first time.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { asciiPath } = require('./asciiPath');
const { readZip, writeZip, entry, unpack, extract } = require('./zip');
const { sdkLevels, themesOf, parse } = require('./manifest');

const GOOGLE = 'https://dl.google.com/dl/android/maven2/';
const CENTRAL = 'https://repo.maven.apache.org/maven2/';
/** Builds libraries straight from GitHub; only asked for com.github.* names Maven Central does not have. */
const JITPACK = 'https://jitpack.io/';

/** Folder for things every project shares, as a path the Java tools can read. */
function labHome() {
    const dir = process.env.ANDROID_LAB_HOME || path.join(os.homedir(), '.mobil-lab-android');
    fs.mkdirSync(dir, { recursive: true });
    return asciiPath(dir);
}

/* ---------- what a project uses ---------- */

/** Package or theme prefix -> library. The first match counts, so longer names come first. */
const KNOWN = [
    ['androidx.appcompat', 'androidx.appcompat:appcompat:1.7.1'],
    ['com.google.android.material', 'com.google.android.material:material:1.12.0'],
    ['androidx.constraintlayout', 'androidx.constraintlayout:constraintlayout:2.2.1'],
    ['androidx.recyclerview', 'androidx.recyclerview:recyclerview:1.4.0'],
    ['androidx.cardview', 'androidx.cardview:cardview:1.0.0'],
    ['androidx.coordinatorlayout', 'androidx.coordinatorlayout:coordinatorlayout:1.2.0'],
    ['androidx.drawerlayout', 'androidx.drawerlayout:drawerlayout:1.2.0'],
    ['androidx.swiperefreshlayout', 'androidx.swiperefreshlayout:swiperefreshlayout:1.1.0'],
    ['androidx.viewpager2', 'androidx.viewpager2:viewpager2:1.1.0'],
    ['androidx.viewpager', 'androidx.viewpager:viewpager:1.1.0'],
    ['androidx.gridlayout', 'androidx.gridlayout:gridlayout:1.1.0'],
    ['androidx.fragment', 'androidx.fragment:fragment:1.8.6'],
    ['androidx.activity', 'androidx.activity:activity:1.10.1'],
    ['androidx.lifecycle', 'androidx.lifecycle:lifecycle-viewmodel:2.8.7', 'androidx.lifecycle:lifecycle-livedata:2.8.7', 'androidx.lifecycle:lifecycle-runtime:2.8.7', 'androidx.lifecycle:lifecycle-process:2.8.7'],
    ['androidx.navigation', 'androidx.navigation:navigation-fragment:2.8.9', 'androidx.navigation:navigation-ui:2.8.9'],
    ['androidx.room', 'androidx.room:room-runtime:2.6.1'],
    ['androidx.work', 'androidx.work:work-runtime:2.10.1'],
    ['androidx.preference', 'androidx.preference:preference:1.2.1'],
    ['androidx.core.splashscreen', 'androidx.core:core-splashscreen:1.0.1'],
    ['androidx.webkit', 'androidx.webkit:webkit:1.13.0'],
    ['androidx.browser', 'androidx.browser:browser:1.8.0'],
    ['androidx.media', 'androidx.media:media:1.7.0'],
    ['androidx.exifinterface', 'androidx.exifinterface:exifinterface:1.4.1'],
    ['androidx.biometric', 'androidx.biometric:biometric:1.1.0'],
    ['androidx.transition', 'androidx.transition:transition:1.5.1'],
    ['androidx.palette', 'androidx.palette:palette:1.0.0'],
    ['androidx.documentfile', 'androidx.documentfile:documentfile:1.0.1'],
    ['androidx.localbroadcastmanager', 'androidx.localbroadcastmanager:localbroadcastmanager:1.1.0'],
    ['androidx.annotation', 'androidx.annotation:annotation:1.9.1'],
    ['androidx.collection', 'androidx.collection:collection:1.4.5'],
    ['androidx.', 'androidx.core:core:1.16.0'],
    ['com.google.gson', 'com.google.code.gson:gson:2.11.0'],
    ['com.bumptech.glide', 'com.github.bumptech.glide:glide:4.16.0'],
    ['com.squareup.picasso', 'com.squareup.picasso:picasso:2.8'],
    ['retrofit2', 'com.squareup.retrofit2:retrofit:2.11.0', 'com.squareup.retrofit2:converter-gson:2.11.0'],
    ['okhttp3', 'com.squareup.okhttp3:okhttp:4.12.0'],
    ['com.airbnb.lottie', 'com.airbnb.android:lottie:6.6.0'],
    ['com.android.volley', 'com.android.volley:volley:1.2.1'],
    ['com.github.mikephil.charting', 'com.github.PhilJay:MPAndroidChart:v3.1.0'],
    ['de.hdodenhof.circleimageview', 'de.hdodenhof:circleimageview:3.1.0'],
    ['org.jsoup', 'org.jsoup:jsoup:1.22.2'],
    ['com.google.zxing', 'com.google.zxing:core:3.5.3'],
    ['org.greenrobot.eventbus', 'org.greenrobot:eventbus:3.3.1'],
    ['io.reactivex.rxjava3.android', 'io.reactivex.rxjava3:rxandroid:3.0.2'],
    ['io.reactivex.rxjava3', 'io.reactivex.rxjava3:rxjava:3.1.12'],
    ['com.squareup.moshi', 'com.squareup.moshi:moshi:1.15.2'],
    ['com.fasterxml.jackson', 'com.fasterxml.jackson.core:jackson-databind:2.18.2'],
    ['timber.log', 'com.jakewharton.timber:timber:5.0.1'],
    ['com.facebook.shimmer', 'com.facebook.shimmer:shimmer:0.5.0']
];
const PROCESSORS = [['androidx.room', 'androidx.room:room-compiler:2.6.1']];
const REFERENCE = new RegExp(`(?<![\\w.])(?:androidx|${KNOWN.map(([p]) => p).filter(p => !p.startsWith('androidx.')).map(p => p.replace(/\./g, '\\.')).join('|')})\\.(?:\\*|[A-Za-z_][\\w.]*)`, 'g');
/** Classes the small built-in stand-ins cover, so simple apps build without the internet and stay tiny. */
const STAND_INS = /^androidx\.(?:appcompat\.app\.(?:AppCompatActivity|ActionBar)|core\.content\.ContextCompat)\b/;
const NEEDS_REAL = /\b(?:getSupportFragmentManager|registerForActivityResult|getOnBackPressedDispatcher|setSupportActionBar|getLifecycle|getDelegate|AppCompatDelegate)\b/;
const LIB_THEME = /\b(?:Theme|ThemeOverlay|Widget|TextAppearance)[._](AppCompat|Material3|MaterialComponents|Design|SplashScreen)\b/g;

const noComments = (text, java) => (java ? text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '') : text.replace(/<!--[\s\S]*?-->/g, ''));

/**
 * files: [{ path, text }] of the project (code, resources, manifest).
 * Returns { roots, processors, standIns }: standIns is true when the small stand-ins are enough.
 */
function wanted({ files, dependencies = [], annotationProcessors = [] }) {
    const names = new Set();
    let needsReal = false;
    for (const f of files) {
        if (!/\.(java|xml)$/.test(f.path) || f.text == null) continue;
        const java = f.path.endsWith('.java');
        const text = noComments(f.text, java);
        for (const m of text.matchAll(REFERENCE)) names.add(m[0]);
        if (java) needsReal = needsReal || NEEDS_REAL.test(text);
        else for (const m of text.matchAll(LIB_THEME)) names.add({ AppCompat: 'androidx.appcompat.theme', SplashScreen: 'androidx.core.splashscreen.theme' }[m[1]] || 'com.google.android.material.theme');
    }
    const own = dependencies.filter(Boolean);
    const standIns = [...names].some(n => STAND_INS.test(n));
    if (!own.length && !needsReal && [...names].every(n => STAND_INS.test(n))) return { roots: [], processors: [], standIns };
    const roots = new Map(own.map(c => [ga(c), c]));
    const processors = new Map(annotationProcessors.map(c => [ga(c), c]));
    for (const n of names) {
        for (const c of (KNOWN.find(([p]) => (n + '.').startsWith(p.endsWith('.') ? p : p + '.')) || []).slice(1)) if (!roots.has(ga(c))) roots.set(ga(c), c);
        // The code generator has to have the version of its library.
        for (const [p, c] of PROCESSORS) if (n.startsWith(p + '.') && !processors.has(ga(c))) processors.set(ga(c), `${ga(c)}:${((own.find(o => o.startsWith(p + ':')) || c).split(':')[2])}`);
    }
    return { roots: [...roots.values()].sort(), processors: [...processors.values()].sort(), standIns: false };
}

const ga = (coord) => coord.split(':').slice(0, 2).join(':');

/* ---------- versions ---------- */
const RANK = { dev: 0, alpha: 1, beta: 2, m: 3, milestone: 3, cr: 4, rc: 4, snapshot: 5, '': 6, final: 6, ga: 6, release: 6, jre: 7, android: 7, sp: 8 };
function compareVersions(a, b) {
    const parts = (v) => String(v).toLowerCase().match(/\d+|[a-z]+/g) || [];
    const x = parts(a);
    const y = parts(b);
    for (let i = 0; i < Math.max(x.length, y.length); i++) {
        const [p, q] = [x[i] || '', y[i] || ''];
        if (p === q) continue;
        const [n, m] = [/^\d/.test(p), /^\d/.test(q)];
        if (n && m) { if (Number(p) !== Number(q)) return Number(p) - Number(q); continue; }
        const rank = (s, num) => (num ? 100 + Math.sign(Number(s)) : s in RANK ? RANK[s] : 6);
        // "1.0" and "1.0.0" are the same; "1.0-alpha" is older than "1.0".
        const [r, s] = [p === '' && m ? 100 : rank(p, n), q === '' && n ? 100 : rank(q, m)];
        if (r !== s) return r - s;
    }
    return 0;
}
/** "[1.2.0]", "[1.0,2.0)" -> a plain version. */
const plainVersion = (v) => (/^[[(]/.test(v) ? (v.replace(/[[\]()]/g, '').split(',').map(s => s.trim()).filter(Boolean).pop() || '') : v);

/* ---------- downloads ---------- */
class LibraryError extends Error {}
const repositories = (group) => (EXCLUSIVE.test(group) ? [GOOGLE, CENTRAL] : /^com\.github\./.test(group) ? [CENTRAL, JITPACK] : [CENTRAL, GOOGLE]);
const EXCLUSIVE = /^(?:androidx|com\.android|com\.google\.(?:android|firebase|gms|mlkit))(?:\.|$)/;

async function get(url) {
    for (let attempt = 1; ; attempt++) {
        try {
            const res = await fetch(url, { signal: AbortSignal.timeout(60000), headers: { 'User-Agent': 'android-build-tool' } });
            if ([401, 403, 404].includes(res.status)) return null;
            if (!res.ok) throw new Error('HTTP ' + res.status);
            return Buffer.from(await res.arrayBuffer());
        } catch (e) {
            if (attempt === 3) throw new LibraryError(`Could not download ${url} (${(e.cause && e.cause.code) || e.message}). The internet is needed the first time a library is used.`);
            await new Promise(r => setTimeout(r, 400 * attempt));
        }
    }
}

const inFlight = new Map();
/** Path of a repository file in the cache; downloads it when needed. Null when no repository has it. */
function fetchFile(home, { group, artifact, version }, ext, log) {
    const rel = `${group.replace(/\./g, '/')}/${artifact}/${version}/${artifact}-${version}.${ext}`;
    const file = path.join(home, 'libs', 'maven', ...rel.split('/'));
    const missing = file + '.missing';
    if (fs.existsSync(file)) return Promise.resolve(file);
    if (fs.existsSync(missing)) return Promise.resolve(null);
    if (!inFlight.has(file)) {
        inFlight.set(file, (async () => {
            for (const repo of repositories(group)) {
                const data = await get(repo + rel);
                if (!data) continue;
                if (ext !== 'pom') {
                    const want = await get(repo + rel + '.sha1');
                    if (want && want.toString('latin1').trim().slice(0, 40).toLowerCase() !== crypto.createHash('sha1').update(data).digest('hex')) throw new LibraryError(`The download of ${artifact} ${version} is damaged. Try again.`);
                    log(`Downloaded ${artifact} ${version} (${(data.length / 1024).toFixed(0)} KB)`);
                }
                fs.mkdirSync(path.dirname(file), { recursive: true });
                const tmp = `${file}.${process.pid}.tmp`;
                fs.writeFileSync(tmp, data);
                fs.renameSync(tmp, file);
                return file;
            }
            fs.mkdirSync(path.dirname(missing), { recursive: true });
            fs.writeFileSync(missing, '');
            return null;
        })().finally(() => inFlight.delete(file)));
    }
    return inFlight.get(file);
}

/* ---------- POM files ---------- */
const tagText = (xml, tag) => { const m = new RegExp(`<${tag}>\\s*([^<]*?)\\s*</${tag}>`).exec(xml); return m ? m[1] : ''; };
const block = (xml, tag) => { const m = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(xml); return m ? m[1] : ''; };

function readDependencies(xml, props) {
    const fill = (s) => { let v = s; for (let i = 0; i < 5 && v.includes('${'); i++) v = v.replace(/\$\{([^}]+)\}/g, (all, k) => (k in props ? props[k] : all)); return v; };
    return [...xml.matchAll(/<dependency>([\s\S]*?)<\/dependency>/g)].map(([, d]) => {
        const exclusions = [...block(d, 'exclusions').matchAll(/<exclusion>([\s\S]*?)<\/exclusion>/g)].map(([, e]) => `${tagText(e, 'groupId')}:${tagText(e, 'artifactId') || '*'}`);
        const rest = d.replace(/<exclusions>[\s\S]*?<\/exclusions>/, '');
        return {
            group: fill(tagText(rest, 'groupId')), artifact: fill(tagText(rest, 'artifactId')), version: plainVersion(fill(tagText(rest, 'version'))),
            type: tagText(rest, 'type') || '', scope: tagText(rest, 'scope') || '', classifier: tagText(rest, 'classifier'), optional: tagText(rest, 'optional') === 'true', exclusions
        };
    });
}

const poms = new Map();
/** { packaging, dependencies, managed, props } of a library, with its parents and imported version lists. */
function readPom(home, c, log) {
    const k = `${c.group}:${c.artifact}:${c.version}`;
    if (!poms.has(k)) {
        const job = (async () => {
            const file = await fetchFile(home, c, 'pom', log);
            if (!file) return null;
            const xml = fs.readFileSync(file, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
            const parentXml = block(xml, 'parent');
            const parent = parentXml ? await readPom(home, { group: tagText(parentXml, 'groupId'), artifact: tagText(parentXml, 'artifactId'), version: tagText(parentXml, 'version') }, log) : null;
            const props = { ...(parent ? parent.props : {}) };
            for (const m of block(xml, 'properties').matchAll(/<([\w.-]+)>\s*([^<]*?)\s*<\/\1>/g)) props[m[1]] = m[2];
            Object.assign(props, { 'project.version': c.version, 'project.groupId': c.group, 'pom.version': c.version, version: c.version });
            const management = block(xml, 'dependencyManagement');
            const managed = new Map(parent ? parent.managed : []);
            for (const d of readDependencies(management, props)) {
                if (d.scope === 'import') {
                    const bom = await readPom(home, d, log);
                    if (bom) for (const [name, v] of bom.managed) if (!managed.has(name)) managed.set(name, v);
                } else managed.set(`${d.group}:${d.artifact}`, d.version);
            }
            const own = xml.replace(/<dependencyManagement>[\s\S]*?<\/dependencyManagement>/, '').replace(/<build>[\s\S]*?<\/build>/, '').replace(/<profiles>[\s\S]*?<\/profiles>/, '');
            const dependencies = [...(parent ? parent.dependencies : []), ...readDependencies(own, props)];
            return { packaging: tagText(own.replace(/<parent>[\s\S]*?<\/parent>/, ''), 'packaging') || 'jar', dependencies, managed, props };
        })();
        poms.set(k, job);
        job.catch(() => poms.delete(k));
    }
    return poms.get(k);
}

/** roots: ["group:artifact:version"]. Returns [{ group, artifact, version, type }], the nearest first. skip(group, artifact): leaves something out. */
async function resolve(home, roots, log, skip = () => false) {
    const versions = new Map();
    const start = roots.map((r) => {
        const [group, artifact, version, extra] = r.split('@')[0].split(':');
        if (!group || !artifact || !version || extra || !/^[\w.+-]+$/.test(group + artifact + version)) throw new LibraryError(`"${r}" is not a library name. Write it like androidx.cardview:cardview:1.0.0`);
        return { group, artifact, version, exclusions: [] };
    });
    const raise = (name, v) => { if (v && (!versions.has(name) || compareVersions(v, versions.get(name)) > 0)) { versions.set(name, v); return true; } return false; };
    for (const r of start) raise(`${r.group}:${r.artifact}`, r.version);
    for (let round = 0; round < 60; round++) {
        let changed = false;
        const found = new Map();
        const limits = [];
        let level = start.map(r => ({ ...r, excluded: new Set() }));
        while (level.length) {
            const poms = await Promise.all(level.map(d => readPom(home, { ...d, version: versions.get(`${d.group}:${d.artifact}`) }, log)));
            const next = [];
            level.forEach((d, i) => {
                const name = `${d.group}:${d.artifact}`;
                const pom = poms[i];
                const version = versions.get(name);
                if (!pom) throw new LibraryError(`Library not found: ${name}:${version}`);
                if (found.has(name)) return;
                found.set(name, { group: d.group, artifact: d.artifact, version, packaging: pom.packaging, type: d.type || '' });
                limits.push(pom.managed);
                for (const x of pom.dependencies) {
                    if (x.optional || x.classifier || !['', 'compile', 'runtime'].includes(x.scope) || skip(x.group, x.artifact)) continue;
                    const n = `${x.group}:${x.artifact}`;
                    if (d.excluded.has(n) || d.excluded.has(x.group + ':*') || d.excluded.has('*:*')) continue;
                    const v = x.version || pom.managed.get(n) || versions.get(n);
                    if (!v) throw new LibraryError(`No version for ${n}, which ${name} needs`);
                    if (raise(n, v)) changed = true;
                    if (!found.has(n)) next.push({ ...x, excluded: new Set([...d.excluded, ...x.exclusions]) });
                }
            });
            level = next.filter((d, i) => !found.has(`${d.group}:${d.artifact}`) && next.findIndex(o => o.group === d.group && o.artifact === d.artifact) === i);
        }
        // Version lists of the used libraries keep families together (all of androidx.lifecycle, for example).
        for (const managed of limits) for (const [n, v] of managed) if (found.has(n) && raise(n, plainVersion(v))) changed = true;
        const kotlin = [...found.values()].filter(f => f.group === 'org.jetbrains.kotlin' && /^kotlin-stdlib/.test(f.artifact));
        for (const f of kotlin) for (const g of kotlin) if (raise(`${f.group}:${f.artifact}`, g.version)) changed = true;
        if (!changed) return [...found.values()];
    }
    throw new LibraryError('The versions of the libraries do not fit together: ' + roots.join(', '));
}

async function parallel(items, limit, work) {
    const out = [];
    let next = 0;
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => { while (next < items.length) { const i = next++; out[i] = await work(items[i], i); } }));
    return out;
}

/** Downloads the .aar or .jar of every library. Returns [{ name, file, type }]. */
async function download(home, artifacts, log) {
    const files = await parallel(artifacts, 6, async (a) => {
        const first = a.type === 'aar' || a.packaging === 'aar' ? 'aar' : a.packaging === 'pom' ? '' : 'jar';
        for (const ext of [first, first === 'jar' ? 'aar' : 'jar']) {
            const file = ext && await fetchFile(home, a, ext, log);
            if (file) return { name: `${a.group}:${a.artifact}:${a.version}`, file, type: ext };
        }
        if (a.packaging === 'pom') return null;
        // Libraries for several platforms publish an empty head that only points to the Android one.
        if (artifacts.some(o => o.group === a.group && o.artifact.startsWith(a.artifact + '-'))) return null;
        throw new LibraryError(`Library not found: ${a.group}:${a.artifact}:${a.version}`);
    });
    return files.filter(Boolean);
}

/* ---------- unpacking ---------- */
const sha = (s) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 16);

/** Unpacks one library once. Returns { name, dir, jars, pkg, manifest, res, assets, jni, symbols }. */
function open(home, lib) {
    const local = lib.name.startsWith('local:');
    const dir = path.join(home, 'libs', 'open', local ? 'local-' + sha(lib.name) : lib.name.replace(/:/g, '_'));
    if (!fs.existsSync(dir)) {
        const tmp = fs.mkdtempSync(path.join(home, 'libs', 'open-'));
        if (lib.type === 'aar') extract(lib.file, tmp);
        else fs.copyFileSync(lib.file, path.join(tmp, 'classes.jar'));
        fs.mkdirSync(path.dirname(dir), { recursive: true });
        try { fs.renameSync(tmp, dir); } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); if (!fs.existsSync(dir)) throw e; }
    }
    const at = (n) => (fs.existsSync(path.join(dir, n)) ? path.join(dir, n) : '');
    const more = at('libs') ? fs.readdirSync(at('libs')).filter(f => f.endsWith('.jar')).map(f => path.join(dir, 'libs', f)) : [];
    const manifest = at('AndroidManifest.xml') ? fs.readFileSync(at('AndroidManifest.xml'), 'utf8') : '';
    const meta = at('META-INF/com/android/build/gradle/aar-metadata.properties');
    const minCompile = meta ? Number((/minCompileSdk=(\d+)/.exec(fs.readFileSync(meta, 'utf8')) || [])[1]) || 0 : 0;
    const hasRes = at('res') && fs.readdirSync(at('res')).length > 0;
    return {
        name: lib.name, dir, jars: [at('classes.jar'), ...more].filter(Boolean), manifest, pkg: (parse(manifest) || { attrs: {} }).attrs.package || '',
        res: hasRes ? at('res') : '', assets: at('assets'), jni: at('jni'), symbols: at('R.txt'), minSdk: sdkLevels(manifest).min, minCompile
    };
}

/* ---------- one prepared set ---------- */

/** R classes of the libraries themselves: their code reads its ids from there. */
function writeLibraryR(libs, allSymbols, dir) {
    const values = new Map();
    for (const line of allSymbols.split(/\r?\n/)) {
        const m = /^(int(?:\[\])?) (\w+) (\S+) (.+)$/.exec(line);
        if (m) values.set(`${m[2]} ${m[3]}`, `${m[1]} ${m[3]} = ${m[4]}`);
    }
    const byPkg = new Map();
    for (const lib of libs) {
        if (!lib.pkg || !lib.symbols) continue;
        const types = byPkg.get(lib.pkg) || new Map();
        byPkg.set(lib.pkg, types);
        for (const line of fs.readFileSync(lib.symbols, 'utf8').split(/\r?\n/)) {
            const m = /^int(?:\[\])? (\w+) (\S+) /.exec(line);
            const value = m && values.get(`${m[1]} ${m[2]}`);
            if (!value) continue;
            if (!types.has(m[1])) types.set(m[1], new Set());
            types.get(m[1]).add(value);
        }
    }
    const files = [];
    for (const [pkg, types] of byPkg) {
        if (!types.size) continue;
        const file = path.join(dir, ...pkg.split('.'), 'R.java');
        const body = [...types].map(([t, set]) => `  public static final class ${t} {\n${[...set].map(v => `    public static final ${v};`).join('\n')}\n  }`).join('\n');
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, `package ${pkg};\npublic final class R {\n${body}\n}\n`);
        files.push(file);
    }
    return files;
}

const setKey = (names, tc, minSdk) => sha(JSON.stringify(['v1', names, tc.sdk.platformName, tc.sdk.buildToolsVersion, minSdk]));
const listFile = (home, roots) => path.join(home, 'libs', 'sets', `list-${sha(JSON.stringify(roots))}.json`);

/** Jars and AARs the user put into libs/ of the project. */
function localLibs(rootDir) {
    const dir = path.join(rootDir, 'libs');
    if (!fs.existsSync(dir)) return [];
    return fs.readdirSync(dir).filter(f => /\.(jar|aar)$/i.test(f)).sort().map((f) => {
        const file = path.join(dir, f);
        return { name: `local:${f}:${sha(fs.readFileSync(file))}`, file, type: path.extname(f).slice(1).toLowerCase() };
    });
}

const readSet = (dir) => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'set.json'), 'utf8')); } catch (_) { return null; } };

/** The prepared set without any work, or null when prepare() has to run first. */
function prepared({ roots, rootDir, minSdk, tc }) {
    const home = labHome();
    let names = [];
    if (roots.length) { try { names = JSON.parse(fs.readFileSync(listFile(home, roots), 'utf8')).map(l => l.name); } catch (_) { return null; } }
    names = [...localLibs(rootDir).map(l => l.name), ...names];
    return names.length ? readSet(path.join(home, 'libs', 'sets', setKey(names, tc, minSdk))) : null;
}

const running = new Map();
/**
 * run(cmd, args) starts a tool. Returns { key, dir, libs, jars, rJar, ids, dex } or null when the project uses no library.
 */
async function prepare(options) {
    const { roots, rootDir, minSdk, tc, run, log = () => {} } = options;
    const home = labHome();
    fs.mkdirSync(path.join(home, 'libs', 'sets'), { recursive: true });
    const locals = localLibs(rootDir);
    if (!roots.length && !locals.length) return null;
    let remote = [];
    if (roots.length) {
        const file = listFile(home, roots);
        try { remote = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { remote = []; }
        if (!remote.length || !remote.every(l => fs.existsSync(l.file))) {
            log(`Looking up libraries: ${roots.join(', ')}`);
            remote = await download(home, await resolve(home, roots, log), log);
            fs.writeFileSync(file, JSON.stringify(remote));
        }
    }
    const files = [...locals, ...remote];
    const key = setKey(files.map(l => l.name), tc, minSdk);
    const dir = path.join(home, 'libs', 'sets', key);
    const ready = readSet(dir);
    if (ready) return ready;
    if (!running.has(key)) running.set(key, build({ home, dir, key, files, minSdk, tc, run, log }).finally(() => running.delete(key)));
    return running.get(key);
}

async function must(label, promise) {
    const r = await promise;
    if (!r.ok) throw new LibraryError(`${label}: ${(r.stderr || r.stdout || r.message).trim().slice(0, 6000)}`);
    return r;
}

async function build({ home, dir, key, files, minSdk, tc, run, log }) {
    const started = Date.now();
    log(`Preparing ${files.length} libraries (only the first time) ...`);
    const libs = files.map(f => open(home, f));
    for (const l of libs) {
        if (l.minCompile > tc.sdk.targetApi) throw new LibraryError(`${l.name} needs Android platform ${l.minCompile}, but ${tc.sdk.platformName} is the newest one installed. Install platforms;android-${l.minCompile} or use an older version of the library.`);
        if (l.minSdk > minSdk) throw new LibraryError(`${l.name} works from Android API ${l.minSdk}, but this app starts at API ${minSdk}. Raise minSdkVersion to ${l.minSdk}.`);
    }
    // Finished under a temporary name, so a cancelled build never leaves half a set behind.
    const tmp = fs.mkdtempSync(path.join(home, 'libs', 'set-'));
    try {
        const withRes = libs.filter(l => l.res);
        await parallel(withRes, 4, async (l) => {
            l.flat = path.join(l.dir, `res-${tc.sdk.buildToolsVersion}.zip`);
            if (fs.existsSync(l.flat)) return;
            const out = `${l.flat}.${process.pid}.zip`;
            await must('aapt2 ' + l.name, run(tc.sdk.aapt2, ['compile', '--dir', l.res, '-o', out]));
            fs.renameSync(out, l.flat);
        });
        // The nearest library comes last on the command line: its resources win.
        const flats = withRes.map(l => l.flat).reverse();
        const ids = path.join(tmp, 'ids.txt');
        const jarFiles = libs.flatMap(l => l.jars);
        const program = [...jarFiles];
        let rJar = '';
        if (flats.length) {
            const manifest = path.join(tmp, 'AndroidManifest.xml');
            fs.writeFileSync(manifest, '<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="lab.libraries"/>');
            await must('aapt2 link', run(tc.sdk.aapt2, ['link', '-o', path.join(tmp, 'base.apk'), '-I', tc.sdk.androidJar, '--manifest', manifest, '--auto-add-overlay', '--min-sdk-version', String(minSdk), '--target-sdk-version', String(tc.sdk.targetApi),
                '--emit-ids', ids, '--output-text-symbols', path.join(tmp, 'R.txt'), ...flats.flatMap(f => ['-R', f])]));
            const src = path.join(tmp, 'r-src');
            const sources = writeLibraryR(libs, fs.readFileSync(path.join(tmp, 'R.txt'), 'utf8'), src);
            if (sources.length) {
                const classes = path.join(tmp, 'r-classes');
                fs.mkdirSync(classes);
                await must('javac R', run(tc.jdk.javac, ['-encoding', 'UTF-8', '-source', '11', '-target', '11', '-Xlint:-options', '-nowarn', '-proc:none', '-cp', tc.sdk.androidJar, '-d', classes, ...sources]));
                rJar = path.join(tmp, 'r.jar');
                jarFolder(classes, rJar);
                program.push(rJar);
            }
        }
        log(`Converting ${jarFiles.length} library files to .dex ...`);
        const dexDir = path.join(tmp, 'dex');
        fs.mkdirSync(dexDir);
        if (program.length) await must('d8', run(tc.jdk.java, ['-cp', tc.sdk.d8Jar, 'com.android.tools.r8.D8', '--min-api', String(minSdk), '--lib', tc.sdk.androidJar, '--output', dexDir, ...program], { maxBuffer: 64 * 1024 * 1024 }));
        // Files that are not classes (service lists, for example) belong into the app as well.
        const extras = new Map();
        for (const jar of jarFiles) {
            for (const e of readZip(jar)) {
                if (/\.(class|kotlin_module|kotlin_metadata|version)$|^META-INF\/(?!services\/)|^(?:LICENSE|NOTICE|DebugProbesKt)|\.pro$/.test(e.name)) continue;
                const data = unpack(e);
                extras.set(e.name, e.name.startsWith('META-INF/services/') && extras.has(e.name) ? Buffer.concat([extras.get(e.name), Buffer.from('\n'), data]) : data);
            }
        }
        writeZip(path.join(tmp, 'extras.zip'), [...extras].map(([n, d]) => entry(n, d)));
        for (const f of ['r-src', 'r-classes', 'base.apk', 'AndroidManifest.xml']) fs.rmSync(path.join(tmp, f), { recursive: true, force: true });
        const here = (p) => p && path.join(dir, path.basename(p));
        const set = {
            key, dir, names: libs.map(l => l.name), jars: [...jarFiles, ...(rJar ? [here(rJar)] : [])], ids: flats.length ? here(ids) : '', flats,
            dex: fs.readdirSync(dexDir).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map(f => path.join(dir, 'dex', f)), extras: path.join(dir, 'extras.zip'),
            assets: libs.map(l => l.assets).filter(Boolean), jni: libs.map(l => l.jni).filter(Boolean),
            manifests: libs.filter(l => l.manifest).map(l => ({ pkg: l.pkg, file: path.join(l.dir, 'AndroidManifest.xml') }))
        };
        fs.writeFileSync(path.join(tmp, 'set.json'), JSON.stringify(set, null, 1));
        try { fs.renameSync(tmp, dir); } catch (e) { if (!readSet(dir)) throw e; }
        log(`Libraries are ready (${((Date.now() - started) / 1000).toFixed(1)} s)`);
        return readSet(dir);
    } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

/** Jars for the annotation processors of a project. */
async function processorJars(coords, log = () => {}) {
    if (!coords.length) return [];
    const home = labHome();
    fs.mkdirSync(path.join(home, 'libs', 'sets'), { recursive: true });
    const file = listFile(home, ['processors', ...coords]);
    let found = [];
    try { found = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { /* first use */ }
    if (!found.length || !found.every(l => fs.existsSync(l.file))) {
        found = await download(home, await resolve(home, coords, log), log);
        fs.writeFileSync(file, JSON.stringify(found));
    }
    return found.flatMap(f => (f.type === 'jar' ? [f.file] : open(home, f).jars));
}

/* ---------- the virtual phone ---------- */

/** AndroidX groups that work on the virtual phone as they are; it has its own classes for the others it supports. */
const PHONE_RUNS = /^androidx\.(?:room|sqlite|collection|arch\.core|concurrent|tracing|exifinterface|documentfile|palette)$/;
const PHONE_HAS = /^androidx\.(?:activity|annotation|appcompat|cardview|constraintlayout|coordinatorlayout|core|cursoradapter|customview|drawerlayout|fragment|gridlayout|interpolator|lifecycle|loader|localbroadcastmanager|recyclerview|savedstate|startup|swiperefreshlayout|vectordrawable|versionedparcelable|viewpager2?|profileinstaller|emoji2)$/;
const notForPhone = (group) => EXCLUSIVE.test(group) && !PHONE_RUNS.test(group) && group !== 'com.android.volley' && group !== 'com.google.android.flexbox';
/** True for libraries that need parts of Android only a phone or an emulator has, Google Play services for example. */
const needsDevice = (coord) => notForPhone(coord.split(':')[0]) && !PHONE_HAS.test(coord.split(':')[0]) && !/^com\.google\.android\.material:/.test(coord);

/**
 * The libraries of a project for the virtual phone: { key, jars, libs: [{ pkg, res, symbols }], left }, or null when it needs none.
 * left: names of libraries that only work on a device.
 */
async function forPhone({ roots, dirs = [], log = () => {} }) {
    const home = labHome();
    const own = roots.filter(r => !notForPhone(r.split(':')[0]));
    // Its classes are part of most AndroidX libraries that are left out below.
    if (own.length && !own.some(r => r.startsWith('androidx.collection:'))) own.push('androidx.collection:collection:1.1.0');
    const left = roots.filter(needsDevice);
    const locals = dirs.flatMap(localLibs);
    if (!own.length && !locals.length) return left.length ? { key: '', jars: [], libs: [], left } : null;
    fs.mkdirSync(path.join(home, 'libs', 'sets'), { recursive: true });
    let remote = [];
    if (own.length) {
        const file = listFile(home, ['phone', ...own]);
        try { remote = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { /* first use */ }
        if (!remote.length || !remote.every(l => fs.existsSync(l.file))) {
            log(`Looking up libraries: ${own.join(', ')}`);
            remote = await download(home, await resolve(home, own, log, notForPhone), log);
            fs.writeFileSync(file, JSON.stringify(remote));
        }
    }
    const all = [...locals, ...remote];
    const opened = all.map(l => open(home, l));
    return { key: sha(all.map(l => l.name).join()), jars: opened.flatMap(l => l.jars), libs: opened.filter(l => l.pkg && (l.res || l.symbols)).map(({ pkg, res, symbols }) => ({ pkg, res, symbols })), manifests: opened.filter(l => l.manifest).map(l => ({ pkg: l.pkg, text: l.manifest })), left };
}

/** Packs a folder of classes into a jar: thousands of single files do not fit on a command line. */
function jarFolder(dir, file) {
    const list = [];
    const visit = (d, prefix) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.isDirectory()) visit(path.join(d, e.name), prefix + e.name + '/'); else list.push(entry(prefix + e.name, fs.readFileSync(path.join(d, e.name)), true)); } };
    visit(dir, '');
    writeZip(file, list);
    return list.length;
}

module.exports = { wanted, resolve, forPhone, needsDevice, get, repositories, prepare, prepared, processorJars, localLibs, labHome, jarFolder, compareVersions, themesOf, LibraryError, KNOWN, PROCESSORS };
