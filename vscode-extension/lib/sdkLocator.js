const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFileSync } = require('child_process');

const IS_WIN = process.platform === 'win32';
const exe = (name) => (IS_WIN ? `${name}.exe` : name);

function compareVersionsDesc(a, b) {
    const pa = String(a).replace(/[^0-9.]/g, '').split('.').map(n => parseInt(n, 10) || 0);
    const pb = String(b).replace(/[^0-9.]/g, '').split('.').map(n => parseInt(n, 10) || 0);
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i++) {
        const diff = (pb[i] || 0) - (pa[i] || 0);
        if (diff !== 0) return diff;
    }
    return String(b).localeCompare(String(a));
}

const MIN_JDK = 17;

/** Major version of a JDK folder ("1.8.0_202" is 8). 0 when it is not written down. */
function jdkVersion(binDir) {
    try {
        const m = /JAVA_VERSION="(?:1\.)?(\d+)/.exec(fs.readFileSync(path.join(binDir, '..', 'release'), 'utf8'));
        return m ? Number(m[1]) : 0;
    } catch (_) { return 0; }
}

function findJdk(customJdkPath = '') {
    const candidates = [];
    if (customJdkPath) {
        candidates.push(path.join(customJdkPath, 'bin'));
        candidates.push(customJdkPath);
    }
    if (process.env.JAVA_HOME) {
        candidates.push(path.join(process.env.JAVA_HOME, 'bin'));
    }

    if (IS_WIN) {
        for (const base of [
            'C:\\Program Files\\Eclipse Adoptium',
            'C:\\Program Files\\Java',
            'C:\\Program Files\\Microsoft',
            'C:\\Program Files\\Zulu',
            'C:\\Program Files\\BellSoft'
        ]) {
            if (fs.existsSync(base)) {
                try {
                    const dirs = fs.readdirSync(base).sort(compareVersionsDesc);
                    for (const entry of dirs) candidates.push(path.join(base, entry, 'bin'));
                } catch (_) {}
            }
        }
        // Fallback to Android Studio's JBR if present, or local tool JREs
        candidates.push('C:\\Program Files\\Android\\Android Studio\\jbr\\bin');
        candidates.push(path.join(process.env.LOCALAPPDATA || '', 'Programs', 'BurpSuite', 'jre', 'bin'));
    } else {
        for (const base of ['/usr/lib/jvm', '/Library/Java/JavaVirtualMachines']) {
            if (fs.existsSync(base)) {
                try {
                    for (const entry of fs.readdirSync(base)) {
                        candidates.push(path.join(base, entry, 'bin'));
                        candidates.push(path.join(base, entry, 'Contents', 'Home', 'bin'));
                    }
                } catch (_) {}
            }
        }
        candidates.push('/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin');
    }

    for (const binDir of candidates) {
        const javac = path.join(binDir, exe('javac'));
        const java = path.join(binDir, exe('java'));
        const version = jdkVersion(binDir);
        if (version && version < MIN_JDK) continue; // an old JDK next to a good one is common
        if (fs.existsSync(javac) && fs.existsSync(java)) {
            const jar = path.join(binDir, exe('jar'));
            const keytool = path.join(binDir, exe('keytool'));
            const javaHome = path.basename(binDir).toLowerCase() === 'bin' ? path.dirname(binDir) : binDir;
            return {
                found: true,
                javac,
                java,
                jar: fs.existsSync(jar) ? jar : exe('jar'),
                keytool: fs.existsSync(keytool) ? keytool : exe('keytool'),
                binDir,
                javaHome
            };
        }
    }

    // Try PATH
    try {
        const m = /javac (?:1\.)?(\d+)/.exec(execFileSync(exe('javac'), ['--version'], { stdio: 'pipe', windowsHide: true, encoding: 'utf8' })); // JDK 8 does not know --version
        if (m && Number(m[1]) < MIN_JDK) throw new Error('old JDK');
        return {
            found: true,
            javac: exe('javac'),
            java: exe('java'),
            jar: exe('jar'),
            keytool: exe('keytool'),
            binDir: 'PATH',
            javaHome: process.env.JAVA_HOME || ''
        };
    } catch (_) {
        return {
            found: false,
            javac: exe('javac'),
            java: exe('java'),
            jar: exe('jar'),
            keytool: exe('keytool'),
            binDir: '',
            javaHome: ''
        };
    }
}

