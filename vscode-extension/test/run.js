/*
 * node vscode-extension/test/run.js
 * Builds the .vsix, installs it into a separate VS Code profile in the temp folder and runs host/test.js there.
 * Your own VS Code, its settings and extensions are not touched. --keep leaves the window open for a look
 * (create a file named "stop" in the printed out folder to end) and opens the debugging port 9337.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

const EXT = path.join(__dirname, '..');
const keep = process.argv.includes('--keep');
const CODE = [process.env.VSCODE_DIR, path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Microsoft VS Code'), 'C:\\Program Files\\Microsoft VS Code'].find(d => d && fs.existsSync(path.join(d, 'Code.exe')));
if (!CODE) { console.error('VS Code was not found. Set VSCODE_DIR to its folder.'); process.exit(1); }

const { name, version } = JSON.parse(fs.readFileSync(path.join(EXT, 'package.json'), 'utf8'));
execFileSync(process.execPath, [path.join(EXT, 'build-vsix.js')], { stdio: 'inherit' });

const run = fs.mkdtempSync(path.join(os.tmpdir(), 'mobil-lab-test-'));
const dir = (...p) => { const d = path.join(run, ...p); fs.mkdirSync(d, { recursive: true }); return d; };
fs.writeFileSync(path.join(dir('user', 'User'), 'settings.json'), JSON.stringify({
    'mobilLab.projectsDir': dir('projects'), 'telemetry.telemetryLevel': 'off', 'update.mode': 'none', 'extensions.autoUpdate': false,
    'workbench.startupEditor': 'none', 'security.workspace.trust.enabled': false, 'files.autoSave': 'off', 'chat.disableAIFeatures': true
}));
const profile = ['--user-data-dir', path.join(run, 'user'), '--extensions-dir', dir('extensions')];
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(VSCODE_|ELECTRON_RUN_AS_NODE$)/.test(k)));
Object.assign(env, { LAB_TEST_OUT: dir('out'), LAB_REPO: path.join(EXT, '..'), ...(keep ? { LAB_KEEP: '1' } : {}) });
execFileSync('cmd', ['/c', path.join(CODE, 'bin', 'code.cmd'), ...profile, '--install-extension', path.join(EXT, `${name}-${version}.vsix`), '--force'], { env });

if (keep) console.log('OUT ' + env.LAB_TEST_OUT);
const host = path.join(__dirname, 'host');
const p = spawn(path.join(CODE, 'Code.exe'), [...profile, ...(keep ? ['--remote-debugging-port=9337'] : []), '--disable-extension', 'vscode.git', '--disable-extension', 'vscode.github', '--extensionDevelopmentPath=' + host, '--extensionTestsPath=' + path.join(host, 'test.js')], { env, stdio: 'ignore' });
const log = path.join(env.LAB_TEST_OUT, 'log.txt');
let shown = 0;
const follow = () => { const s = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : ''; process.stdout.write(s.slice(shown)); shown = s.length; };
const timer = setInterval(follow, 300);
// On an overloaded computer VS Code may need minutes just to open; that says nothing about the extension.
let stuck = false;
const deadline = setTimeout(() => {
    if (shown) return;
    stuck = true;
    console.error('VS Code did not start the test within 2 minutes. Is the computer busy?');
    try { execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (_) { p.kill(); }
}, 120000);
p.on('exit', (code) => {
    clearInterval(timer);
    clearTimeout(deadline);
    follow();
    try { fs.rmSync(run, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch (_) { console.log('Left behind: ' + run); }
    process.exit(stuck ? 1 : code || 0);
});
