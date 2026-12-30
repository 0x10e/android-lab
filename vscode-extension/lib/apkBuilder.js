const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { walkFiles } = require('./projectManager');
const libraries = require('./androidLibs');
const { mergeManifests } = require('./manifest');
const { themeFixes } = require('./themes');
const { readZip, writeZip, entry } = require('./zip');

function runProc(cmd, args, opts = {}) {
    return new Promise((resolve) => {
        execFile(cmd, args, {
            maxBuffer: 10 * 1024 * 1024,
            windowsHide: true,
            ...opts
        }, (err, stdout, stderr) => {
            resolve({
                ok: !err,
                code: err ? (err.code || 1) : 0,
                stdout: stdout || '',
                stderr: stderr || '',
                message: err ? err.message : ''
            });
        });
    });
}

function parseJavacProjectErrors(stderr) {
    const lines = String(stderr || '').split(/\r?\n/);
    const errors = [];
    const re = /^(.+?\.java):(\d+):\s*(error|warning):\s*(.+)$/;
    for (let i = 0; i < lines.length; i++) {
        const m = lines[i].match(re);
        if (m) {
            errors.push({
                filePath: m[1].trim(),
                file: path.basename(m[1].trim()),
                line: Math.max(1, parseInt(m[2], 10) || 1),
                severity: m[3],
                message: m[4].trim()
            });
        }
    }
    return errors;
}

async function ensureDebugKeystore(jdk, log) {
    const ksPath = path.join(libraries.labHome(), 'debug.keystore');
    if (fs.existsSync(ksPath)) return ksPath;

    log('Generating local debug.keystore (one-time)...');
    const res = await runProc(jdk.keytool, [
        '-genkeypair',
        '-keystore', ksPath,
        '-storepass', 'android',
        '-alias', 'androiddebugkey',
        '-keypass', 'android',
        '-keyalg', 'RSA',
        '-keysize', '2048',
        '-validity', '10000',
        '-dname', 'CN=Android Debug,O=Android,C=US'
    ]);
    if (!res.ok) {
        throw new Error('keytool failed: ' + (res.stderr || res.stdout || res.message));
    }
    return ksPath;
}

/** The program with a list of files, through an @file when the command line would become too long for Windows. */
function withFiles(args, files, listPath) {
    if (files.reduce((n, f) => n + f.length + 3, 0) < 20000) return [...args, ...files];
    fs.writeFileSync(listPath, files.map(f => `"${f.replace(/\\/g, '/')}"`).join('\n'));
    return [...args, '@' + listPath];
}

/** Text files of a project that can name a library. */
function sourceFiles(project) {
    return [...walkFiles(project.srcDir, '.java'), ...walkFiles(project.resDir, '.xml'), project.manifestPath].map(p => ({ path: p, text: fs.readFileSync(p, 'utf8') }));
}

/** Libraries a project asks for. files: its sources when they are already at hand. */
const wantedLibraries = (project, files = sourceFiles(project)) => libraries.wanted({ files, dependencies: project.dependencies, annotationProcessors: project.annotationProcessors });

/** The folder with libs/: the module of a Gradle project. */
const libsRoot = (project) => (project.kind === 'gradle' ? path.join(project.rootDir, 'app') : project.rootDir);

/** The prepared libraries of a project without any work, or null when the first build still has to fetch them. */
const preparedLibraries = (project, tc, want) => libraries.prepared({ roots: want.roots, rootDir: libsRoot(project), minSdk: project.minSdk || 24, tc });

/** Fetches and prepares the libraries of a project. Returns null when it uses none. */
const prepareLibraries = (project, tc, want, log) => libraries.prepare({ roots: want.roots, rootDir: libsRoot(project), minSdk: project.minSdk || 24, tc, run: runProc, log });

