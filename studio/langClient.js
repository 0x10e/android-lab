/*
 * Client for the warm Java language engine in studio/lang (see LangServer.java for the wire protocol).
 *
 * One Java process per client. It is compiled and started on the first call, answers one request at a time and is
 * restarted after a crash or a timeout.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');

const { asciiPath } = require('./asciiPath');
const SOURCE_DIR = path.join(asciiPath(__dirname), 'lang');
const JVM_FLAGS = [
    '-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-Dstderr.encoding=UTF-8', '-Dstdin.encoding=UTF-8',
    '-Duser.language=en', '-Duser.country=US', '-XX:+UseG1GC', '-Xms64m', '-Xmx512m', '-Xshare:auto'
];

class LangClient {
    /**
     * @param {{java: string, javac: string, cacheDir: string, classpaths: Object<string, string[]>, timeout?: number}} options
     */
    constructor({ java, javac, cacheDir, classpaths, timeout = 60000 }) {
        this.java = java;
        this.javac = javac;
        this.cacheDir = cacheDir;
        this.classpaths = classpaths || {};
        this.timeout = timeout;
        this.queue = [];
        this.active = null;
        this.proc = null;
        this.starting = null;
        this.disposed = false;
        this.nextId = 1;
        this.stderr = '';
    }

    /** key: who asks. Different projects or windows do not replace each other's checks. */
    check({ files, cp = 'android', key = '' }) {
        // only the newest state matters: older checks that did not start yet are answered right away
        this.queue = this.queue.filter((job) => {
            if (job.method !== 'check' || job.params.cp !== cp || job.key !== key) return true;
            job.resolve({ superseded: true, diagnostics: [], ms: 0 });
            return false;
        });
        return this._request('check', { files, cp }, key);
    }

    complete({ files, cp = 'android', path: file, offset }) {
        return this._request('complete', { files, cp, path: file, offset });
    }

    hover({ files, cp = 'android', path: file, offset }) {
        return this._request('hover', { files, cp, path: file, offset });
    }

    signature({ files, cp = 'android', path: file, offset }) {
        return this._request('signature', { files, cp, path: file, offset });
    }

    definition({ files, cp = 'android', path: file, offset }) {
        return this._request('definition', { files, cp, path: file, offset });
    }

    references({ files, cp = 'android', path: file, offset }) {
        return this._request('references', { files, cp, path: file, offset });
    }

    outline({ files, path: file }) {
        // parsing needs only the file itself
        return this._request('outline', { files: files.filter((f) => f.path === file), path: file });
    }

    imports({ files, cp = 'android', path: file }) {
        return this._request('imports', { files, cp, path: file });
    }

    format({ text }) {
        return this._request('format', { text });
    }

    compile({ files, cp = 'android', outDir }) {
        return this._request('compile', { files, cp, outDir: path.resolve(outDir) });
    }

    dispose() {
        if (this.disposed) return;
        this.disposed = true;
        const error = new Error('Language engine was disposed');
        const jobs = this.active ? [this.active, ...this.queue] : this.queue;
        this.active = null;
        this.queue = [];
        for (const job of jobs) this._finish(job, error);
        this._kill();
    }

    /** Adds a named list of jars while the engine runs. Returns the name. */
    addClasspath(name, paths) {
        if (this.classpaths[name]) return name;
        this.classpaths[name] = paths;
        if (this.proc) this._request('init', { classpaths: { [name]: paths } }).catch(() => { /* a restarted engine gets the whole list */ });
        return name;
    }

    // ------------------------------------------------------------------ queue

    _request(method, params, key) {
        if (this.disposed) return Promise.reject(new Error('Language engine was disposed'));
        return new Promise((resolve, reject) => {
            this.queue.push({ method, params, key, resolve, reject, attempts: 0 });
            this._pump();
        });
    }

    /** Things a person is waiting for go before background checks. */
    _next() {
        const i = this.queue.findIndex((job) => job.method !== 'check');
        return this.queue.splice(i < 0 ? 0 : i, 1)[0];
    }

    async _pump() {
        if (this.active || this.starting || this.disposed || !this.queue.length) return;
        if (!this.proc) {
            this.starting = this._start();
            try {
                await this.starting;
                this.starting = null;
            } catch (error) {
                this.starting = null;
                const jobs = this.queue;
                this.queue = [];
                for (const job of jobs) job.reject(error);
                return;
            }
            return this._pump();
        }
        const job = this._next();
        this.active = job;
        job.id = this.nextId++;
        job.attempts++;
        this._hold(true);
        job.timer = setTimeout(() => {
            if (this.active !== job) return;
            this.active = null;
            this._kill();
            this._finish(job, new Error(`Language engine timed out after ${this.timeout} ms (${job.method})`));
            this._pump();
        }, this.timeout);
        this._send({ id: job.id, method: job.method, params: job.params });
    }

    _finish(job, error, result) {
        clearTimeout(job.timer);
        if (error) job.reject(error);
        else job.resolve(result);
    }

    // ------------------------------------------------------------------ process

    /** Compiles studio/lang into a folder named after the sources and the compiler, so it is rebuilt only when needed. */
    async _build() {
        const sources = fs.readdirSync(SOURCE_DIR).filter((f) => f.endsWith('.java')).sort();
        const hash = crypto.createHash('sha1').update(this.javac);
        try { hash.update(String(fs.statSync(this.javac).mtimeMs)); } catch (_) { /* found through PATH */ }
        for (const f of sources) hash.update(f).update(fs.readFileSync(path.join(SOURCE_DIR, f)));
        const dir = path.join(this.cacheDir, `engine-${hash.digest('hex').slice(0, 16)}`);
        if (fs.existsSync(path.join(dir, 'LangServer.class'))) return dir;
        fs.mkdirSync(this.cacheDir, { recursive: true });
        const tmp = fs.mkdtempSync(path.join(this.cacheDir, 'build-'));
        for (const f of sources) fs.copyFileSync(path.join(SOURCE_DIR, f), path.join(tmp, f));
        try {
            // relative names only: java.exe garbles arguments outside the ANSI code page (a Turkish user name, for example)
            await new Promise((resolve, reject) => {
                execFile(this.javac, ['-encoding', 'UTF-8', '-proc:none', '-nowarn', '-d', '.', ...sources],
                    { cwd: tmp, windowsHide: true, maxBuffer: 1 << 24 },
                    (error, stdout, stderr) => (error ? reject(new Error(`Language engine did not compile: ${stderr || error.message}`)) : resolve()));
            });
            try {
                fs.renameSync(tmp, dir);
            } catch (error) {
                // another client finished the same build first
                if (!fs.existsSync(path.join(dir, 'LangServer.class'))) throw error;
            }
        } finally {
            fs.rmSync(tmp, { recursive: true, force: true });
        }
        return dir;
    }

    async _start() {
        const dir = await this._build();
        if (this.disposed) throw new Error('Language engine was disposed');
        const proc = spawn(this.java, [...JVM_FLAGS, '-cp', '.', 'LangServer'], { cwd: dir, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
        this.proc = proc;
        this.stderr = '';
        let buffer = Buffer.alloc(0);
        proc.stdout.on('data', (chunk) => {
            if (this.proc !== proc) return;
            buffer = buffer.length ? Buffer.concat([buffer, chunk]) : chunk;
            while (true) {
                const eol = buffer.indexOf(10);
                if (eol < 0) return;
                const size = Number(buffer.toString('latin1', 0, eol));
                if (buffer.length < eol + 1 + size) return;
                const body = buffer.toString('utf8', eol + 1, eol + 1 + size);
                buffer = buffer.subarray(eol + 1 + size);
                this._receive(JSON.parse(body));
            }
        });
        proc.stderr.on('data', (chunk) => { this.stderr = (this.stderr + chunk).slice(-4000); });
        proc.stdin.on('error', () => { /* reported through the exit event */ });
        proc.on('error', (error) => this._exited(proc, error));
        proc.on('exit', (code, signal) => this._exited(proc, new Error(`Language engine stopped (${signal || code}) ${this.stderr}`.trim())));
        this._hold(false);
        this._send({ id: 0, method: 'init', params: { classpaths: this.classpaths } });
    }

    /** An idle engine must not keep the Node process alive. */
    _hold(on) {
        const p = this.proc;
        if (!p) return;
        for (const x of [p, p.stdout, p.stderr, p.stdin]) if (x) (on ? x.ref : x.unref)?.call(x);
    }

    _send(message) {
        const body = Buffer.from(JSON.stringify(message), 'utf8');
        this.proc.stdin.write(`${body.length}\n`);
        this.proc.stdin.write(body);
    }

    _receive(message) {
        const job = this.active;
        if (!job || job.id !== message.id) return;
        this.active = null;
        this._hold(false);
        this._finish(job, message.error ? new Error(message.error) : null, message.result);
        this._pump();
    }

    _exited(proc, error) {
        if (this.proc !== proc) return;
        this.proc = null;
        const job = this.active;
        this.active = null;
        if (job) {
            clearTimeout(job.timer);
            // the request may be innocent, so give it one fresh process
            if (job.attempts < 2 && !this.disposed) this.queue.unshift(job);
            else this._finish(job, error);
        }
        this._pump();
    }

    _kill() {
        const proc = this.proc;
        this.proc = null;
        if (proc) proc.kill('SIGKILL');
    }
}

module.exports = { LangClient };
