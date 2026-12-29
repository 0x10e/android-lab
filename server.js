const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFile, execFileSync } = require('child_process');
const { createStudioApi } = require('./studio/api');

const ROOT = __dirname;
const SDK_SRC = path.join(ROOT, 'android-sdk', 'src');
const SDK_BUILD = path.join(ROOT, 'android-sdk', 'build');
const EXAMPLES_DIR = path.join(ROOT, 'ornekler');
const PUBLIC_DIR = path.join(ROOT, 'public');
const CACHE_DIR = path.join(ROOT, '.cache');
const PORT = Number(process.env.PORT || 3456);

function findJdk() {
    const candidates = [];
    if (process.env.JAVA_HOME) {
        candidates.push(path.join(process.env.JAVA_HOME, 'bin'));
    }
    candidates.push('C:\\Program Files\\Android\\Android Studio\\jbr\\bin');
    candidates.push(path.join(process.env.LOCALAPPDATA || '', 'Programs', 'BurpSuite', 'jre', 'bin'));

    for (const base of ['C:\\Program Files\\Java', 'C:\\Program Files\\Eclipse Adoptium', 'C:\\Program Files\\Microsoft']) {
        if (fs.existsSync(base)) {
            for (const entry of fs.readdirSync(base)) {
                candidates.push(path.join(base, entry, 'bin'));
            }
        }
    }

    for (const binDir of candidates) {
        const javac = path.join(binDir, 'javac.exe');
        const java = path.join(binDir, 'java.exe');
        if (fs.existsSync(javac) && fs.existsSync(java)) {
            return { javac, java, binDir };
        }
    }
    return { javac: 'javac', java: 'java', binDir: 'PATH' };
}

const JDK = findJdk();

function walkJavaFiles(dir, out = []) {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walkJavaFiles(full, out);
        else if (entry.name.endsWith('.java')) out.push(full);
    }
    return out;
}

function ensureSdkCompiled() {
    fs.mkdirSync(SDK_BUILD, { recursive: true });
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    const srcFiles = walkJavaFiles(SDK_SRC);
    const runnerClass = path.join(SDK_BUILD, 'com', 'lab', 'LabRunner.class');

    let needsBuild = !fs.existsSync(runnerClass);
    if (!needsBuild) {
        const buildMtime = fs.statSync(runnerClass).mtimeMs;
        for (const f of srcFiles) {
            if (fs.statSync(f).mtimeMs > buildMtime) {
                needsBuild = true;
                break;
            }
        }
    }

    if (needsBuild) {
        console.log('[SDK] Compiling Android compatibility SDK...');
        execFileSync(JDK.javac, ['-encoding', 'UTF-8', '-d', SDK_BUILD, ...srcFiles], {
            stdio: 'pipe',
            windowsHide: true
        });
        console.log('[SDK] Compiled successfully.');
    }
}

function inferWidgetType(idName, code) {
    const typePattern = new RegExp(
        '(EditText|TextView|Button|Switch|CheckBox|RadioButton|ListView|ProgressBar|SeekBar)[^;\\n]*\\bfindViewById\\s*\\(\\s*R\\.id\\.' + idName + '\\b'
    );
    const m = code.match(typePattern);
    if (m) return m[1];

    const lower = idName.toLowerCase();
    if (lower.includes('edit') || lower.startsWith('et')) return 'EditText';
    if (lower.includes('switch') || lower.startsWith('sw')) return 'Switch';
    if (lower.includes('check') || lower.startsWith('cb')) return 'CheckBox';
    if (lower.includes('radio') || lower.startsWith('rb')) return 'RadioButton';
    if (lower.includes('list') || lower.startsWith('lv')) return 'ListView';
    if (lower.includes('seek') || lower.startsWith('sb')) return 'SeekBar';
    if (lower.includes('progress') || lower.startsWith('pb')) return 'ProgressBar';
    if (lower.includes('button') || lower.startsWith('btn')) return 'Button';
    return 'TextView';
}