async function buildNativeApk(project, tc, onLog = () => {}) {
    const startMs = Date.now();
    const logs = [];
    const log = (msg) => {
        logs.push(msg);
        onLog(msg);
    };
    const fail = (stage, error, extra = {}) => ({ ok: false, stage, durationMs: Date.now() - startMs, error, compileErrors: [], logs, ...extra });
    const output = (r) => (r.stderr || r.stdout || r.message).trim();

    if (!tc.canBuildApk) return fail('env', 'JDK or Android SDK Build-Tools/Platforms missing. Run "Android Lab: Check SDK & JDK" for details.');

    const workDir = path.join(project.buildDir, 'intermediates');
    const at = (...n) => path.join(workDir, ...n);
    const finalApk = path.join(project.buildDir, 'app-debug.apk');

    // Clean intermediates
    fs.rmSync(workDir, { recursive: true, force: true });
    for (const d of ['gen', 'classes', 'dex', 'fixes']) fs.mkdirSync(at(d), { recursive: true });

    const targetApi = Math.min(project.targetSdk || tc.sdk.targetApi, tc.sdk.targetApi);
    const minSdk = project.minSdk || 24;

    // 0) libraries
    const files = sourceFiles(project);
    const want = wantedLibraries(project, files);
    let libs = null;
    let processors = [];
    try {
        libs = await prepareLibraries(project, tc, want, log);
        processors = await libraries.processorJars(want.processors, log);
    } catch (e) {
        return fail('libraries', e.message);
    }
    if (libs) log(`Libraries: ${libs.names.length} (${want.roots.join(', ') || 'libs/'})`);

    // 1) aapt2 compile
    log(`[1/6] aapt2 compile res/ ...`);
    const r1 = await runProc(tc.sdk.aapt2, ['compile', '--dir', project.resDir, '-o', at('res.zip')]);
    if (!r1.ok) return fail('aapt2-compile', output(r1));

    const fixes = themeFixes({ project, files, targetApi, platformApi: tc.sdk.targetApi, libs: libs ? libs.names : [], log });
    const overlays = [];
    if (Object.keys(fixes.values).length) {
        for (const [folder, text] of Object.entries(fixes.values)) {
            fs.mkdirSync(at('fixes', folder), { recursive: true });
            fs.writeFileSync(at('fixes', folder, 'lab_fixes.xml'), text, 'utf8');
        }
        const r = await runProc(tc.sdk.aapt2, ['compile', '--dir', at('fixes'), '-o', at('fixes.zip')]);
        if (!r.ok) return fail('aapt2-compile', output(r));
        overlays.push('-R', at('fixes.zip'));
    }

    // 2) aapt2 link
    const manifestPath = at('AndroidManifest.xml');
    let manifest = fs.readFileSync(project.manifestPath, 'utf8');
    try {
        manifest = mergeManifests(manifest, project.packageName, libs ? libs.manifests.map(m => ({ pkg: m.pkg, text: fs.readFileSync(m.file, 'utf8') })) : [], { theme: fixes.theme, targetSdk: targetApi });
    } catch (_) { /* aapt2 reports what is wrong with the file */ }
    fs.writeFileSync(manifestPath, manifest, 'utf8');
    log(`[2/6] aapt2 link (${tc.sdk.platformName}, minSdk=${minSdk}, targetSdk=${targetApi}) ...`);
    const assets = [...(libs ? libs.assets : []), path.join(project.rootDir, 'assets')].filter(d => fs.existsSync(d));
    // The code of the libraries is compiled already, so their resources must keep the numbers it was compiled with.
    if (libs && libs.ids) fs.writeFileSync(at('ids.txt'), fs.readFileSync(libs.ids, 'utf8').replace(/^[^:\n]+:/gm, project.packageName + ':'));
    const r2 = await runProc(tc.sdk.aapt2, [
        'link',
        '-o', at('resources.apk'),
        '-I', tc.sdk.androidJar,
        '--manifest', manifestPath,
        '--java', at('gen'),
        ...(libs ? libs.flats.flatMap(f => ['-R', f]) : []),
        '-R', at('res.zip'),
        ...overlays,
        ...(libs && libs.ids ? ['--stable-ids', at('ids.txt')] : []),
        ...assets.flatMap(d => ['-A', d]),
        '--auto-add-overlay',
        '--debug-mode',
        '--min-sdk-version', String(minSdk),
        '--target-sdk-version', String(targetApi)
    ]);
    if (!r2.ok) return fail('aapt2-link', output(r2).split(manifestPath).join(project.manifestPath));

    // 3) javac
    const genJava = walkFiles(at('gen'), '.java');
    const srcJava = [...walkFiles(project.srcDir, '.java'), ...(want.standIns ? project.extraJava || [] : [])];
    if (srcJava.length === 0) return fail('javac', 'No .java source files found in src/.');

    log(`[3/6] javac (${genJava.length + srcJava.length} Java files) ...`);
    const libJars = libs ? libs.jars : [];
    const r3 = await runProc(tc.jdk.javac, withFiles([
        '-encoding', 'UTF-8',
        '-source', '11',
        '-target', '11',
        '-Xlint:-options',
        ...(processors.length ? ['-processorpath', processors.join(path.delimiter), '-s', at('gen')] : ['-proc:none']),
        '-cp', [tc.sdk.androidJar, ...libJars].join(path.delimiter),
        '-d', at('classes')
    ], [...genJava, ...srcJava], at('sources.txt')));
    if (!r3.ok) return fail('javac', output(r3), { compileErrors: parseJavacProjectErrors(output(r3)) });

    // 4) d8 -> classes.dex
    const classCount = libraries.jarFolder(at('classes'), at('classes.jar'));
    log(`[4/6] d8 (${classCount} .class -> classes.dex) ...`);
    const r4 = await runProc(tc.jdk.java, [
        '-cp', tc.sdk.d8Jar,
        'com.android.tools.r8.D8',
        '--min-api', String(minSdk),
        '--lib', tc.sdk.androidJar,
        ...libJars.flatMap(j => ['--classpath', j]),
        '--output', at('dex'),
        at('classes.jar')
    ]);
    if (!r4.ok) return fail('d8', output(r4));

    // 5) Pack the code next to the resources
    const dexFiles = fs.readdirSync(at('dex')).filter(f => f.endsWith('.dex')).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).map(f => at('dex', f));
    if (dexFiles.length === 0) return fail('pack', 'd8 produced no .dex files.');
    log(`[5/6] Packaging ${dexFiles.length + (libs ? libs.dex.length : 0)} .dex + zipalign ...`);
    let native = false;
    try {
        const entries = new Map(readZip(at('resources.apk')).map(e => [e.name, e]));
        [...dexFiles, ...(libs ? libs.dex : [])].forEach((f, i) => { const name = `classes${i ? i + 1 : ''}.dex`; entries.set(name, entry(name, fs.readFileSync(f), minSdk >= 28)); });
        if (libs) for (const e of readZip(libs.extras)) if (!entries.has(e.name)) entries.set(e.name, e);
        for (const dir of [...(libs ? libs.jni : []), path.join(project.rootDir, 'jniLibs')]) {
            for (const so of walkFiles(dir, '.so')) {
                const name = 'lib/' + path.relative(dir, so).split(path.sep).join('/');
                entries.set(name, entry(name, fs.readFileSync(so), true));
                native = true;
            }
        }
        writeZip(at('app-unaligned.apk'), [...entries.values()]);
    } catch (e) {
        return fail('pack', e.message);
    }

    let apkBeforeSign = at('app-unaligned.apk');
    if (tc.sdk.zipalign) {
        // Newer phones load native libraries in pages of 16 KB; older build tools only know 4 KB.
        const align = native && parseInt(tc.sdk.buildToolsVersion, 10) >= 35 ? ['-P', '16'] : ['-p'];
        const r5 = await runProc(tc.sdk.zipalign, ['-f', ...align, '4', apkBeforeSign, at('app-aligned.apk')]);
        if (!r5.ok) return fail('zipalign', output(r5));
        apkBeforeSign = at('app-aligned.apk');
    }

    // 6) Sign APK
    if (!tc.sdk.apksignerJar) return fail('apksigner', 'apksigner is missing in the Android SDK Build-Tools. A phone refuses an APK without a signature.');
    log(`[6/6] apksigner sign -> build/app-debug.apk ...`);
    let ksPath;
    try {
        ksPath = await ensureDebugKeystore(tc.jdk, log);
    } catch (err) {
        return fail('keystore', err.message);
    }
    const r6 = await runProc(tc.jdk.java, [
        '-jar', tc.sdk.apksignerJar,
        'sign',
        '--ks', ksPath,
        '--ks-pass', 'pass:android',
        '--key-pass', 'pass:android',
        '--ks-key-alias', 'androiddebugkey',
        '--out', finalApk,
        apkBeforeSign
    ]);
    if (!r6.ok) return fail('apksigner', output(r6));

    const sizeBytes = fs.statSync(finalApk).size;
    const durationMs = Date.now() - startMs;
    log(`APK built successfully: ${finalApk} (${(sizeBytes / 1024).toFixed(1)} KB in ${durationMs} ms)`);

    return {
        ok: true,
        stage: 'done',
        apkPath: finalApk,
        sizeBytes,
        durationMs,
        packageName: project.packageName,
        launcherActivity: project.launcherActivity,
        compileErrors: [],
        logs
    };
}

