'use strict';
/* Runs the annotation processors of a project (Room, Glide ...) and returns the classes they write. */
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const quoted = (list) => list.map(a => `"${a.replace(/\\/g, '/')}"`).join('\n');

/**
 * java: [{ path, text }]. dir: an empty folder for this run. Returns { ok, files, diagnostics }.
 */
async function generate({ javac, java, classpath, processors, dir }) {
    const src = path.join(dir, 'src');
    const gen = path.join(dir, 'gen');
    fs.mkdirSync(gen, { recursive: true });
    for (const f of java) {
        const file = path.join(src, ...f.path.split('/'));
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, f.text);
    }
    const args = path.join(dir, 'args.txt');
    fs.writeFileSync(args, quoted(['-encoding', 'UTF-8', '-proc:only', '-nowarn', '-Xlint:none', '-s', gen, '-d', gen, '-cp', classpath.join(path.delimiter), '-processorpath', processors.join(path.delimiter), ...java.map(f => path.join(src, ...f.path.split('/')))]));
    const result = await new Promise(resolve => execFile(javac, ['-J-Dfile.encoding=UTF-8', '-J-Dstderr.encoding=UTF-8', '-J-Duser.language=en', '-J-XX:TieredStopAtLevel=1', '-J-Xshare:auto', '@' + args], { windowsHide: true, maxBuffer: 1 << 24 },
        (error, _out, stderr) => resolve({ ok: !error, text: String(stderr || (error && error.message) || '') })));
    const files = [];
    const visit = (d) => {
        for (const e of fs.readdirSync(d, { withFileTypes: true })) {
            const full = path.join(d, e.name);
            if (e.isDirectory()) visit(full);
            else if (e.name.endsWith('.java')) files.push({ path: 'build/generated/' + path.relative(gen, full).split(path.sep).join('/'), text: fs.readFileSync(full, 'utf8') });
        }
    };
    visit(gen);
    const diagnostics = [];
    for (const m of result.text.matchAll(/^(.+?\.java):(\d+): error: (.+)$/gm)) {
        const rel = path.relative(src, path.resolve(m[1])).split(path.sep).join('/');
        if (!rel.startsWith('..')) diagnostics.push({ path: rel, line: Number(m[2]), col: 1, severity: 'error', message: m[3] });
    }
    return { ok: result.ok, files, diagnostics, text: result.text.trim() };
}

module.exports = { generate };