function instrumentJavaForTrace(rawCode, isSnippet) {
    const lines = rawCode.split('\n');
    let depth = isSnippet ? 2 : 0;
    let prevNonEmpty = '';
    const out = [];

    for (let i = 0; i < lines.length; i++) {
        const lineNum = i + 1;
        const line = lines[i];
        const noComment = line.replace(/\/\/.*$/, '');
        const trimmed = noComment.trim();
        const openCount = (noComment.match(/\{/g) || []).length;
        const closeCount = (noComment.match(/\}/g) || []).length;

        let instrumented = line;
        const insideMethod = depth >= 2;
        const prevEndsParen = prevNonEmpty.endsWith(')') && !prevNonEmpty.startsWith('@');

        if (insideMethod && trimmed && !prevEndsParen && !trimmed.startsWith('//') && !trimmed.startsWith('*') && !trimmed.startsWith('@')) {
            // 1) for (int i = ...; ...; ...) {
            const forMatch = noComment.match(/^(.*\bfor\s*\(\s*(?:int|long)\s+([A-Za-z_][A-Za-z0-9_]*)\s*=[^)]+\)\s*\{)\s*$/);
            if (forMatch) {
                instrumented = `${forMatch[1]} com.lab.LabHost.trace(${lineNum}, "${forMatch[2]}", ${forMatch[2]});`;
            } else if (/^(\}?\s*else\s+if\s*\([^)]+\)\s*\{|\s*if\s*\([^)]+\)\s*\{|\}?\s*else\s*\{)\s*$/.test(trimmed)) {
                const condLabel = trimmed.replace(/\{$/, '').replace(/"/g, "'").trim();
                instrumented = `${noComment} com.lab.LabHost.trace(${lineNum}, "Dal", "${condLabel}");`;
            } else if (!/^(return|break|continue|throw|case|default|super|this\s*\()/.test(trimmed) && !trimmed.includes('findViewById') && !trimmed.includes('setContentView')) {
                // 2) Single local variable declaration: int toplam = 0;
                const declMatch = noComment.match(/^\s*(?:final\s+)?(?:int|long|double|float|boolean|String|char)\s+([A-Za-z_][A-Za-z0-9_]*)\s*=[^,;]+;\s*$/);
                // 3) Simple variable update: toplam += i; or i++;
                const assignMatch = !declMatch && noComment.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*(?:\+=|-=|\*=|\/=|=(?!=)|\+\+|--)\s*[^;]*;\s*$/);
                const varName = declMatch ? declMatch[1] : (assignMatch ? assignMatch[1] : null);
                if (varName && !['return', 'else', 'new', 'case', 'default'].includes(varName)) {
                    instrumented = `${noComment} com.lab.LabHost.trace(${lineNum}, "${varName}", ${varName});`;
                }
            }
        }

        out.push(instrumented);
        depth = Math.max(0, depth + openCount - closeCount);
        if (trimmed) prevNonEmpty = trimmed;
    }

    return out.join('\n');
}

function detectStaticWarnings(code) {
    const warnings = [];
    // Detect String == "..." trap
    if (/(==|!=)\s*"[^"]*"|"[^"]*"\s*(==|!=)/.test(code)) {
        warnings.push('Kodda String karşılaştırması için == veya != kullanılmış görünüyor. Java\'da metin karşılaştırırken .equals() kullanmalısın!');
    }
    return warnings;
}

function turkishHintForError(msg) {
    const m = msg.toLowerCase();
    if (m.includes("';' expected")) return 'Satır sonuna noktalı virgül (;) koymayı unutmuş olabilirsin.';
    if (m.includes('reached end of file while parsing')) return 'Açtığın { süslü parantezlerden biri kapatılmamış.';
    if (m.includes('missing return statement')) return 'void olmayan bir metot mutlaka return ...; ile değer döndürmelidir.';
    if (m.includes('incompatible types')) return 'Değişken tipi uyuşmuyor (ör. String\'i int\'e çevirmek için Integer.parseInt(...) gerekir).';
    if (m.includes('cannot find symbol')) return 'Değişken/metot adı yanlış yazılmış (büyük-küçük harf duyarlıdır) veya import/tanım eksik olabilir.';
    if (m.includes('illegal start of expression')) return 'Parantez, süslü parantez veya metot içi yazım hatası var.';
    if (m.includes('unclosed string literal')) return 'Çift tırnak (") açılmış ama kapatılmamış.';
    if (m.includes('already defined')) return 'Aynı isimde değişken veya metot aynı blokta iki kez tanımlanmış.';
    return '';
}

function parseJavacErrors(stderr, lineOffset, mainFileName) {
    const lines = stderr.split(/\r?\n/);
    const errors = [];
    const re = /^(.+?\.java):(\d+):\s*(error|warning):\s*(.+)$/;
    for (let i = 0; i < lines.length; i++) {
        const match = lines[i].match(re);
        if (match) {
            const file = path.basename(match[1]);
            const rawLine = Number(match[2]);
            const adjustedLine = file === mainFileName ? Math.max(1, rawLine - lineOffset) : rawLine;
            const detail = [];
            if (lines[i + 1] && !re.test(lines[i + 1])) detail.push(lines[i + 1]);
            if (lines[i + 2] && lines[i + 2].includes('^')) detail.push(lines[i + 2]);
            errors.push({
                file,
                line: adjustedLine,
                severity: match[3],
                message: match[4],
                snippet: detail.join('\n'),
                hint: turkishHintForError(match[4])
            });
        }
    }
    if (errors.length === 0 && stderr.trim()) {
        errors.push({ file: mainFileName, line: 1, severity: 'error', message: stderr.trim(), snippet: '', hint: '' });
    }
    return errors;
}

function prepareSources(rawCode, requestedMode, widgetsInput, enableTrace = false) {
    const hasClassDecl = /\bclass\s+[A-Za-z_][A-Za-z0-9_]*/.test(rawCode);
    const isSnippet = requestedMode === 'snippet' || !hasClassDecl;
    const sourceCode = enableTrace ? instrumentJavaForTrace(rawCode, isSnippet) : rawCode;

    // Normalize widgets list
    const ALLOWED_TYPES = ['EditText', 'TextView', 'Button', 'Switch', 'CheckBox', 'RadioButton', 'ListView', 'ProgressBar', 'SeekBar'];
    const widgets = Array.isArray(widgetsInput) ? widgetsInput.map(w => ({
        id: String(w.id || '').replace(/[^A-Za-z0-9_]/g, '') || 'view_1',
        type: ALLOWED_TYPES.includes(w.type) ? w.type : 'TextView',
        text: w.text !== undefined ? String(w.text) : '',
        hint: w.hint !== undefined ? String(w.hint) : '',
        checked: Boolean(w.checked),
        onClick: String(w.onClick || '').replace(/[^A-Za-z0-9_]/g, ''),
        visibility: Number.isFinite(w.visibility) ? w.visibility : 0,
        enabled: w.enabled !== false,
        progress: Number.isFinite(Number(w.progress)) ? Number(w.progress) : 0,
        max: Number.isFinite(Number(w.max)) && Number(w.max) > 0 ? Number(w.max) : 100
    })) : [];

    // Scan R.id.<name> referenced in user code and ensure every referenced ID exists
    const knownIds = new Set(widgets.map(w => w.id));
    const idRegex = /\bR\.id\.([A-Za-z_][A-Za-z0-9_]*)\b/g;
    let idMatch;
    while ((idMatch = idRegex.exec(rawCode)) !== null) {
        const refId = idMatch[1];
        if (!knownIds.has(refId)) {
            knownIds.add(refId);
            widgets.push({
                id: refId,
                type: inferWidgetType(refId, rawCode),
                text: '',
                hint: refId,
                checked: false,
                onClick: '',
                visibility: 0,
                enabled: true
            });
        }
    }

    // Generate R.java
    const idAssignments = widgets.map((w, idx) => ({ ...w, idInt: 2001 + idx }));
    const rLines = [
        'public final class R {',
        '    public static final class layout {',
        '        public static final int activity_main = 1000;',
        '    }',
        '    public static final class id {'
    ];
    for (const w of idAssignments) {
        rLines.push(`        public static final int ${w.id} = ${w.idInt};`);
    }
    rLines.push('    }', '}');
    const rSource = rLines.join('\n') + '\n';

    let mainClassName = 'MainActivity';
    let finalJavaSource = '';
    let lineOffset = 0;

    if (isSnippet) {
        const fieldDecls = idAssignments.map(w => `    ${w.type} ${w.id};`).join('\n');
        const fieldBinds = idAssignments.map(w => `        ${w.id} = findViewById(R.id.${w.id});`).join('\n');
        const header = [
            'import android.os.Bundle;',
            'import android.util.Log;',
            'import android.view.View;',
            'import android.widget.*;',
            'import android.graphics.Color;',
            'import androidx.appcompat.app.AppCompatActivity;',
            'import java.util.*;',
            'public class MainActivity extends AppCompatActivity {',
            fieldDecls,
            '    @Override',
            '    protected void onCreate(Bundle savedInstanceState) {',
            '        super.onCreate(savedInstanceState);',
            '        setContentView(R.layout.activity_main);',
            fieldBinds,
            '    }',
            '    public void runSnippet() {'
        ].join('\n');
        lineOffset = header.split('\n').length;
        finalJavaSource = header + '\n' + sourceCode + '\n    }\n}\n';
    } else {
        // Strip package declaration while preserving line count
        const cleaned = sourceCode.replace(/^\s*package\s+[A-Za-z0-9_.]+\s*;/m, '// package removed for local lab');
        const pubMatch = cleaned.match(/\bpublic\s+class\s+([A-Za-z_][A-Za-z0-9_]*)/);
        if (pubMatch) {
            mainClassName = pubMatch[1];
        } else {
            const anyMatch = cleaned.match(/\bclass\s+([A-Za-z_][A-Za-z0-9_]*)/);
            if (anyMatch) mainClassName = anyMatch[1];
        }
        finalJavaSource = cleaned;
        lineOffset = 0;
    }

    return {
        isSnippet,
        mainClassName,
        mainFileName: mainClassName + '.java',
        finalJavaSource,
        rSource,
        lineOffset,
        widgets: idAssignments
    };
}

function runCode({ code, mode, widgets, action, trace = false }) {
    return new Promise((resolve) => {
        const startMs = Date.now();
        const staticWarnings = detectStaticWarnings(code);
        const prep = prepareSources(code, mode, widgets, trace);

        const hash = crypto.createHash('sha256')
            .update(prep.mainFileName + '\0' + prep.finalJavaSource + '\0' + prep.rSource)
            .digest('hex')
            .slice(0, 16);

        const buildDir = path.join(CACHE_DIR, hash);
        const classesDir = path.join(buildDir, 'classes');
        const mainJavaPath = path.join(buildDir, prep.mainFileName);
        const rJavaPath = path.join(buildDir, 'R.java');
        const mainClassPath = path.join(classesDir, prep.mainClassName + '.class');

        fs.mkdirSync(classesDir, { recursive: true });

        const executeCompiled = (cachedCompile) => {
            const stateFile = path.join(buildDir, `state_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.txt`);
            const stateLines = prep.widgets.map(w => [
                w.type,
                w.idInt,
                w.id,
                Buffer.from(w.text, 'utf8').toString('base64'),
                Buffer.from(w.hint, 'utf8').toString('base64'),
                String(w.checked),
                w.onClick,
                w.visibility,
                String(w.enabled),
                String(w.progress || 0),
                String(w.max || 100)
            ].join('|'));
            fs.writeFileSync(stateFile, stateLines.join('\n'), 'utf8');

            const cp = `${SDK_BUILD}${path.delimiter}${classesDir}`;
            const runnerAction = prep.isSnippet ? 'RUN' : (action || 'RUN');

            execFile(JDK.java, [
                '-Dfile.encoding=UTF-8',
                '-Dstdout.encoding=UTF-8',
                '-Dstderr.encoding=UTF-8',
                '-cp', cp,
                'com.lab.LabRunner',
                stateFile,
                prep.mainClassName,
                runnerAction
            ], {
                timeout: 4000,
                maxBuffer: 2 * 1024 * 1024,
                windowsHide: true
            }, (runErr, stdout, stderr) => {
                try { fs.unlinkSync(stateFile); } catch (_) {}

                const durationMs = Date.now() - startMs;

                if (runErr && runErr.killed) {
                    return resolve({
                        ok: false,
                        stage: 'runtime',
                        cachedCompile,
                        durationMs,
                        compileErrors: [],
                        runtimeError: 'Zaman aşımı (4 saniye): Kodda sonsuz döngü olabilir (örneğin while içinde sayaç artırılmamış).',
                        toasts: [],
                        logs: [],
                        warnings: staticWarnings,
                        stdout: '',
                        views: prep.widgets
                    });
                }

                const marker = '__LAB_RESULT_JSON__';
                const idx = stdout.lastIndexOf(marker);
                if (idx === -1) {
                    return resolve({
                        ok: false,
                        stage: 'runtime',
                        cachedCompile,
                        durationMs,
                        compileErrors: [],
                        runtimeError: (stderr || stdout || (runErr && runErr.message) || 'Bilinmeyen çalışma hatası').trim(),
                        toasts: [],
                        logs: [],
                        warnings: staticWarnings,
                        stdout: '',
                        views: prep.widgets
                    });
                }

                try {
                    const parsed = JSON.parse(stdout.slice(idx + marker.length).trim());
                    return resolve({
                        ok: !parsed.runtimeError,
                        stage: parsed.runtimeError ? 'runtime' : 'done',
                        cachedCompile,
                        durationMs,
                        compileErrors: [],
                        runtimeError: parsed.runtimeError,
                        toasts: parsed.toasts || [],
                        logs: parsed.logs || [],
                        traces: parsed.traces || [],
                        warnings: [...staticWarnings, ...(parsed.warnings || [])],
                        stdout: parsed.stdout || '',
                        views: parsed.views || prep.widgets
                    });
                } catch (parseErr) {
                    return resolve({
                        ok: false,
                        stage: 'runtime',
                        cachedCompile,
                        durationMs,
                        compileErrors: [],
                        runtimeError: 'Çıktı ayrıştırma hatası: ' + parseErr.message,
                        toasts: [],
                        logs: [],
                        warnings: staticWarnings,
                        stdout: stdout,
                        views: prep.widgets
                    });
                }
            });
        };

        if (fs.existsSync(mainClassPath)) {
            return executeCompiled(true);
        }

        fs.writeFileSync(mainJavaPath, prep.finalJavaSource, 'utf8');
        fs.writeFileSync(rJavaPath, prep.rSource, 'utf8');

        execFile(JDK.javac, [
            '-encoding', 'UTF-8',
            '-cp', SDK_BUILD,
            '-d', classesDir,
            rJavaPath,
            mainJavaPath
        ], {
            timeout: 10000,
            maxBuffer: 2 * 1024 * 1024,
            windowsHide: true
        }, (compErr, stdout, stderr) => {
            if (compErr) {
                if (trace) {
                    // Graceful fallback to uninstrumented compile if trace injection hit an edge case
                    return runCode({ code, mode, widgets, action, trace: false }).then(resolve);
                }
                return resolve({
                    ok: false,
                    stage: 'compile',
                    cachedCompile: false,
                    durationMs: Date.now() - startMs,
                    compileErrors: parseJavacErrors(stderr || compErr.message, prep.lineOffset, prep.mainFileName),
                    runtimeError: null,
                    toasts: [],
                    logs: [],
                    traces: [],
                    warnings: staticWarnings,
                    stdout: '',
                    views: prep.widgets
                });
            }
            executeCompiled(false);
        });
    });
}

function loadExamples() {
    const indexPath = path.join(EXAMPLES_DIR, 'index.json');
    const items = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
    return items.map(item => {
        const filePath = path.join(EXAMPLES_DIR, item.file);
        const code = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
        return { ...item, code };
    });
}

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.ico': 'image/x-icon'
};

