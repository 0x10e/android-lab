'use strict';
const { spawn } = require('child_process');
const crypto = require('crypto');
const path = require('path');
const { appEnv } = require(path.join(require('./libDir'), 'sqlite'));

const ANR_MS = 5000;
/** The JVM reports an endless loop itself, with the line; this is for a JVM that cannot answer any more. */
const GRACE_MS = 3000;
const START_MS = 30000;
const ANR_MESSAGE = 'The app is not responding (ANR), maybe an endless loop / Uygulama yanıt vermiyor (ANR): sonsuz döngü olabilir';

const JAVA_FLAGS = [
    '-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-Dstderr.encoding=UTF-8', '-Dstdin.encoding=UTF-8',
    '-Djava.awt.headless=true', '-Xmx256m', '-XX:+UseSerialGC', '-XX:TieredStopAtLevel=1', '-Xshare:auto',
    // Like on a phone: a library may mention classes that are not there, as long as it does not use them.
    '-XX:+UnlockDiagnosticVMOptions', '-XX:-BytecodeVerificationRemote'
];

const NO_OUTPUT = { toasts: [], logs: [], stdout: '', warnings: [], external: null, bitmaps: {}, navigated: false };
/** Characters of picture data kept for windows that open later. */
const MAX_BITMAPS = 60e6;

/** One running app: a JVM with com.lab.LabSession that keeps the user's activities alive between events. */
class AppSession {
    /** Resolves when the launcher activity is on screen (or crashed: see screen.crashed). */
    static start(options) {
        const s = new AppSession(options);
        return s.begin(options);
    }

    /** debug: a Debugger (debug/debugger.js). A paused app is not a hanging one, so nothing is timed then. */
    constructor({ prefs, onEvent, spec, anrMs, debug }) {
        this.prefs = prefs || {};
        this.screen = {
            ok: true, alive: true, crashed: null, title: spec.appName || '', activity: spec.launcherActivity || '', stackDepth: 0, seq: 0,
            orientation: 'portrait', background: false, tree: null, menu: [], dialog: null, ...NO_OUTPUT
        };
        this._onEvent = onEvent;
        this._debug = debug || null;
        this._anrMs = debug ? 0 : anrMs || ANR_MS;
        this._token = `\u0001${crypto.randomBytes(12).toString('hex')}:`;
        this._pending = new Map();
        this._nextId = 1;
        this._ended = false;
        /** '@bitmap/<id>.<version>' -> data URL */
        this.bitmaps = new Map();
        this._buffer = '';
        this._stderr = '';
        this._queue = Promise.resolve();
    }

    async begin({ java, sdkBuildDir, classesDir, libraries = [], spec, dataDir }) {
        const agent = this._debug ? [await this._debug.listen()] : [];
        if (this._stopped) throw new Error('stopped');
        const child = this._child = spawn(java, [...JAVA_FLAGS, ...agent, '-cp', [sdkBuildDir, classesDir, ...libraries].join(path.delimiter), 'com.lab.LabSession'], {
            windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'], ...(dataDir ? { env: appEnv(dataDir) } : {})
        });
        let failed = null;
        child.on('error', (e) => { failed = e; this._end(); });
        child.stdin.on('error', () => { /* reported by 'close' */ });
        child.stdout.setEncoding('utf8');
        child.stdout.on('data', (d) => this._read(d));
        child.stderr.setEncoding('utf8');
        child.stderr.on('data', (d) => { this._stderr = (this._stderr + d).slice(-4000); });
        // 'close' comes after the last stdout data, so a final message is never lost.
        this._closed = new Promise((resolve) => child.on('close', () => { this._end(); resolve(); }));

        const first = await this._request({ token: this._token, anrMs: this._anrMs, spec, prefs: this.prefs }, START_MS);
        if (!first) {
            const detail = failed ? failed.message : this._stderr.trim().split('\n').slice(0, 5).join('\n');
            throw new Error('Java could not be started / Java süreci başlatılamadı: ' + (detail || '?'));
        }
        /** What the app showed first: by now it may have sent more, which went to onEvent. */
        this.first = first;
        return this;
    }

    /** Sends one user event; events run one after another. Never rejects: a crash is reported in the screen. */
    dispatch(event) {
        const run = this._queue.then(async () => {
            if (this._ended) return this._quiet();
            return (await this._request({ event }, this._anrMs + GRACE_MS)) || this._quiet();
        });
        this._queue = run.catch(() => {});
        return run;
    }

