'use strict';
/*
 * Project Studio HTTP API. Everything is local: the server only listens on
 * 127.0.0.1 and server.js rejects cross-origin and non-JSON requests before
 * they reach this module.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const lib = require('./libDir');
const { locateToolchain } = require(path.join(lib, 'sdkLocator'));
const pm = require(path.join(lib, 'projectManager'));
const { generateLayoutXml } = require(path.join(lib, 'xmlLayout'));
const { buildProjectApk, wantedLibraries, preparedLibraries, prepareLibraries, libsRoot } = require(path.join(lib, 'apkBuilder'));
const adb = require(path.join(lib, 'adbManager'));
const { buildResources } = require('./resources');
const { manifestInfo } = require('./manifestInfo');
const { generate } = require('./annotations');
const androidLibs = require(path.join(lib, 'androidLibs'));
const catalog = require(path.join(lib, 'libraryCatalog'));
const templates = require('./templates');
const { asciiPath } = require('./asciiPath');
const databases = require('./databases');

const TEXT_EXT = new Set(['.java', '.kt', '.xml', '.json', '.gradle', '.kts', '.properties', '.md', '.txt', '.pro', '.gitignore', '.html', '.css', '.js', '.csv', '.sql']);
const IMAGE_EXT = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml' };
const SKIP_DIRS = new Set(['build', '.git', '.gradle', '.idea', 'node_modules', '.mobil-lab', '.cxx']);
const MAX_TEXT = 1024 * 1024;
const MAX_FILES = 3000;
const HISTORY_LIMIT = 40;

const sha = (s) => crypto.createHash('sha1').update(s).digest('hex');
const lf = (s) => s.replace(/\r\n/g, '\n');
const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch (_) { return false; } };
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch (_) { return false; } };

class ApiError extends Error {
    constructor(message, extra = {}, status = 400) { super(message); this.extra = extra; this.status = status; }
}

/**
 * root: folder of the site. sdkBuildDir: compiled Android compatibility SDK. prepareSdk: compiles it on first use.
 * projectsDir, cacheRoot and toolchain() -> { jdkPath, androidSdkPath } are set by the VS Code extension.
 * fetchLibraries: download the libraries of a project while it is edited, not only for an APK.
 */