function readJsonBody(req) {
    return new Promise((resolve, reject) => {
        let data = '';
        req.on('data', chunk => {
            data += chunk;
            if (data.length > 1024 * 1024) {
                req.destroy();
                reject(new Error('Body too large'));
            }
        });
        req.on('end', () => {
            try {
                resolve(data ? JSON.parse(data) : {});
            } catch (e) {
                reject(e);
            }
        });
        req.on('error', reject);
    });
}

function sendJson(res, status, obj) {
    const body = JSON.stringify(obj);
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store'
    });
    res.end(body);
}

ensureSdkCompiled();
const studio = createStudioApi({ root: ROOT, sdkBuildDir: SDK_BUILD, loadExamples });

/** Only this site may call the API: blocks other websites (CSRF) and DNS rebinding. */
function isTrustedRequest(req) {
    const hosts = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
    if (!hosts.includes(String(req.headers.host || '').toLowerCase())) return false;
    const origin = req.headers.origin;
    if (origin && !hosts.some(h => origin === `http://${h}`)) return false;
    const site = req.headers['sec-fetch-site'];
    if (site && !['same-origin', 'none'].includes(site)) return false;
    return req.method !== 'POST' || /^application\/json\b/.test(req.headers['content-type'] || '');
}

/** Live diagnostics for the lesson editor, using the same wrapping rules as a real run. */
async function checkLessonCode(body) {
    const code = String(body.code || '');
    const prep = prepareSources(code, body.mode === 'snippet' ? 'snippet' : 'activity', body.widgets || []);
    const lang = await studio.getLang();
    const res = await lang.check({
        cp: 'sim',
        files: [{ path: 'R.java', text: prep.rSource }, { path: prep.mainFileName, text: prep.finalJavaSource }]
    });
    const lineCount = code.split('\n').length;
    return res.diagnostics
        .filter(d => d.path === prep.mainFileName)
        .map(d => ({
            line: d.line - prep.lineOffset, col: d.col, endLine: d.endLine - prep.lineOffset, endCol: d.endCol,
            severity: d.severity, code: d.code, message: d.message, hint: turkishHintForError(d.message)
        }))
        .filter(d => d.line >= 1 && d.line <= lineCount);
}

