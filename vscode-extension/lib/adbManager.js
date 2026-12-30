const fs = require('fs');
const path = require('path');
const { execFile, spawn } = require('child_process');

function execAdb(adbPath, args, opts = {}) {
    return new Promise((resolve) => {
        execFile(adbPath, args, {
            maxBuffer: 16 * 1024 * 1024,
            windowsHide: true,
            timeout: 30000,
            ...opts
        }, (err, stdout, stderr) => {
            resolve({
                ok: !err,
                stdout: stdout || '',
                stderr: stderr || '',
                message: err ? err.message : ''
            });
        });
    });
}

async function listDevices(tc) {
    if (!tc.sdk.adb) return [];
    const res = await execAdb(tc.sdk.adb, ['devices', '-l']);
    if (!res.ok) return [];
    const devices = [];
    for (const rawLine of res.stdout.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('List of devices') || line.startsWith('*')) continue;
        const parts = line.split(/\s+/);
        if (parts.length < 2) continue;
        const serial = parts[0];
        const state = parts[1];
        const meta = {};
        for (const token of parts.slice(2)) {
            const idx = token.indexOf(':');
            if (idx > 0) meta[token.slice(0, idx)] = token.slice(idx + 1);
        }
        devices.push({
            serial,
            state,
            model: (meta.model || meta.device || serial).replace(/_/g, ' '),
            product: meta.product || '',
            isEmulator: serial.startsWith('emulator-'),
            isWireless: /^\d+\.\d+\.\d+\.\d+:\d+$/.test(serial)
        });
    }
    return devices;
}

async function listAvds(tc) {
    if (!tc.sdk.emulator) return [];
    const res = await execAdb(tc.sdk.emulator, ['-list-avds'], { timeout: 10000 });
    if (!res.ok) return [];
    return res.stdout
        .split(/\r?\n/)
        .map(s => s.trim())
        .filter(s => s && !s.startsWith('INFO') && !s.startsWith('WARNING'));
}

function launchEmulator(tc, avdName) {
    if (!tc.sdk.emulator) {
        throw new Error('Android Emulator binary not found.');
    }
    const env = { ...process.env };
    if (tc.sdk.sdkRoot) {
        env.ANDROID_HOME = tc.sdk.sdkRoot;
        env.ANDROID_SDK_ROOT = tc.sdk.sdkRoot;
    }
    const child = spawn(tc.sdk.emulator, ['-avd', avdName, '-no-snapshot-load'], {
        detached: true,
        stdio: 'ignore',
        env,
        windowsHide: false
    });
    child.unref();
    return { ok: true, avdName, pid: child.pid };
}

/** What the phone answered, with a plain sentence in front for the usual reasons. */
function installError(text, packageName) {
    const reason = [
        [/UPDATE_INCOMPATIBLE|signatures do not match/i, `Another copy of this app (${packageName}), signed with a different key, is already on the phone. Uninstall it there and try again.`],
        [/VERSION_DOWNGRADE/, 'The phone already has a newer version of this app. Uninstall it there, or raise versionCode.'],
        [/OLDER_SDK/, 'The Android version of this phone is older than the minSdk of the app. Lower minSdk in the project settings.'],
        [/NO_MATCHING_ABIS/, 'The native libraries (.so) in this app are not made for the processor of this phone.'],
        [/INSUFFICIENT_STORAGE/, 'There is not enough free space on the phone.'],
        [/USER_RESTRICTED|INSTALL_CANCELED/i, 'The phone refused the installation. Accept the question on its screen; Xiaomi phones also need "Install via USB" in the developer options.'],
        [/VERIFICATION_FAILURE/, 'Google Play Protect or the USB app check on the phone blocked the installation.'],
        [/unauthorized/i, 'Unlock the phone and accept the "Allow USB debugging" question.'],
        [/device .*(offline|not found)/i, 'The phone is not connected any more. Check the cable or the Wi-Fi connection.']
    ].find(([pattern]) => pattern.test(text));
    return reason ? `${reason[1]}\n${text}` : text;
}