    /** Ends the process. The returned promise resolves when it is gone. */
    stop() {
        this._stopped = true;
        this._end();
        if (!this._child) return Promise.resolve();
        try { this._child.stdin.end(); } catch (_) { /* already closed */ }
        this._child.kill();
        return this._closed;
    }

    /** The last screen without its one-time output. */
    _quiet() {
        return { ...this.screen, ...NO_OUTPUT };
    }

    _request(message, timeout) {
        const id = this._nextId++;
        return new Promise((resolve) => {
            const timer = this._debug ? 0 : setTimeout(() => {
                if (!this._pending.has(id)) return;
                this._finish({ end: 'anr', out: {}, crashed: { message: ANR_MESSAGE, stack: '', file: null, line: 0 } });
                this._child.kill();
            }, timeout);
            this._pending.set(id, (screen) => { clearTimeout(timer); resolve(screen); });
            if (this._child.stdin.writable) this._child.stdin.write(JSON.stringify({ id, ...message }) + '\n');
        });
    }

    _read(chunk) {
        this._buffer += chunk;
        let nl;
        while ((nl = this._buffer.indexOf('\n')) !== -1) {
            const line = this._buffer.slice(0, nl);
            this._buffer = this._buffer.slice(nl + 1);
            const at = line.indexOf(this._token);
            if (at === -1) continue;
            let m;
            try { m = JSON.parse(line.slice(at + this._token.length)); } catch (_) { continue; }
            if (m.end) this._finish(m);
            else this._accept(m);
        }
    }

    _accept(m) {
        if (this._ended) return;
        if (m.prefs) this.prefs = m.prefs;
        this._publish({ ok: true, crashed: null, ...m.core, ...m.out, navigated: m.navigated }, m.id);
    }

    /** The last message of a process: a crash, an endless loop or System.exit(). */
    _finish(m) {
        if (this._ended) return;
        if (m.prefs) this.prefs = m.prefs;
        const base = { ...this._quiet(), ...m.out, alive: false };
        if (m.end === 'exit') this._publish({ ...base, tree: null, menu: [], dialog: null, stackDepth: 0 }, m.id);
        else this._publish({ ...base, ok: false, crashed: m.crashed }, m.id);
        this._end();
    }

    /** Keeps the last two versions of every picture. */
    _keep(fresh) {
        for (const [ref, data] of Object.entries(fresh || {})) {
            this.bitmaps.set(ref, data);
            const id = ref.slice(0, ref.lastIndexOf('.') + 1);
            const versions = [...this.bitmaps.keys()].filter(k => k.startsWith(id));
            for (const old of versions.slice(0, -2)) this.bitmaps.delete(old);
        }
        let size = 0;
        for (const data of this.bitmaps.values()) size += data.length;
        for (const [ref, data] of this.bitmaps) { if (size <= MAX_BITMAPS) break; size -= data.length; this.bitmaps.delete(ref); }
    }

    _publish(screen, id) {
        this._keep(screen.bitmaps);
        this.screen = { ...screen, seq: this.screen.seq + 1 };
        if (this._debug) this._debug.idle();
        // A crash on another thread answers whatever request is waiting.
        const key = this._pending.has(id) ? id : screen.alive ? null : [...this._pending.keys()][0];
        const answer = this._pending.get(key);
        if (answer) {
            this._pending.delete(key);
            answer(this.screen);
        } else if (this._onEvent && !this._stopped) {
            try { this._onEvent(this.screen); } catch (e) { console.error('[AppSession] onEvent: ' + e.message); }
        }
    }

    /** The process is gone or on its way out: nothing may keep waiting for it. */
    _end() {
        if (this._ended && this._pending.size === 0) return;
        const unexpected = !this._ended && !this._stopped && this.screen.alive && this.screen.seq > 0;
        this._ended = true;
        if (this._debug) this._debug.close();
        if (unexpected) {
            this._publish({ ...this._quiet(), ok: false, alive: false, crashed: { message: 'The app process ended unexpectedly / Uygulama süreci beklenmedik şekilde kapandı', stack: this._stderr.trim(), file: null, line: 0 } });
        }
        if (this.screen.alive) this.screen = { ...this.screen, alive: false };
        for (const answer of this._pending.values()) answer(this.screen.seq > 0 ? this._quiet() : null);
        this._pending.clear();
    }
}

module.exports = { AppSession };