const server = http.createServer(async (req, res) => {
    const urlPath = (req.url || '/').split('?')[0];

    if (urlPath.startsWith('/api/')) {
        if (!isTrustedRequest(req)) return sendJson(res, 403, { ok: false, error: 'forbidden' });
        if (await studio.handle(req, res)) return;
    }

    if (req.method === 'POST' && urlPath === '/api/check') {
        try {
            return sendJson(res, 200, { ok: true, diagnostics: await checkLessonCode(await readJsonBody(req)) });
        } catch (err) {
            return sendJson(res, 400, { ok: false, error: err.message });
        }
    }

    if (req.method === 'GET' && urlPath === '/api/health') {
        return sendJson(res, 200, { ok: true, jdkBin: JDK.binDir });
    }

    if (req.method === 'GET' && urlPath === '/api/examples') {
        try {
            return sendJson(res, 200, { ok: true, examples: loadExamples() });
        } catch (err) {
            return sendJson(res, 500, { ok: false, error: err.message });
        }
    }

    if (req.method === 'POST' && urlPath === '/api/run') {
        try {
            const body = await readJsonBody(req);
            const result = await runCode({
                code: String(body.code || ''),
                mode: body.mode === 'snippet' ? 'snippet' : 'activity',
                widgets: body.widgets || [],
                action: body.action || 'RUN',
                trace: Boolean(body.trace)
            });
            return sendJson(res, 200, result);
        } catch (err) {
            return sendJson(res, 400, { ok: false, error: err.message });
        }
    }

    if (req.method === 'POST' && urlPath === '/api/save-snippet') {
        try {
            const body = await readJsonBody(req);
            const rawName = String(body.filename || 'ozel_ornek.java').replace(/[^A-Za-z0-9_.-]/g, '_');
            const safeName = rawName.endsWith('.java') ? rawName : rawName + '.java';
            const target = path.join(EXAMPLES_DIR, safeName);
            fs.writeFileSync(target, String(body.code || ''), 'utf8');
            return sendJson(res, 200, { ok: true, path: target, filename: safeName });
        } catch (err) {
            return sendJson(res, 400, { ok: false, error: err.message });
        }
    }

    if (req.method === 'POST' && urlPath === '/api/examples/save') {
        try {
            const body = await readJsonBody(req);
            const title = String(body.title || 'Yeni Örnek').trim().slice(0, 80);
            const subtitle = String(body.subtitle || 'Özel çalışma örneği').trim().slice(0, 120);
            const unit = ['Hızlı', 'Ünite 4', 'Ünite 5', 'Özel'].includes(body.unit) ? body.unit : 'Özel';
            const mode = body.mode === 'snippet' ? 'snippet' : 'activity';
            const code = String(body.code || '');
            const widgets = Array.isArray(body.widgets) ? body.widgets : [];
            const examTip = String(body.examTip || '').trim().slice(0, 260);

            const indexPath = path.join(EXAMPLES_DIR, 'index.json');
            const items = JSON.parse(fs.readFileSync(indexPath, 'utf8'));

            let item = body.id ? items.find(i => i.id === body.id) : null;
            if (item) {
                item.title = title;
                item.subtitle = subtitle;
                item.unit = unit;
                item.mode = mode;
                item.widgets = widgets;
                item.examTip = examTip;
                fs.writeFileSync(path.join(EXAMPLES_DIR, item.file), code, 'utf8');
            } else {
                const slug = title.toLowerCase()
                    .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's')
                    .replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c')
                    .replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'ozel';
                const id = `custom_${slug}_${Date.now().toString(36).slice(-4)}`;
                const file = `${id}.java`;
                fs.writeFileSync(path.join(EXAMPLES_DIR, file), code, 'utf8');
                item = {
                    id,
                    unit,
                    title,
                    subtitle,
                    file,
                    mode,
                    page: 'Özel',
                    custom: true,
                    examTip,
                    widgets
                };
                items.unshift(item);
            }

            fs.writeFileSync(indexPath, JSON.stringify(items, null, 2) + '\n', 'utf8');
            return sendJson(res, 200, { ok: true, id: item.id, file: item.file, examples: loadExamples() });
        } catch (err) {
            return sendJson(res, 400, { ok: false, error: err.message });
        }
    }

    if (req.method === 'POST' && urlPath === '/api/examples/delete') {
        try {
            const body = await readJsonBody(req);
            const id = String(body.id || '');
            const indexPath = path.join(EXAMPLES_DIR, 'index.json');
            const items = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
            const target = items.find(i => i.id === id);
            if (!target || !target.custom) {
                return sendJson(res, 400, { ok: false, error: 'Sadece kullanıcı tarafından eklenen örnekler silinebilir.' });
            }
            const remaining = items.filter(i => i.id !== id);
            fs.writeFileSync(indexPath, JSON.stringify(remaining, null, 2) + '\n', 'utf8');
            const filePath = path.join(EXAMPLES_DIR, target.file);
            if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
            return sendJson(res, 200, { ok: true, examples: loadExamples() });
        } catch (err) {
            return sendJson(res, 400, { ok: false, error: err.message });
        }
    }

    // Serve static files from public/
    const rel = urlPath === '/' ? 'index.html' : (urlPath === '/studio' ? 'studio.html' : urlPath.replace(/^\/+/, ''));
    const filePath = path.normalize(path.join(PUBLIC_DIR, rel));
    if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not found');
        return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store'
    });
    fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
    console.log(`\n=======================================================`);
    console.log(`  Mobil Uygulamalar 11 - Canli Android Java Lab`);
    console.log(`  Adres: http://localhost:${PORT}`);
    console.log(`  JDK  : ${JDK.binDir}`);
    console.log(`=======================================================\n`);
});

process.on('exit', () => studio.dispose());
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => process.exit(0));