function createStudioApi({ root, sdkBuildDir, loadExamples, projectsDir = path.join(root, 'projeler'), cacheRoot = path.join(root, '.cache', 'studio'), toolchain = () => ({}), prepareSdk = async () => {}, fetchLibraries = false }) {
    fs.mkdirSync(cacheRoot, { recursive: true });
    const toolPath = (p) => (p.startsWith(root + path.sep) ? path.join(asciiPath(root), path.relative(root, p)) : asciiPath(p));
    const cacheDir = toolPath(cacheRoot);
    const recentsFile = path.join(cacheDir, 'recent.json');

    let tc = locateToolchain(toolchain());
    let lang = null;
    let shimReady = null;
    let sdkReady = null;
    const known = new Map();      // project id -> { dir, own }
    const sessions = new Map();   // project id -> { session, debug, waiting }
    const debugSetup = new Map(); // project id -> breakpoints and exception mode for the next debug run
    const streams = new Map();    // project id -> Set<res>
    const watchers = new Map();   // project id -> { watcher, timer, paths }
    const logcats = new Map();    // project id -> { stop }
    const building = new Set();
    const sdkClasses = () => toolPath(sdkBuildDir);
    const ensureSdk = () => { if (!sdkReady) sdkReady = prepareSdk(tc).catch((e) => { sdkReady = null; throw e; }); return sdkReady; };

    /* ---------- projects ---------- */
    const readRecents = () => { try { return JSON.parse(fs.readFileSync(recentsFile, 'utf8')); } catch (_) { return []; } };
    const writeRecents = (list) => fs.writeFileSync(recentsFile, JSON.stringify(list.slice(0, 30), null, 2), 'utf8');
    const projectId = (dir) => sha(path.resolve(dir).toLowerCase()).slice(0, 12);

    function listProjects() {
        const dirs = new Map();
        if (isDir(projectsDir)) {
            for (const e of fs.readdirSync(projectsDir, { withFileTypes: true })) {
                if (e.isDirectory()) dirs.set(projectId(path.join(projectsDir, e.name)), { dir: path.join(projectsDir, e.name), own: true });
            }
        }
        const recents = readRecents();
        for (const r of recents) if (isDir(r.dir) && !dirs.has(projectId(r.dir))) dirs.set(projectId(r.dir), { dir: r.dir, own: false });
        const opened = new Map(recents.map(r => [projectId(r.dir), r.opened || 0]));
        const out = [];
        for (const [id, { dir, own }] of dirs) {
            let info;
            try { info = detect(dir); } catch (_) { continue; }
            if (!info) continue;
            known.set(id, { dir, own });
            out.push({ id, own, dir, name: info.appName, packageName: info.packageName, kind: info.kind, hasApk: info.hasApk, opened: opened.get(id) || fs.statSync(dir).mtimeMs });
        }
        return out.sort((a, b) => b.opened - a.opened);
    }

    /** detectAndroidProject climbs to parent folders; only accept a match at exactly this folder. */
    function detect(dir) {
        const info = pm.detectAndroidProject(dir);
        return info && path.resolve(info.rootDir) === path.resolve(dir) ? info : null;
    }

    function getProject(id) {
        if (!known.has(id) || !isDir(known.get(id).dir)) { known.delete(id); listProjects(); }
        const p = known.get(id);
        const info = p && detect(p.dir);
        if (!info) throw new ApiError('project-not-found', {}, 404);
        return { ...info, id, own: p.own };
    }

    function touch(dir) {
        const list = readRecents().filter(r => path.resolve(r.dir) !== path.resolve(dir));
        list.unshift({ dir: path.resolve(dir), opened: Date.now() });
        writeRecents(list);
    }

    function resolveIn(project, rel, { mustExist = false } = {}) {
        const clean = String(rel || '').replace(/\\/g, '/');
        if (!clean || clean.includes('\0') || path.isAbsolute(clean) || /^[A-Za-z]:/.test(clean)) throw new ApiError('bad-path');
        const parts = clean.split('/');
        if (parts.some(s => s === '..' || s === '.' || s === '' || /[<>:"|?*]/.test(s) || /[ .]$/.test(s)) || parts[0] === '.git') throw new ApiError('bad-path');
        const full = path.join(project.rootDir, ...parts);
        // A link inside the project must not lead writes outside of it.
        let probe = full;
        while (!fs.existsSync(probe)) probe = path.dirname(probe);
        const realRoot = fs.realpathSync(project.rootDir);
        const real = fs.realpathSync(probe);
        if (real !== realRoot && !real.startsWith(realRoot + path.sep)) throw new ApiError('bad-path');
        if (mustExist && !fs.existsSync(full)) throw new ApiError('file-not-found', { path: clean }, 404);
        return { full, rel: clean };
    }

    function scan(project) {
        const files = [];
        const dirs = [];
        const visit = (dir, prefix) => {
            const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
            for (const e of entries) {
                if (files.length >= MAX_FILES) return;
                const rel = prefix + e.name;
                const full = path.join(dir, e.name);
                if (e.isDirectory()) {
                    if (SKIP_DIRS.has(e.name)) continue;
                    dirs.push(rel);
                    visit(full, rel + '/');
                } else if (e.isFile()) {
                    const st = fs.statSync(full);
                    const ext = path.extname(e.name).toLowerCase() || (e.name.startsWith('.') ? e.name : '');
                    const isText = TEXT_EXT.has(ext) && st.size <= MAX_TEXT;
                    const raw = isText ? fs.readFileSync(full, 'utf8') : null;
                    // Offsets are counted with single line feeds everywhere; write() puts CRLF back.
                    files.push({ path: rel, size: st.size, text: raw && lf(raw), hash: raw == null ? null : sha(raw), image: Boolean(IMAGE_EXT[ext]) });
                }
            }
        };
        visit(project.rootDir, '');
        return { files, dirs, truncated: files.length >= MAX_FILES };
    }

    const relPrefix = (project, dir) => path.relative(project.rootDir, dir).split(path.sep).join('/') + '/';

    function describe(project) {
        return {
            id: project.id, name: project.appName, packageName: project.packageName, kind: project.kind, own: project.own,
            dir: project.rootDir, minSdk: project.minSdk, targetSdk: project.targetSdk,
            launcherActivity: project.launcherActivity, activities: project.activities,
            resPrefix: relPrefix(project, project.resDir), srcPrefix: relPrefix(project, project.srcDir),
            manifest: path.relative(project.rootDir, project.manifestPath).split(path.sep).join('/'),
            hasApk: isFile(project.apkPath), apkSize: isFile(project.apkPath) ? fs.statSync(project.apkPath).size : 0
        };
    }

    /* ---------- local history ---------- */
    const historyDir = (project, rel) => path.join(cacheDir, 'history', project.id, sha(rel.toLowerCase()).slice(0, 16));
    function remember(project, rel, text) {
        const dir = historyDir(project, rel);
        fs.mkdirSync(dir, { recursive: true });
        const list = fs.readdirSync(dir).filter(f => f.endsWith('.txt')).sort();
        const last = list[list.length - 1];
        if (last && fs.readFileSync(path.join(dir, last), 'utf8') === text) return;
        fs.writeFileSync(path.join(dir, `${Date.now()}.txt`), text, 'utf8');
        for (const old of list.slice(0, Math.max(0, list.length + 1 - HISTORY_LIMIT))) fs.unlinkSync(path.join(dir, old));
    }
    function trash(project, full, rel) {
        const dest = path.join(cacheDir, 'trash', project.id, String(Date.now()), ...rel.split('/'));
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.cpSync(full, dest, { recursive: true });
        fs.rmSync(full, { recursive: true });
    }

    /* ---------- event stream ---------- */
    function emit(id, type, data) {
        const set = streams.get(id);
        if (!set) return;
        const msg = `data: ${JSON.stringify({ type, ...data })}\n\n`;
        for (const res of set) res.write(msg);
    }
    function openStream(req, res, id) {
        getProject(id);
        res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
        res.write(': ok\n\n');
        const leave = join(id, res);
        const ping = setInterval(() => res.write(': ping\n\n'), 25000);
        req.on('close', () => { clearInterval(ping); leave(); });
    }
    /** For code in the same process: onMessage(object) gets what a browser gets. Returns a function that stops it. */
    const subscribe = (id, onMessage) => join(id, { write: (s) => onMessage(JSON.parse(s.slice(6))), end() {} });
    function join(id, out) {
        const project = getProject(id);
        if (!streams.has(id)) streams.set(id, new Set());
        streams.get(id).add(out);
        watch(project);
        return () => {
            const set = streams.get(id);
            if (set) set.delete(out);
            // A page reload reconnects quickly; only clean up when nobody came back.
            setTimeout(() => {
                if (streams.get(id) && streams.get(id).size === 0) {
                    streams.delete(id);
                    stopSession(id);
                    stopLogcat(id);
                    const w = watchers.get(id);
                    if (w) { w.watcher.close(); watchers.delete(id); }
                }
            }, 8000).unref();
        };
    }
    function watch(project) {
        if (watchers.has(project.id)) return;
        try {
            const entry = { timer: null, paths: new Set() };
            entry.watcher = fs.watch(project.rootDir, { recursive: true }, (_ev, name) => {
                const rel = String(name || '').split(path.sep).join('/');
                if (rel.split('/').some(s => SKIP_DIRS.has(s))) return;
                entry.paths.add(rel);
                clearTimeout(entry.timer);
                entry.timer = setTimeout(() => {
                    emit(project.id, 'fs', { paths: [...entry.paths] });
                    entry.paths.clear();
                }, 250);
            });
            entry.watcher.on('error', () => { watchers.delete(project.id); });
            watchers.set(project.id, entry);
        } catch (_) { /* recursive watching is not supported everywhere; manual reload still works */ }
    }

    /* ---------- Java language engine ---------- */
    function ensureShim() {
        if (shimReady) return shimReady;
        const out = path.join(cacheDir, 'shim');
        const srcs = templates.shimSources();
        shimReady = new Promise((resolve) => {
            if (!tc.sdk.androidJar) return resolve('');
            const stamp = path.join(out, 'stamp.txt');
            const want = sha(tc.sdk.androidJar + srcs.map(f => fs.readFileSync(f, 'utf8')).join(''));
            if (isFile(stamp) && fs.readFileSync(stamp, 'utf8') === want) return resolve(out);
            fs.mkdirSync(out, { recursive: true });
            execFile(tc.jdk.javac, ['-encoding', 'UTF-8', '-source', '11', '-target', '11', '-Xlint:-options', '-cp', tc.sdk.androidJar, '-d', out, ...srcs],
                { windowsHide: true }, (err, _o, stderr) => {
                    if (err) { console.error('[Studio] shim: ' + stderr); return resolve(''); }
                    fs.writeFileSync(stamp, want);
                    resolve(out);
                });
        });
        return shimReady;
    }
    async function getLang() {
        if (lang) return lang;
        if (!tc.jdk.found) throw new ApiError('jdk-missing');
        await ensureSdk();
        const shim = await ensureShim();
        if (lang) return lang;
        const { LangClient } = require('./langClient');
        const sim = [sdkClasses()];
        const jar = tc.sdk.androidJar;
        lang = new LangClient({
            java: tc.jdk.java, javac: tc.jdk.javac, cacheDir: path.join(cacheDir, 'lang'),
            classpaths: { android: jar ? [jar, shim].filter(Boolean) : sim, gradle: jar ? [jar, ...sim] : sim, sim }
        });
        return lang;
    }

    /**
     * The classes the code of a project may use. Real libraries as soon as they are on this computer; until then
     * the classes of the virtual phone stand in for them.
     */
    const fetching = new Map(); // project id -> { key, timer, start, work, failed }
    const lastSet = new Map(); // project id -> its libraries before the change that is being prepared
    function classpathOf(engine, project, files) {
        const plain = project.kind === 'gradle' ? 'gradle' : 'android';
        const want = wantedLibraries(project, files);
        if (!want.roots.length && !androidLibs.localLibs(libsRoot(project)).length) { cancelFetch(project.id); return plain; }
        if (!tc.canBuildApk) return 'gradle';
        const set = preparedLibraries(project, tc, want);
        if (set) {
            cancelFetch(project.id);
            lastSet.set(project.id, engine.addClasspath('libraries-' + set.key, [tc.sdk.androidJar, ...set.jars]));
            return lastSet.get(project.id);
        }
        fetchSoon(project, want);
        return lastSet.get(project.id) || (want.roots.length ? 'gradle' : plain);
    }
    function cancelFetch(id) { if (fetching.has(id)) { clearTimeout(fetching.get(id).timer); fetching.delete(id); } }
    /** Waits until the list of libraries stops changing: a half-typed import must not start a download. */
    function fetchSoon(project, want) {
        const key = JSON.stringify(want.roots);
        if (!fetchLibraries || (fetching.has(project.id) && fetching.get(project.id).key === key)) return;
        cancelFetch(project.id);
        const entry = { key };
        entry.start = async () => {
            clearTimeout(entry.timer);
            entry.failed = false;
            emit(project.id, 'libraries', { state: 'loading' });
            try {
                await prepareLibraries(project, tc, want, (line) => emit(project.id, 'build', { line }));
                emit(project.id, 'libraries', { state: 'ready' });
            } catch (e) { entry.failed = true; emit(project.id, 'libraries', { state: 'failed', error: e.message }); }
        };
        entry.timer = setTimeout(() => { entry.work = entry.start(); }, 2500);
        entry.timer.unref();
        fetching.set(project.id, entry);
    }
    /** Ends when the download for this project is over, also when it failed. */
    async function fetchNow(id) {
        const entry = fetching.get(id);
        if (!entry) return;
        if (!entry.work || entry.failed) entry.work = entry.start();
        await entry.work;
    }

    /** Disk state with the editor's unsaved buffers on top. */
    function snapshot(project, overlay = {}, libs = []) {
        const { files } = scan(project);
        const map = new Map(files.map(f => [f.path, f]));
        for (const [p, text] of Object.entries(overlay)) {
            if (typeof text !== 'string') continue;
            const f = map.get(p);
            if (f) f.text = text;
            else map.set(p, { path: p, text });
        }
        const all = [...map.values()];
        const resDir = relPrefix(project, project.resDir);
        const manifest = map.get(resDir.replace(/res\/$/, 'AndroidManifest.xml'));
        const theme = (/<application\b[^>]*\bandroid:theme\s*=\s*"@style\/([^"]+)"/.exec((manifest && manifest.text) || '') || [])[1] || '';
        const resources = buildResources(all, resDir, project.packageName, project.rootDir, libs, theme);
        const srcPrefix = relPrefix(project, project.srcDir);
        const java = all.filter(f => f.path.startsWith(srcPrefix) && f.path.endsWith('.java') && f.text != null).map(f => ({ path: f.path, text: f.text }));
        java.push({ path: srcPrefix + project.packageName.split('.').join('/') + '/R.java', text: resources.rSource });
        for (const r of resources.libSources) java.push({ path: `build/generated/${r.pkg.split('.').join('/')}/R.java`, text: r.text });
        return { all, java, resources };
    }

    /** The libraries of a project for the virtual phone, downloaded when they are used for the first time. */
    async function phoneLibraries(project, files) {
        const want = wantedLibraries(project, files);
        const say = (line) => { emit(project.id, 'build', { line }); emit(project.id, 'phone-libraries', { line }); };
        try {
            const found = await androidLibs.forPhone({ roots: want.roots, dirs: [project.rootDir, path.join(project.rootDir, 'app')], log: say });
            const processors = await androidLibs.processorJars(want.processors, say);
            return { key: '', jars: [], libs: [], left: [], ...found, processors };
        } catch (e) {
            if (e instanceof androidLibs.LibraryError) throw new ApiError('libraries', { detail: e.message });
            throw e;
        }
    }

    const LANG_OPS = new Set(['check', 'complete', 'hover', 'signature', 'definition', 'references', 'outline', 'imports']);
    async function langOp(body) {
        const op = String(body.op);
        const engine = await getLang();
        if (op === 'format') return engine.format({ text: String(body.text || '') });
        if (!LANG_OPS.has(op)) throw new ApiError('bad-op');
        const project = getProject(body.id);
        const { java, all } = snapshot(project, body.overlay || {});
        const cp = classpathOf(engine, project, all);
        const generated = java[java.length - 1].path;
        const result = await engine[op]({ files: java, cp, path: body.path, offset: Number(body.offset) || 0, key: project.id + String(body.client || '') });
        if (op === 'check') result.diagnostics = result.diagnostics.filter(d => d.path !== generated);
        if (op === 'definition' && result && result.path === generated) {
            const text = java[java.length - 1].text;
            const before = text.slice(0, result.start);
            const type = (before.match(/static final class (\w+) \{/g) || ['']).pop().replace(/.*class (\w+).*/, '$1');
            return { resource: { type, name: text.slice(result.start, result.end) } };
        }
        if (op === 'references' && result) {
            const gen = result.items.some(i => i.path === generated);
            result.items = result.items.filter(i => i.path !== generated);
            if (gen) { result.canRename = false; result.resource = true; }
        }
        return result === undefined ? null : result;
    }

    /* ---------- virtual device ---------- */
    const prefsFile = (id) => path.join(cacheDir, 'prefs', id + '.json');
    function savePrefs(id, prefs) {
        fs.mkdirSync(path.dirname(prefsFile(id)), { recursive: true });
        fs.writeFileSync(prefsFile(id), JSON.stringify(prefs || {}), 'utf8');
    }
    /** Private storage of an app on the virtual phone: databases/, files/, cache/. */
    const dataDir = (id) => path.join(cacheDir, 'data', id);
    const dbDir = (id) => path.join(dataDir(id), 'databases');
    const dbStamps = new Map();
    /** Tells the windows when the app or a tool wrote to a database. */
    function checkData(id) {
        const now = databases.stamp(dbDir(id));
        if (now === (dbStamps.get(id) || '')) return;
        dbStamps.set(id, now);
        emit(id, 'data', {});
    }
    function loadPrefs(id) { try { return JSON.parse(fs.readFileSync(prefsFile(id), 'utf8')); } catch (_) { return {}; } }
    function stopSession(id) {
        const s = sessions.get(id);
        if (!s) return;
        sessions.delete(id);
        try { savePrefs(id, s.session.prefs); } catch (_) { /* cache only */ }
        checkData(id);
        const gone = s.session.stop();
        for (const wake of s.waiting.splice(0)) wake();
        return gone;
    }
    /** The next screen, or the current one with paused: true when the app stops at a breakpoint first. That screen then follows as an event. */
    async function nextScreen(id, entry, promise) {
        promise.then(() => checkData(id), () => {});
        if (!entry.debug) return { screen: await promise };
        const stopped = new Promise((resolve) => { if (entry.debug.paused) resolve(true); else entry.waiting.push(() => resolve(true)); });
        const first = await Promise.race([promise.then(() => false), stopped]);
        if (!first) return { screen: await promise };
        promise.then((screen) => { emit(id, 'screen', { screen }); if (!screen.alive && sessions.get(id) === entry) stopSession(id); }).catch(() => { /* stopped while it was paused */ });
        return { screen: entry.session.screen, paused: true };
    }
    /** The debugger of a run. Windows get every change as a "debug" event. */
    async function startDebugger(id, classesDir, files, waiting) {
        const { Debugger } = require('./debug/debugger');
        const debug = new Debugger({ classesDir, files, onState: (state) => { if (state.state !== 'running') for (const wake of waiting.splice(0)) wake(); emit(id, 'debug', state); } });
        const breakpoints = await debug.configure(debugSetup.get(id) || {});
        emit(id, 'debug', { state: 'running' });
        emit(id, 'debug', { state: 'breakpoints', breakpoints });
        return debug;
    }
    async function debugOp(b) {
        const { id } = getProject(b.id);
        const { debug } = sessions.get(id) || {};
        if (b.op === 'breakpoints') {
            const list = Array.isArray(b.breakpoints) ? b.breakpoints : [];
            const setup = {
                breakpoints: list.map(x => ({ id: String(x.id), path: String(x.path), line: Number(x.line) || 0, condition: String(x.condition || '').trim() })),
                exceptions: ['uncaught', 'all'].includes(b.exceptions) ? b.exceptions : 'none', muted: Boolean(b.muted), lang: b.lang === 'en' ? 'en' : 'tr'
            };
            debugSetup.set(id, setup);
            if (!debug) return { breakpoints: null };
            const breakpoints = await debug.configure(setup);
            emit(id, 'debug', { state: 'breakpoints', breakpoints });
            return { breakpoints };
        }
        if (!debug) throw new ApiError('not-debugging');
        const frame = Number(b.frame) || 0;
        try {
            switch (b.op) {
            case 'resume': case 'over': case 'into': case 'out': case 'pause': case 'runTo': await debug.command(b.op, { path: b.path, line: Number(b.line) }); return {};
            case 'variables': return { items: await debug.variables(frame) };
            case 'children': return await debug.children(Number(b.ref), Number(b.start) || 0);
            case 'evaluate': return { result: await debug.evaluate(frame, String(b.text)) };
            case 'assign': return { result: await debug.assign({ frame, ref: Number(b.ref) || 0, name: String(b.name), text: String(b.text) }) };
            default: throw new ApiError('bad-op');
            }
        } catch (e) {
            // The app may go on or end while a window still asks about the place where it was paused.
            if (e instanceof ApiError) throw e;
            if (e.message === 'no-code') throw new ApiError('no-code');
            throw debug.paused ? e : new ApiError('not-paused');
        }
    }

    async function run(body) {
        const project = getProject(body.id);
        const started = Date.now();
        stopSession(project.id);
        const engine = await getLang();
        const libs = await phoneLibraries(project, scan(project).files);
        const { java, resources, all } = snapshot(project, {}, libs.libs);
        const outDir = path.join(cacheDir, 'run', project.id);
        const hash = sha(JSON.stringify([libs.key, libs.processors, java]));
        const stamp = path.join(outDir, 'ok.txt');
        const classesDir = path.join(outDir, 'classes');
        let compiled = false;
        if (!(isFile(stamp) && fs.readFileSync(stamp, 'utf8') === hash)) {
            fs.rmSync(outDir, { recursive: true, force: true });
            fs.mkdirSync(classesDir, { recursive: true });
            const cp = libs.key ? engine.addClasspath('sim-' + libs.key, [sdkClasses(), ...libs.jars]) : 'sim';
            const made = libs.processors.length ? await generate({ javac: tc.jdk.javac, java, classpath: [sdkClasses(), ...libs.jars], processors: libs.processors, dir: outDir }) : { ok: true, files: [] };
            // Classes of a generator that failed are not complete.
            const res = await engine.compile({ files: made.ok ? [...java, ...made.files] : java, cp, outDir: classesDir });
            // Mistakes in the code itself come first; the generator often fails because of them.
            if (res.ok && !made.ok) return { ok: false, stage: 'compile', diagnostics: made.diagnostics.length ? made.diagnostics : [{ path: java[0].path, line: 1, col: 1, severity: 'error', message: made.text }], ms: Date.now() - started };
            if (!res.ok) {
                // Correct code can still use a library class the virtual phone does not have.
                let cp = classpathOf(engine, project, all);
                if (cp === 'gradle' && res.diagnostics.some(d => /does not exist|cannot find symbol/.test(d.message))) {
                    await fetchNow(project.id);
                    cp = classpathOf(engine, project, all);
                }
                const onlyOnDevice = cp.startsWith('libraries-') && !(await engine.check({ files: java, cp, key: project.id + 'run' })).diagnostics.some(d => d.severity === 'error');
                return { ok: false, stage: 'compile', diagnostics: res.diagnostics, onlyOnDevice, left: libs.left, ms: Date.now() - started };
            }
            fs.writeFileSync(stamp, hash);
            compiled = true;
        }
        const launcher = body.activity || project.launcherActivity;
        const { AppSession } = require('./appSession');
        const manifest = manifestInfo(project, (v) => (/^@string\//.test(v) ? (resources.spec.strings[v.slice(8)] || { value: v }).value : v), libs.manifests, launcher);
        const waiting = [];
        const debug = body.debug ? await startDebugger(project.id, classesDir, java, waiting) : null;
        const options = {
            debug, java: tc.jdk.java, sdkBuildDir: sdkClasses(), classesDir,
            // Last: Android classes the virtual phone does not have are found there, but only say "Stub!".
            libraries: [...libs.jars, tc.sdk.androidJar].filter(Boolean),
            prefs: loadPrefs(project.id), dataDir: dataDir(project.id),
            onEvent: (screen) => { emit(project.id, 'screen', { screen }); checkData(project.id); },
            spec: {
                ...manifest, packageName: project.packageName, appName: project.appName, launcherActivity: launcher,
                activities: [
                    ...project.activities.map(a => ({ fqName: a.fqName, label: activityLabel(project, a, resources), ...(manifest.activities || {})[a.fqName] })),
                    // Screens that come with a library.
                    ...Object.entries(manifest.activities || {}).filter(([name]) => !project.activities.some(a => a.fqName === name)).map(([fqName, a]) => ({ fqName, label: project.appName, ...a }))
                ],
                ...resources.spec,
                ...(body.display ? { display: { w: Number(body.display.w), h: Number(body.display.h) } } : {}),
                ...(isDir(path.join(project.resDir, '..', 'assets')) ? { assets: path.join(project.resDir, '..', 'assets') } : {})
            }
        };
        const session = new AppSession(options);
        const entry = { session, debug, waiting };
        const first = session.begin(options).then(() => session.first);
        if (!debug) await first;
        stopSession(project.id); // a second run may have started while this one was compiling
        sessions.set(project.id, entry);
        return { ok: true, ...(await nextScreen(project.id, entry, first)), compiled, ms: Date.now() - started };
    }
    function activityLabel(project, activity, resources) {
        const text = fs.readFileSync(project.manifestPath, 'utf8');
        const re = new RegExp(`<activity\\b[^>]*android:name\\s*=\\s*"${activity.name.replace(/[.$]/g, '\\$&')}"[^>]*>`);
        const m = (text.match(re) || [''])[0].match(/android:label\s*=\s*"([^"]*)"/);
        if (!m) return project.appName;
        const ref = /^@string\/(.+)$/.exec(m[1]);
        return ref ? (resources.spec.strings[ref[1]] || { value: m[1] }).value : m[1];
    }

    /* ---------- devices ---------- */
    async function requireDevice(serial) {
        const d = (await adb.listDevices(tc)).find(x => x.serial === serial);
        if (!d) throw new ApiError('device-not-found');
        if (d.state !== 'device') throw new ApiError('device-' + d.state);
        return d;
    }
    function stopLogcat(id) {
        const l = logcats.get(id);
        if (l) { logcats.delete(id); l.stop(); }
    }
    async function build(opened) {
        const project = { ...detect(toolPath(opened.rootDir)), id: opened.id };
        if (building.has(project.id)) throw new ApiError('build-running');
        building.add(project.id);
        try {
            project.extraJava = templates.shimSources();
            emit(project.id, 'build', { line: `${project.kind === 'gradle' ? 'Gradle' : 'Zero-Gradle'}: ${project.packageName}` });
            const res = await buildProjectApk(project, tc, (line) => emit(project.id, 'build', { line }));
            const rel = (p) => path.relative(project.rootDir, path.resolve(p)).split(path.sep).join('/');
            return {
                ok: res.ok, stage: res.stage, error: res.error || '', ms: res.durationMs, size: res.sizeBytes || 0,
                diagnostics: (res.compileErrors || []).map(e => ({ path: rel(e.filePath), line: e.line, col: 1, severity: e.severity, message: e.message })),
                resourceErrors: parseAaptErrors(res.error || '', rel)
            };
        } finally { building.delete(project.id); }
    }
    function parseAaptErrors(text, rel) {
        const out = [];
        for (const line of String(text).split(/\r?\n/)) {
            const m = /^(.+?\.xml):(?:(\d+):)?\s*error:\s*(.+)$/.exec(line.trim());
            if (m) out.push({ path: rel(m[1]), line: Number(m[2]) || 1, col: 1, severity: 'error', message: m[3] });
        }
        return out;
    }

    const DB_OPS = new Set(['list', 'rows', 'update', 'insert', 'remove', 'run']);
    /** Windows lets go of the files a moment after the app has ended. */
    async function clearData(id) {
        await fs.promises.rm(dataDir(id), { recursive: true, force: true, maxRetries: 10, retryDelay: 50 });
        checkData(id);
    }

    /* ---------- the "Libraries" window ---------- */
    async function withLibraries(work) {
        try { return await work(); } catch (e) {
            if (e instanceof androidLibs.LibraryError) throw new ApiError('library', { detail: e.message });
            throw e;
        }
    }
    /** What a project uses: own = written in the project, found = seen in its code and layouts. */
    function projectLibraries(id) {
        const p = getProject(id);
        const { file, dependencies, annotationProcessors } = catalog.declared(p);
        const row = (coord, more) => ({ coord, device: androidLibs.needsDevice(coord), ...more });
        const name = (c) => c.split(':').slice(0, 2).join(':');
        const own = [...dependencies.map(c => row(c)), ...annotationProcessors.map(c => row(c, { processor: true, device: false }))];
        const want = wantedLibraries(p);
        const found = [...want.roots.map(c => row(c)), ...want.processors.map(c => row(c, { processor: true, device: false }))].filter(f => !own.some(o => name(o.coord) === name(f.coord)));
        return { file, own, found };
    }

    /* ---------- POST actions ---------- */
    const actions = {
        state: async () => ({
            projects: listProjects(),
            templates: templates.list(),
            tools: {
                jdk: tc.jdk.found, jdkPath: tc.jdk.binDir, sdk: Boolean(tc.sdk.androidJar), platform: tc.sdk.platformName, api: tc.sdk.targetApi,
                buildTools: tc.sdk.buildToolsVersion, canBuild: tc.canBuildApk, adb: tc.canUseAdb, emulator: tc.canLaunchEmulator
            },
            projectsDir,
            lessons: loadExamples().length
        }),
        examples: async () => ({ examples: loadExamples().map(({ id, title, unit }) => ({ id, title, unit })) }),
        create: async (b, { parent = projectsDir } = {}) => {
            const appName = String(b.appName || '').trim().slice(0, 60);
            const packageName = String(b.packageName || '').trim();
            if (!appName) throw new ApiError('name-required');
            if (!/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(packageName) || packageName.split('.').some(templates.isJavaKeyword)) throw new ApiError('bad-package');
            const base = templates.slug(appName);
            let dir = path.join(parent, base);
            for (let i = 2; fs.existsSync(dir); i++) dir = path.join(parent, `${base}-${i}`);
            fs.mkdirSync(dir, { recursive: true });
            const opts = { appName, packageName, minSdk: Math.min(37, Math.max(21, Number(b.minSdk) || 24)), targetSdk: 35 };
            templates.create(dir, String(b.template || 'empty'), opts, { pm, generateLayoutXml, example: b.source ? { code: String(b.source.code || ''), widgets: Array.isArray(b.source.widgets) ? b.source.widgets : [], mode: b.source.mode, title: String(b.source.title || appName) } : b.exampleId ? loadExamples().find(e => e.id === b.exampleId) : null, lang: b.lang });
            touch(dir);
            // A deleted project with the same folder may have left its app data behind.
            savePrefs(projectId(dir), {});
            await clearData(projectId(dir));
            return { id: projectId(dir), dir };
        },
        open: async (b) => {
            const dir = path.resolve(String(b.dir || '').trim().replace(/^"|"$/g, ''));
            if (!isDir(dir)) throw new ApiError('folder-not-found');
            const info = pm.detectAndroidProject(dir);
            if (!info) throw new ApiError('not-android-project');
            touch(info.rootDir);
            return { id: projectId(info.rootDir) };
        },
        forget: async (b) => { const p = getProject(b.id); writeRecents(readRecents().filter(r => projectId(r.dir) !== p.id)); return {}; },
        trashProject: async (b) => {
            const p = getProject(b.id);
            if (!p.own) throw new ApiError('external-project');
            stopSession(p.id);
            const w = watchers.get(p.id);
            if (w) { w.watcher.close(); watchers.delete(p.id); }
            trash(p, p.rootDir, path.basename(p.rootDir));
            writeRecents(readRecents().filter(r => projectId(r.dir) !== p.id));
            return {};
        },
        load: async (b) => {
            const p = getProject(b.id);
            touch(p.rootDir);
            const { session, debug } = sessions.get(p.id) || {};
            const found = scan(p);
            // Lines of a debugged app belong to the text it was compiled from.
            const old = debug ? found.files.filter(f => debug.files.has(f.path) && debug.files.get(f.path) !== f.text).map(f => [f.path, debug.files.get(f.path)]) : [];
            return { project: describe(p), ...found, running: session ? session.screen : null, debug: debug ? debug.state : null, debugTexts: Object.fromEntries(old) };
        },
        write: async (b) => {
            const p = getProject(b.id);
            const { full, rel } = resolveIn(p, b.path);
            let text = lf(String(b.text));
            if (Buffer.byteLength(text) > MAX_TEXT) throw new ApiError('too-large');
            if (isFile(full)) {
                const old = fs.readFileSync(full, 'utf8');
                if (old.includes('\r\n')) text = text.replace(/\n/g, '\r\n');
                if (b.base && sha(old) !== b.base && old !== text) throw new ApiError('conflict', { text: lf(old), hash: sha(old) }, 409);
                if (old !== text) remember(p, rel, old);
            } else if (!TEXT_EXT.has(path.extname(rel).toLowerCase() || path.basename(rel))) throw new ApiError('bad-extension');
            fs.mkdirSync(path.dirname(full), { recursive: true });
            fs.writeFileSync(full, text, 'utf8');
            return { hash: sha(text) };
        },
        upload: async (b) => {
            const p = getProject(b.id);
            const { full, rel } = resolveIn(p, b.path);
            const ext = path.extname(rel).toLowerCase();
            if (!IMAGE_EXT[ext] && !['.ttf', '.otf', '.mp3', '.wav', '.ogg'].includes(ext)) throw new ApiError('bad-extension');
            if (fs.existsSync(full)) throw new ApiError('exists', { path: rel });
            fs.mkdirSync(path.dirname(full), { recursive: true });
            fs.writeFileSync(full, Buffer.from(String(b.base64 || ''), 'base64'));
            return { path: rel };
        },
        mkdir: async (b) => { const { full, rel } = resolveIn(getProject(b.id), b.path); fs.mkdirSync(full, { recursive: true }); return { path: rel }; },
        rename: async (b) => {
            const p = getProject(b.id);
            const from = resolveIn(p, b.from, { mustExist: true });
            const to = resolveIn(p, b.to);
            if (fs.existsSync(to.full) && from.full.toLowerCase() !== to.full.toLowerCase()) throw new ApiError('exists', { path: to.rel });
            fs.mkdirSync(path.dirname(to.full), { recursive: true });
            fs.renameSync(from.full, to.full);
            return { path: to.rel };
        },
        remove: async (b) => { const p = getProject(b.id); const { full, rel } = resolveIn(p, b.path, { mustExist: true }); trash(p, full, rel); return {}; },
        newItem: async (b) => {
            const p = getProject(b.id);
            const made = templates.newItem(p, String(b.kind), String(b.name || ''), { pm, folder: b.folder, lang: b.lang });
            if (made.error) throw new ApiError(made.error, made);
            return { files: made.files.map(f => path.relative(p.rootDir, f).split(path.sep).join('/')) };
        },
        history: async (b) => {
            const p = getProject(b.id);
            const dir = historyDir(p, resolveIn(p, b.path).rel);
            if (b.ts) {
                const f = path.join(dir, `${Number(b.ts)}.txt`);
                if (!isFile(f)) throw new ApiError('file-not-found');
                return { text: lf(fs.readFileSync(f, 'utf8')) };
            }
            return { items: isDir(dir) ? fs.readdirSync(dir).filter(f => /^\d+\.txt$/.test(f)).map(f => ({ ts: parseInt(f, 10), size: fs.statSync(path.join(dir, f)).size })).sort((x, y) => y.ts - x.ts) : [] };
        },
        lang: async (b) => ({ result: await langOp(b) }),
        libraries: async (b) => ({ ...projectLibraries(b.id), catalog: catalog.CATALOG, groups: catalog.GROUPS }),
        librarySearch: async (b) => withLibraries(() => catalog.search(String(b.text || '').slice(0, 200))),
        libraryVersions: async (b) => withLibraries(() => catalog.versions(String(b.name))),
        libraryChange: async (b) => {
            const p = getProject(b.id);
            const names = (v) => (Array.isArray(v) ? v.map(String).slice(0, 20) : []);
            const { file, before, text } = await withLibraries(() => catalog.change(p, { add: names(b.add), processors: names(b.processors), remove: names(b.remove) }));
            if (text !== before) {
                if (before) remember(p, path.relative(p.rootDir, file).split(path.sep).join('/'), before);
                fs.writeFileSync(file, text, 'utf8');
            }
            return projectLibraries(p.id);
        },
        run,
        dispatch: async (b) => {
            const s = sessions.get(b.id);
            if (!s) throw new ApiError('not-running');
            const r = await nextScreen(b.id, s, s.session.dispatch(b.event || { type: 'poll' }));
            if (!r.screen.alive && sessions.get(b.id) === s) stopSession(b.id);
            return r;
        },
        /** A picture of the running app, for a window that has missed it. */
        bitmap: async (b) => { const s = sessions.get(b.id); return { data: (s && s.session.bitmaps.get(String(b.ref))) || '' }; },
        debug: debugOp,
        stop: async (b) => { stopSession(b.id); return {}; },
        clearData: async (b) => {
            const { id } = getProject(b.id);
            await stopSession(id);
            savePrefs(id, {});
            await clearData(id);
            return {};
        },
        db: async (b) => {
            const { id } = getProject(b.id);
            if (!DB_OPS.has(b.op)) throw new ApiError('bad-op');
            let r;
            try { r = databases[b.op](dbDir(id), b); } catch (e) { throw new ApiError(['db-not-found', 'table-not-found', 'not-editable', 'row-gone'].includes(e.message) ? e.message : 'sql', { detail: e.message }); }
            checkData(id);
            return b.op === 'list' ? { databases: r } : r;
        },
        build: async (b) => build(getProject(b.id)),
        zip: async (b) => {
            const p = getProject(b.id);
            const out = path.join(cacheDir, 'zip', p.id + '.zip');
            fs.mkdirSync(path.dirname(out), { recursive: true });
            const args = scan(p).files.map(f => f.path);
            const list = out + '.list';
            // jar argument files accept quoted names with escaped backslashes and spaces.
            fs.writeFileSync(list, args.map(a => `"${a.replace(/(["\\])/g, '\\$1')}"`).join('\n'), 'utf8');
            await new Promise((resolve, reject) => execFile(tc.jdk.jar, ['cfM', out, '@' + list], { cwd: toolPath(p.rootDir), windowsHide: true },
                (err, _o, stderr) => (err ? reject(new ApiError('zip-failed', { detail: stderr })) : resolve())));
            return {};
        },
        devices: async () => {
            const [devices, avds] = await Promise.all([adb.listDevices(tc), adb.listAvds(tc)]);
            return { devices, avds };
        },
        startAvd: async (b) => {
            if (!(await adb.listAvds(tc)).includes(b.name)) throw new ApiError('device-not-found');
            adb.launchEmulator(tc, b.name);
            return {};
        },
        connect: async (b) => {
            const target = String(b.target || '').trim();
            if (!/^[A-Za-z0-9.\-]+:\d{2,5}$/.test(target) || target.startsWith('-')) throw new ApiError('bad-address');
            const r = await adb.connectWirelessAdb(tc, target);
            if (!r.ok) throw new ApiError('connect-failed', { detail: r.message });
            return { message: r.message };
        },
        deploy: async (b) => {
            const p = getProject(b.id);
            await requireDevice(b.serial);
            const res = await build(p);
            if (!res.ok) return { ...res, deployed: false };
            const r = await adb.installAndLaunchApk(tc, b.serial, p.apkPath, p.packageName, p.launcherActivity, (line) => emit(p.id, 'build', { line }));
            if (!r.ok) throw new ApiError('install-failed', { detail: r.error });
            return { ...res, deployed: true };
        },
        uninstall: async (b) => { const p = getProject(b.id); await requireDevice(b.serial); return adb.uninstallApp(tc, b.serial, p.packageName); },
        logcat: async (b) => {
            const p = getProject(b.id);
            stopLogcat(p.id);
            if (!b.serial) return {};
            await requireDevice(b.serial);
            const handle = await adb.startLogcatStream(tc, b.serial, b.all ? '' : p.packageName,
                (line) => emit(p.id, 'logcat', { line }),
                () => { if (logcats.get(p.id) === handle) { logcats.delete(p.id); emit(p.id, 'logcat-end', {}); } });
            logcats.set(p.id, handle);
            return {};
        },
        screenshot: async (b) => {
            await requireDevice(b.serial);
            const out = path.join(cacheDir, 'shots', `${Date.now()}.png`);
            const r = await adb.captureScreenshot(tc, b.serial, out);
            if (!r.ok) throw new ApiError('screenshot-failed', { detail: r.error });
            const data = fs.readFileSync(out).toString('base64');
            fs.unlinkSync(out);
            return { png: data };
        },
        rescanTools: async () => { tc = locateToolchain(toolchain()); shimReady = null; sdkReady = null; if (lang) { lang.dispose(); lang = null; } return actions.state(); }
    };

    function readBody(req, limit) {
        return new Promise((resolve, reject) => {
            const chunks = [];
            let size = 0;
            req.on('data', (c) => {
                size += c.length;
                if (size > limit) { reject(new ApiError('too-large', {}, 413)); req.destroy(); return; }
                chunks.push(c);
            });
            req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch (_) { reject(new ApiError('bad-json')); } });
            req.on('error', reject);
        });
    }
    function send(res, status, obj) {
        if (res.headersSent) return;
        res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(JSON.stringify(obj));
    }

    /** kind: "apk", "zip" (made by the zip action) or "db" (name: the database). Returns { file, name }. */
    function artifact(kind, id, name) {
        const p = getProject(id);
        if (kind === 'db') return { file: databases.fileOf(dbDir(p.id), name), name: /\.\w+$/.test(name) ? name : name + '.db' };
        return kind === 'apk' ? { file: p.apkPath, name: templates.slug(p.appName) + '-debug.apk' } : { file: path.join(cacheDir, 'zip', p.id + '.zip'), name: templates.slug(p.appName) + '.zip' };
    }

    /** Returns true when the request belonged to the studio API. */
    async function handle(req, res) {
        const url = new URL(req.url, 'http://localhost');
        if (!url.pathname.startsWith('/api/studio/')) return false;
        const name = url.pathname.slice('/api/studio/'.length);
        try {
            if (req.method === 'GET') {
                const id = url.searchParams.get('id');
                if (name === 'events') { openStream(req, res, id); return true; }
                let file; let type; let download;
                if (name === 'raw') {
                    file = resolveIn(getProject(id), url.searchParams.get('path'), { mustExist: true }).full;
                    type = IMAGE_EXT[path.extname(file).toLowerCase()];
                    if (!type) throw new ApiError('bad-extension');
                } else if (name === 'apk' || name === 'zip' || name === 'db') {
                    ({ file, name: download } = artifact(name, id, url.searchParams.get('name')));
                    type = { apk: 'application/vnd.android.package-archive', zip: 'application/zip', db: 'application/vnd.sqlite3' }[name];
                } else throw new ApiError('not-found', {}, 404);
                if (!isFile(file)) throw new ApiError('file-not-found', {}, 404);
                res.writeHead(200, {
                    'Content-Type': type, 'Content-Length': fs.statSync(file).size, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
                    // SVG files may carry scripts; never let one run with this origin.
                    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
                    ...(download ? { 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(download)}` } : {})
                });
                fs.createReadStream(file).pipe(res);
                return true;
            }
            if (req.method !== 'POST' || !Object.prototype.hasOwnProperty.call(actions, name)) throw new ApiError('not-found', {}, 404);
            const body = await readBody(req, name === 'upload' ? 24 * 1024 * 1024 : 12 * 1024 * 1024);
            send(res, 200, { ok: true, ...(await actions[name](body)) });
        } catch (err) {
            if (!(err instanceof ApiError)) console.error('[Studio] ' + name + ': ' + (err.stack || err));
            send(res, err.status || 500, { ok: false, error: err.message, ...(err.extra || {}) });
        }
        return true;
    }

    function dispose() {
        for (const id of [...sessions.keys()]) stopSession(id);
        for (const id of [...logcats.keys()]) stopLogcat(id);
        for (const w of watchers.values()) w.watcher.close();
        watchers.clear();
        for (const set of streams.values()) for (const res of set) res.end();
        if (lang) lang.dispose();
    }

    return { handle, dispose, getLang, subscribe, artifact, actions };
}

module.exports = { createStudioApi, ApiError };