async function buildGradleApk(project, tc, onLog = () => {}) {
    const startMs = Date.now();
    const logs = [];
    const log = (msg) => {
        logs.push(msg);
        onLog(msg);
    };

    const isWin = process.platform === 'win32';
    const gradlew = path.join(project.rootDir, isWin ? 'gradlew.bat' : 'gradlew');
    if (!fs.existsSync(gradlew)) {
        return {
            ok: false,
            stage: 'gradle',
            durationMs: Date.now() - startMs,
            error: `Gradle wrapper not found at ${gradlew}.`,
            compileErrors: [],
            logs
        };
    }

    log(`Running ${path.basename(gradlew)} assembleDebug ...`);
    const env = { ...process.env };
    if (tc.jdk.javaHome) env.JAVA_HOME = tc.jdk.javaHome;
    if (tc.sdk.sdkRoot) {
        env.ANDROID_HOME = tc.sdk.sdkRoot;
        env.ANDROID_SDK_ROOT = tc.sdk.sdkRoot;
    }

    const res = await runProc(gradlew, ['assembleDebug'], {
        cwd: project.rootDir,
        env,
        shell: isWin
    });
    if (res.stdout) log(res.stdout.trim());
    if (res.stderr) log(res.stderr.trim());

    if (!res.ok) {
        return {
            ok: false,
            stage: 'gradle',
            durationMs: Date.now() - startMs,
            error: (res.stderr || res.stdout || res.message).trim(),
            compileErrors: parseJavacProjectErrors(res.stderr + '\n' + res.stdout),
            logs
        };
    }

    const finalApk = project.apkPath;
    if (!fs.existsSync(finalApk)) {
        return {
            ok: false,
            stage: 'gradle',
            durationMs: Date.now() - startMs,
            error: `Gradle succeeded, but APK not found at ${finalApk}`,
            compileErrors: [],
            logs
        };
    }

    const sizeBytes = fs.statSync(finalApk).size;
    return {
        ok: true,
        stage: 'done',
        apkPath: finalApk,
        sizeBytes,
        durationMs: Date.now() - startMs,
        packageName: project.packageName,
        launcherActivity: project.launcherActivity,
        compileErrors: [],
        logs
    };
}

async function buildProjectApk(project, tc, onLog) {
    if (project.kind === 'gradle') {
        return buildGradleApk(project, tc, onLog);
    }
    return buildNativeApk(project, tc, onLog);
}

module.exports = { buildNativeApk, buildGradleApk, buildProjectApk, wantedLibraries, preparedLibraries, prepareLibraries, libsRoot, runProc };