function findAndroidSdk(customSdkPath = '') {
    const candidates = [];
    if (customSdkPath) candidates.push(customSdkPath);
    if (process.env.ANDROID_HOME) candidates.push(process.env.ANDROID_HOME);
    if (process.env.ANDROID_SDK_ROOT) candidates.push(process.env.ANDROID_SDK_ROOT);
    if (IS_WIN) {
        if (process.env.LOCALAPPDATA) candidates.push(path.join(process.env.LOCALAPPDATA, 'Android', 'Sdk'));
        candidates.push('C:\\Android\\Sdk', 'D:\\Android\\Sdk');
    } else {
        candidates.push(
            path.join(os.homedir(), 'Android', 'Sdk'),
            path.join(os.homedir(), 'Library', 'Android', 'sdk'),
            '/opt/android-sdk'
        );
    }

    let sdkRoot = '';
    for (const dir of candidates) {
        if (dir && fs.existsSync(dir) && (
            fs.existsSync(path.join(dir, 'platforms')) ||
            fs.existsSync(path.join(dir, 'build-tools')) ||
            fs.existsSync(path.join(dir, 'platform-tools'))
        )) {
            sdkRoot = dir;
            break;
        }
    }

    if (!sdkRoot) {
        return {
            found: false,
            sdkRoot: '',
            buildToolsVersion: '',
            aapt2: '',
            d8Jar: '',
            zipalign: '',
            apksignerJar: '',
            platformName: '',
            targetApi: 34,
            androidJar: '',
            adb: '',
            emulator: ''
        };
    }

    // Latest build-tools
    let buildToolsVersion = '';
    let aapt2 = '';
    let d8Jar = '';
    let zipalign = '';
    let apksignerJar = '';
    const btBase = path.join(sdkRoot, 'build-tools');
    if (fs.existsSync(btBase)) {
        const versions = fs.readdirSync(btBase).sort(compareVersionsDesc);
        for (const v of versions) {
            const dir = path.join(btBase, v);
            const candAapt2 = path.join(dir, exe('aapt2'));
            const candD8 = path.join(dir, 'lib', 'd8.jar');
            if (fs.existsSync(candAapt2) && fs.existsSync(candD8)) {
                buildToolsVersion = v;
                aapt2 = candAapt2;
                d8Jar = candD8;
                const za = path.join(dir, exe('zipalign'));
                const sig = path.join(dir, 'lib', 'apksigner.jar');
                zipalign = fs.existsSync(za) ? za : '';
                apksignerJar = fs.existsSync(sig) ? sig : '';
                break;
            }
        }
    }

    // Latest platform android.jar
    let platformName = '';
    let androidJar = '';
    let targetApi = 34;
    const platBase = path.join(sdkRoot, 'platforms');
    if (fs.existsSync(platBase)) {
        const plats = fs.readdirSync(platBase).sort(compareVersionsDesc);
        for (const p of plats) {
            const jarPath = path.join(platBase, p, 'android.jar');
            if (fs.existsSync(jarPath)) {
                platformName = p;
                androidJar = jarPath;
                const m = p.match(/(\d+)/);
                if (m) targetApi = parseInt(m[1], 10);
                break;
            }
        }
    }

    const adbCand = path.join(sdkRoot, 'platform-tools', exe('adb'));
    const emuCand = path.join(sdkRoot, 'emulator', exe('emulator'));

    return {
        found: Boolean(aapt2 && d8Jar && androidJar),
        sdkRoot,
        buildToolsVersion,
        aapt2,
        d8Jar,
        zipalign,
        apksignerJar,
        platformName,
        targetApi,
        androidJar,
        adb: fs.existsSync(adbCand) ? adbCand : '',
        emulator: fs.existsSync(emuCand) ? emuCand : ''
    };
}

function locateToolchain(opts = {}) {
    const jdk = findJdk(opts.jdkPath || '');
    const sdk = findAndroidSdk(opts.androidSdkPath || '');
    return {
        jdk,
        sdk,
        canRunSimulator: jdk.found,
        canBuildApk: Boolean(jdk.found && sdk.aapt2 && sdk.d8Jar && sdk.androidJar),
        canUseAdb: Boolean(sdk.adb),
        canLaunchEmulator: Boolean(sdk.emulator)
    };
}

function formatDoctorReport(tc) {
    const lines = [
        '=== Android Development Environment (VS Code) ===',
        `JDK (javac/java): ${tc.jdk.found ? 'OK -> ' + tc.jdk.binDir : 'MISSING (Install Eclipse Temurin JDK 17+ or set androidLab.jdkPath)'}`,
        `Android SDK Root: ${tc.sdk.sdkRoot ? 'OK -> ' + tc.sdk.sdkRoot : 'MISSING (Set ANDROID_HOME or androidLab.androidSdkPath)'}`,
        `Build Tools:      ${tc.sdk.buildToolsVersion ? 'OK -> ' + tc.sdk.buildToolsVersion + ' (aapt2, d8, zipalign, apksigner)' : 'MISSING'}`,
        `Platform JAR:     ${tc.sdk.androidJar ? 'OK -> ' + tc.sdk.platformName + ' (API ' + tc.sdk.targetApi + ')' : 'MISSING'}`,
        `ADB:              ${tc.sdk.adb ? 'OK -> ' + tc.sdk.adb : 'MISSING'}`,
        `Emulator:         ${tc.sdk.emulator ? 'OK -> ' + tc.sdk.emulator : 'Not installed (optional — physical USB/Wi-Fi phone or built-in Virtual Phone works without it)'}`,
        '',
        `Capabilities:`,
        `  [ ${tc.canRunSimulator ? 'OK' : 'NO'} ] Instant Virtual Phone Simulator (~150 ms)`,
        `  [ ${tc.canBuildApk ? 'OK' : 'NO'} ] Zero-Gradle Native Signed APK Build (~2 s)`,
        `  [ ${tc.canUseAdb ? 'OK' : 'NO'} ] Deploy & Live Logcat on Real Phone / Emulator`,
        `  [ ${tc.canLaunchEmulator ? 'OK' : 'NO'} ] Launch AVD Emulator from VS Code`
    ];
    return lines.join('\n');
}

module.exports = { findJdk, findAndroidSdk, locateToolchain, formatDoctorReport };