async function installAndLaunchApk(tc, serial, apkPath, packageName, launcherActivity, onLog = () => {}) {
    if (!tc.sdk.adb) return { ok: false, error: 'ADB not found.' };
    if (!fs.existsSync(apkPath)) return { ok: false, error: `APK not found: ${apkPath}` };

    onLog(`Installing ${path.basename(apkPath)} on ${serial}...`);
    const inst = await execAdb(tc.sdk.adb, ['-s', serial, 'install', '-r', '-t', apkPath], { timeout: 180000 });
    if (!inst.ok || /Failure\s*\[/i.test(inst.stdout + inst.stderr)) {
        return { ok: false, error: installError(`${inst.stderr}\n${inst.stdout}`.trim() || inst.message, packageName) };
    }
    onLog(inst.stdout.trim() || 'Installed.');

    // ".Main" and "com.other.Main" are complete; a bare "Main" belongs to the package.
    const component = `${packageName}/${launcherActivity.includes('.') ? launcherActivity : '.' + launcherActivity}`;

    onLog(`Launching ${component}...`);
    const launch = await execAdb(tc.sdk.adb, ['-s', serial, 'shell', 'am', 'start', '-n', component]);
    if (!launch.ok || /Error:/i.test(launch.stdout + launch.stderr)) {
        return { ok: false, error: (launch.stderr || launch.stdout || launch.message).trim() };
    }
    onLog(launch.stdout.trim() || 'Launched.');
    return { ok: true, component, stdout: launch.stdout.trim() };
}

async function connectWirelessAdb(tc, hostPort) {
    if (!tc.sdk.adb) return { ok: false, error: 'ADB not found.' };
    const res = await execAdb(tc.sdk.adb, ['connect', hostPort.trim()]);
    const msg = (res.stdout || res.stderr || res.message).trim();
    return { ok: res.ok && /connected to/i.test(msg), message: msg };
}

async function captureScreenshot(tc, serial, outPath) {
    if (!tc.sdk.adb) return { ok: false, error: 'ADB not found.' };
    return new Promise((resolve) => {
        const chunks = [];
        const proc = spawn(tc.sdk.adb, ['-s', serial, 'exec-out', 'screencap', '-p'], { windowsHide: true });
        proc.stdout.on('data', c => chunks.push(c));
        let errTxt = '';
        proc.stderr.on('data', c => { errTxt += c.toString(); });
        proc.on('close', (code) => {
            if (code !== 0 || chunks.length === 0) {
                return resolve({ ok: false, error: errTxt.trim() || `screencap exited with ${code}` });
            }
            const buf = Buffer.concat(chunks);
            fs.mkdirSync(path.dirname(outPath), { recursive: true });
            fs.writeFileSync(outPath, buf);
            resolve({ ok: true, path: outPath, bytes: buf.length });
        });
    });
}

async function uninstallApp(tc, serial, packageName) {
    if (!tc.sdk.adb) return { ok: false, error: 'ADB not found.' };
    const res = await execAdb(tc.sdk.adb, ['-s', serial, 'uninstall', packageName]);
    return { ok: res.ok, message: (res.stdout || res.stderr || res.message).trim() };
}

async function startLogcatStream(tc, serial, packageName, onLine, onExit) {
    if (!tc.sdk.adb) throw new Error('ADB not found.');
    const args = ['-s', serial, 'logcat', '-v', 'brief'];
    if (packageName) {
        const pidRes = await execAdb(tc.sdk.adb, ['-s', serial, 'shell', 'pidof', '-s', packageName]);
        const pid = (pidRes.stdout || '').trim();
        if (/^\d+$/.test(pid)) {
            args.push('--pid=' + pid);
        }
    }

    const proc = spawn(tc.sdk.adb, args, { windowsHide: true });
    let buf = '';
    const flushLines = (chunk) => {
        buf += chunk.toString('utf8');
        const lines = buf.split(/\r?\n/);
        buf = lines.pop() || '';
        for (const l of lines) {
            if (l.trim()) onLine(l);
        }
    };
    proc.stdout.on('data', flushLines);
    proc.stderr.on('data', flushLines);
    proc.on('close', (code) => {
        if (onExit) onExit(code);
    });

    return {
        serial,
        stop() {
            try { proc.kill(); } catch (_) {}
        }
    };
}

module.exports = {
    listDevices,
    listAvds,
    launchEmulator,
    installAndLaunchApk,
    connectWirelessAdb,
    captureScreenshot,
    uninstallApp,
    startLogcatStream
};
