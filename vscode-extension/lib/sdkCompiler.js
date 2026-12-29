/*
 * Compiles the Android compatibility SDK (android-sdk/src) into a folder of classes.
 *
 * The folder is rebuilt when a source changed. File names go through an argument file, because
 * about 200 full paths do not fit into one Windows command line.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile, execFileSync } = require('child_process');
const { asciiPath } = require('./asciiPath');

function listSources(dir, prefix = '', out = []) {
    for (const e of fs.readdirSync(path.join(dir, prefix), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
        const rel = prefix ? `${prefix}/${e.name}` : e.name;
        if (e.isDirectory()) listSources(dir, rel, out);
        else if (e.name.endsWith('.java')) out.push(rel);
    }
    return out;
}

/** Returns null when outDir is up to date, otherwise what to run. */
function plan(javac, srcDir, outDir) {
    const sources = listSources(srcDir);
    if (!sources.length) throw new Error(`Android compatibility SDK sources not found: ${srcDir}`);
    const hash = crypto.createHash('sha1').update(javac);
    for (const f of sources) hash.update(f).update(fs.readFileSync(path.join(srcDir, f)));
    const want = hash.digest('hex');
    const stamp = path.join(outDir, 'sdk-stamp.txt');
    try { if (fs.readFileSync(stamp, 'utf8') === want && fs.existsSync(path.join(outDir, 'com', 'lab', 'LabRunner.class'))) return null; } catch (_) { /* first build */ }
    fs.mkdirSync(outDir, { recursive: true });
    const list = path.join(outDir, 'sdk-sources.txt');
    fs.writeFileSync(list, sources.map(f => `"${f}"`).join('\n'), 'utf8');
    const out = asciiPath(outDir);
    return {
        args: ['-encoding', 'UTF-8', '-proc:none', '-d', out, '@' + path.join(out, 'sdk-sources.txt')],
        options: { cwd: asciiPath(srcDir), windowsHide: true, maxBuffer: 1 << 24 },
        done: () => fs.writeFileSync(stamp, want)
    };
}

function compileSdkSync(javac, srcDir, outDir) {
    const job = plan(javac, srcDir, outDir);
    if (!job) return false;
    execFileSync(javac, job.args, { ...job.options, stdio: 'pipe' });
    job.done();
    return true;
}

function compileSdk(javac, srcDir, outDir) {
    return new Promise((resolve, reject) => {
        const job = plan(javac, srcDir, outDir);
        if (!job) { resolve(false); return; }
        execFile(javac, job.args, job.options, (err, _out, stderr) => {
            if (err) { reject(new Error(`Android compatibility SDK did not compile: ${stderr || err.message}`)); return; }
            job.done();
            resolve(true);
        });
    });
}

module.exports = { compileSdk, compileSdkSync };
