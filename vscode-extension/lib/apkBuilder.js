const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');
const { walkFiles } = require('./projectManager');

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
    const ksDir = path.join(os.homedir(), '.mobil-lab-android');
    fs.mkdirSync(ksDir, { recursive: true });
    const ksPath = path.join(ksDir, 'debug.keystore');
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

async function buildNativeApk(project, tc, onLog = () => {}) {
    const startMs = Date.now();
    const logs = [];
    const log = (msg) => {
        logs.push(msg);
        onLog(msg);
    };

    if (!tc.canBuildApk) {
        return {
            ok: false,
            stage: 'env',
            durationMs: Date.now() - startMs,
            error: 'JDK or Android SDK Build-Tools/Platforms missing. Run "Mobil Lab: SDK / Ortam Kontrolü" for details.',
            compileErrors: [],
            logs
        };
    }

    const workDir = path.join(project.buildDir, 'intermediates');
    const genDir = path.join(workDir, 'gen');
    const classesDir = path.join(workDir, 'classes');
    const dexDir = path.join(workDir, 'dex');
    const resZip = path.join(workDir, 'res.zip');
    const unalignedApk = path.join(workDir, 'app-unaligned.apk');
    const alignedApk = path.join(workDir, 'app-aligned.apk');
    const finalApk = path.join(project.buildDir, 'app-debug.apk');

    // Clean intermediates
    fs.rmSync(workDir, { recursive: true, force: true });
    fs.mkdirSync(genDir, { recursive: true });
    fs.mkdirSync(classesDir, { recursive: true });
    fs.mkdirSync(dexDir, { recursive: true });
    fs.mkdirSync(project.buildDir, { recursive: true });

    const targetApi = Math.min(project.targetSdk || tc.sdk.targetApi, tc.sdk.targetApi);
    const minSdk = project.minSdk || 24;

    // 1) aapt2 compile
    log(`[1/6] aapt2 compile res/ ...`);
    const r1 = await runProc(tc.sdk.aapt2, ['compile', '--dir', project.resDir, '-o', resZip]);
    if (!r1.ok) {
        return { ok: false, stage: 'aapt2-compile', durationMs: Date.now() - startMs, error: (r1.stderr || r1.stdout || r1.message).trim(), compileErrors: [], logs };
    }

    // 2) aapt2 link
    log(`[2/6] aapt2 link (${tc.sdk.platformName}, minSdk=${minSdk}, targetSdk=${targetApi}) ...`);
    const r2 = await runProc(tc.sdk.aapt2, [
        'link',
        '-o', unalignedApk,
        '-I', tc.sdk.androidJar,
        '--manifest', project.manifestPath,
        '--java', genDir,
        '-R', resZip,
        '--auto-add-overlay',
        '--min-sdk-version', String(minSdk),
        '--target-sdk-version', String(targetApi)
    ]);
    if (!r2.ok) {
        return { ok: false, stage: 'aapt2-link', durationMs: Date.now() - startMs, error: (r2.stderr || r2.stdout || r2.message).trim(), compileErrors: [], logs };
    }

    // 3) javac
    const genJava = walkFiles(genDir, '.java');
    const srcJava = [...walkFiles(project.srcDir, '.java'), ...(project.extraJava || [])];
    const allJava = [...genJava, ...srcJava];
    if (allJava.length === 0) {
        return { ok: false, stage: 'javac', durationMs: Date.now() - startMs, error: 'No .java source files found in src/.', compileErrors: [], logs };
    }

    log(`[3/6] javac (${allJava.length} Java files) ...`);
    const r3 = await runProc(tc.jdk.javac, [
        '-encoding', 'UTF-8',
        '-source', '11',
        '-target', '11',
        '-Xlint:-options',
        '-cp', tc.sdk.androidJar,
        '-d', classesDir,
        ...allJava
    ]);
    if (!r3.ok) {
        const stderr = (r3.stderr || r3.stdout || r3.message).trim();
        return {
            ok: false,
            stage: 'javac',
            durationMs: Date.now() - startMs,
            error: stderr,
            compileErrors: parseJavacProjectErrors(stderr),
            logs
        };
    }

    // 4) d8 -> classes.dex
    const classFiles = walkFiles(classesDir, '.class');
    log(`[4/6] d8 (${classFiles.length} .class -> classes.dex) ...`);
    const r4 = await runProc(tc.jdk.java, [
        '-cp', tc.sdk.d8Jar,
        'com.android.tools.r8.D8',
        '--min-api', String(minSdk),
        '--lib', tc.sdk.androidJar,
        '--output', dexDir,
        ...classFiles
    ]);
    if (!r4.ok) {
        return { ok: false, stage: 'd8', durationMs: Date.now() - startMs, error: (r4.stderr || r4.stdout || r4.message).trim(), compileErrors: [], logs };
    }

    // 5) Pack dex files into APK using JDK jar
    const dexFiles = fs.readdirSync(dexDir).filter(f => f.endsWith('.dex'));
    if (dexFiles.length === 0) {
        return { ok: false, stage: 'pack', durationMs: Date.now() - startMs, error: 'd8 produced no .dex files.', compileErrors: [], logs };
    }
    log(`[5/6] Packaging ${dexFiles.join(', ')} + zipalign ...`);
    const jarArgs = ['uf', unalignedApk];
    for (const df of dexFiles) {
        jarArgs.push('-C', dexDir, df);
    }
    const r5a = await runProc(tc.jdk.jar, jarArgs);
    if (!r5a.ok) {
        return { ok: false, stage: 'pack', durationMs: Date.now() - startMs, error: (r5a.stderr || r5a.stdout || r5a.message).trim(), compileErrors: [], logs };
    }

    let apkBeforeSign = unalignedApk;
    if (tc.sdk.zipalign) {
        const r5b = await runProc(tc.sdk.zipalign, ['-f', '-p', '4', unalignedApk, alignedApk]);
        if (!r5b.ok) {
            return { ok: false, stage: 'zipalign', durationMs: Date.now() - startMs, error: (r5b.stderr || r5b.stdout || r5b.message).trim(), compileErrors: [], logs };
        }
        apkBeforeSign = alignedApk;
    }

    // 6) Sign APK
    log(`[6/6] apksigner sign -> build/app-debug.apk ...`);
    if (tc.sdk.apksignerJar) {
        let ksPath;
        try {
            ksPath = await ensureDebugKeystore(tc.jdk, log);
        } catch (err) {
            return { ok: false, stage: 'keystore', durationMs: Date.now() - startMs, error: err.message, compileErrors: [], logs };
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
        if (!r6.ok) {
            return { ok: false, stage: 'apksigner', durationMs: Date.now() - startMs, error: (r6.stderr || r6.stdout || r6.message).trim(), compileErrors: [], logs };
        }
    } else {
        fs.copyFileSync(apkBeforeSign, finalApk);
    }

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

module.exports = { buildNativeApk, buildGradleApk, buildProjectApk, runProc };
