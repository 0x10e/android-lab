const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFile, execFileSync } = require('child_process');

function findJdk() {
    const candidates = [];
    if (process.env.JAVA_HOME) candidates.push(path.join(process.env.JAVA_HOME, 'bin'));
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

function walkJavaFiles(dir, out = []) {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walkJavaFiles(full, out);
        else if (entry.name.endsWith('.java')) out.push(full);
    }
    return out;
}

function inferWidgetType(idName, code) {
    // Direct declaration: EditText foo = findViewById(R.id.bar)
    const inlineRe = new RegExp(
        '(EditText|TextView|Button|Switch|CheckBox|RadioButton|ListView|ProgressBar|SeekBar)[^;\\n]*\\bfindViewById\\s*\\(\\s*R\\.id\\.' + idName + '\\b'
    );
    const m1 = code.match(inlineRe);
    if (m1) return m1[1];

    // Field assignment: varName = findViewById(R.id.bar) + field declaration
    const assignRe = new RegExp('([A-Za-z_][A-Za-z0-9_]*)\\s*=\\s*findViewById\\s*\\(\\s*R\\.id\\.' + idName + '\\b');
    const m2 = code.match(assignRe);
    if (m2) {
        const varName = m2[1];
        const fieldRe = new RegExp('\\b(EditText|TextView|Button|Switch|CheckBox|RadioButton|ListView|ProgressBar|SeekBar)\\b[^;]*\\b' + varName + '\\b');
        const m3 = code.match(fieldRe);
        if (m3) return m3[1];
    }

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

function inferWidgetsFromCode(code) {
    const widgets = [];
    const seen = new Set();

    const idRegex = /\bR\.id\.([A-Za-z_][A-Za-z0-9_]*)\b/g;
    let m;
    while ((m = idRegex.exec(code)) !== null) {
        const id = m[1];
        if (seen.has(id)) continue;
        seen.add(id);
        const type = inferWidgetType(id, code);
        widgets.push({
            id,
            type,
            text: type === 'EditText' ? '10' : (type === 'Button' ? id : (type === 'TextView' ? 'Sonuç' : id)),
            hint: type === 'EditText' ? id : '',
            checked: type === 'Switch',
            onClick: '',
            visibility: 0,
            enabled: true
        });
    }

    // Discover XML-style public void <method>(View view) handlers and ensure each has a Button
    const handlerRegex = /\bpublic\s+void\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(\s*View\s+[A-Za-z_][A-Za-z0-9_]*\s*\)/g;
    const handlers = [];
    while ((m = handlerRegex.exec(code)) !== null) {
        if (m[1] !== 'onClick') handlers.push(m[1]);
    }

    for (const fn of handlers) {
        const existingBtn = widgets.find(w => w.type === 'Button' && (!w.onClick || w.onClick === fn));
        if (existingBtn) {
            existingBtn.onClick = fn;
        } else {
            const btnId = 'button_' + fn;
            if (!seen.has(btnId)) {
                seen.add(btnId);
                widgets.push({
                    id: btnId,
                    type: 'Button',
                    text: fn.charAt(0).toUpperCase() + fn.slice(1),
                    hint: '',
                    checked: false,
                    onClick: fn,
                    visibility: 0,
                    enabled: true
                });
            }
        }
    }

    // If quick snippet with no R.id.* references, provide standard starter inputs
    if (widgets.length === 0 && !/\bclass\s+[A-Za-z_]/.test(code)) {
        return [
            { id: 'editText_S1', type: 'EditText', text: '10', hint: '1. Sayı', checked: false, onClick: '', visibility: 0, enabled: true },
            { id: 'editText_S2', type: 'EditText', text: '20', hint: '2. Sayı', checked: false, onClick: '', visibility: 0, enabled: true },
            { id: 'switch_1', type: 'Switch', text: 'Örnek Switch', hint: '', checked: true, onClick: '', visibility: 0, enabled: true },
            { id: 'button_Calistir', type: 'Button', text: 'Kodu Çalıştır', hint: '', checked: false, onClick: 'runSnippet', visibility: 0, enabled: true },
            { id: 'textView_Sonuc', type: 'TextView', text: 'Sonuç burada', hint: '', checked: false, onClick: '', visibility: 0, enabled: true }
        ];
    }

    return widgets;
}

function turkishHintForError(msg) {
    const m = msg.toLowerCase();
    if (m.includes("';' expected")) return 'Satır sonuna noktalı virgül (;) koymayı unutmuş olabilirsin.';
    if (m.includes('reached end of file while parsing')) return 'Açtığın { süslü parantezlerden biri kapatılmamış.';
    if (m.includes('missing return statement')) return 'void olmayan bir metot mutlaka return ...; ile değer döndürmelidir.';
    if (m.includes('incompatible types')) return 'Değişken tipi uyuşmuyor (ör. String -> int için Integer.parseInt(...) gerekir).';
    if (m.includes('cannot find symbol')) return 'Değişken/metot adı yanlış yazılmış (büyük-küçük harf duyarlıdır) veya import eksik olabilir.';
    if (m.includes('unclosed string literal')) return 'Çift tırnak (") açılmış ama kapatılmamış.';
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

function detectStaticWarnings(code) {
    const warnings = [];
    if (/(==|!=)\s*"[^"]*"|"[^"]*"\s*(==|!=)/.test(code)) {
        warnings.push('String karşılaştırmasında == yerine .equals() kullanmalısın!');
    }
    return warnings;
}

class AndroidRunner {
    constructor(sdkSrcDir) {
        this.jdk = findJdk();
        this.sdkSrcDir = sdkSrcDir;
        const baseCache = path.join(os.tmpdir(), 'mobil-uygulamalar-lab-vscode');
        this.sdkBuildDir = path.join(baseCache, 'sdk-build');
        this.cacheDir = path.join(baseCache, 'builds');
        this.sdkReady = false;
    }

    ensureSdkCompiled() {
        if (this.sdkReady) return;
        fs.mkdirSync(this.sdkBuildDir, { recursive: true });
        fs.mkdirSync(this.cacheDir, { recursive: true });

        const srcFiles = walkJavaFiles(this.sdkSrcDir);
        const runnerClass = path.join(this.sdkBuildDir, 'com', 'lab', 'LabRunner.class');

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
            execFileSync(this.jdk.javac, ['-encoding', 'UTF-8', '-d', this.sdkBuildDir, ...srcFiles], {
                stdio: 'pipe',
                windowsHide: true
            });
        }
        this.sdkReady = true;
    }

    prepareSources(rawCode, widgetsInput) {
        const hasClassDecl = /\bclass\s+[A-Za-z_][A-Za-z0-9_]*/.test(rawCode);
        const isSnippet = !hasClassDecl;

        const ALLOWED = ['EditText', 'TextView', 'Button', 'Switch', 'CheckBox', 'RadioButton', 'ListView', 'ProgressBar', 'SeekBar'];
        const widgets = Array.isArray(widgetsInput) && widgetsInput.length > 0
            ? widgetsInput.map(w => ({
                id: String(w.id || '').replace(/[^A-Za-z0-9_]/g, '') || 'view_1',
                type: ALLOWED.includes(w.type) ? w.type : 'TextView',
                text: w.text !== undefined ? String(w.text) : '',
                hint: w.hint !== undefined ? String(w.hint) : '',
                checked: Boolean(w.checked),
                onClick: String(w.onClick || '').replace(/[^A-Za-z0-9_]/g, ''),
                visibility: Number.isFinite(w.visibility) ? w.visibility : 0,
                enabled: w.enabled !== false,
                progress: Number.isFinite(Number(w.progress)) ? Number(w.progress) : 0,
                max: Number.isFinite(Number(w.max)) && Number(w.max) > 0 ? Number(w.max) : 100
            }))
            : inferWidgetsFromCode(rawCode);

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
            finalJavaSource = header + '\n' + rawCode + '\n    }\n}\n';
        } else {
            const cleaned = rawCode.replace(/^\s*package\s+[A-Za-z0-9_.]+\s*;/m, '// package stripped');
            const pubMatch = cleaned.match(/\bpublic\s+class\s+([A-Za-z_][A-Za-z0-9_]*)/);
            if (pubMatch) mainClassName = pubMatch[1];
            else {
                const anyMatch = cleaned.match(/\bclass\s+([A-Za-z_][A-Za-z0-9_]*)/);
                if (anyMatch) mainClassName = anyMatch[1];
            }
            finalJavaSource = cleaned;
        }

        return { isSnippet, mainClassName, mainFileName: mainClassName + '.java', finalJavaSource, rSource, lineOffset, widgets: idAssignments };
    }

    run(code, widgets, action = 'RUN') {
        return new Promise((resolve) => {
            const startMs = Date.now();
            try {
                this.ensureSdkCompiled();
            } catch (err) {
                return resolve({
                    ok: false,
                    stage: 'sdk',
                    durationMs: Date.now() - startMs,
                    compileErrors: [{ file: 'SDK', line: 1, severity: 'error', message: 'JDK/javac bulunamadı veya SDK derlenemedi: ' + err.message, snippet: '', hint: 'JDK veya Android Studio JBR kurulu olmalıdır.' }],
                    runtimeError: null,
                    toasts: [],
                    logs: [],
                    warnings: [],
                    stdout: '',
                    views: widgets || []
                });
            }

            const staticWarnings = detectStaticWarnings(code);
            const prep = this.prepareSources(code, widgets);
            const hash = crypto.createHash('sha256')
                .update(prep.mainFileName + '\0' + prep.finalJavaSource + '\0' + prep.rSource)
                .digest('hex')
                .slice(0, 16);

            const buildDir = path.join(this.cacheDir, hash);
            const classesDir = path.join(buildDir, 'classes');
            const mainJavaPath = path.join(buildDir, prep.mainFileName);
            const rJavaPath = path.join(buildDir, 'R.java');
            const mainClassPath = path.join(classesDir, prep.mainClassName + '.class');
            fs.mkdirSync(classesDir, { recursive: true });

            const executeCompiled = (cachedCompile) => {
                const stateFile = path.join(buildDir, `state_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.txt`);
                const stateLines = prep.widgets.map(w => [
                    w.type, w.idInt, w.id,
                    Buffer.from(w.text, 'utf8').toString('base64'),
                    Buffer.from(w.hint, 'utf8').toString('base64'),
                    String(w.checked), w.onClick, w.visibility, String(w.enabled), String(w.progress || 0), String(w.max || 100)
                ].join('|'));
                fs.writeFileSync(stateFile, stateLines.join('\n'), 'utf8');

                const cp = `${this.sdkBuildDir}${path.delimiter}${classesDir}`;
                const runnerAction = prep.isSnippet ? 'RUN' : (action || 'RUN');

                execFile(this.jdk.java, [
                    '-Dfile.encoding=UTF-8',
                    '-Dstdout.encoding=UTF-8',
                    '-Dstderr.encoding=UTF-8',
                    '-cp', cp,
                    'com.lab.LabRunner',
                    stateFile,
                    prep.mainClassName,
                    runnerAction
                ], { timeout: 4000, maxBuffer: 2 * 1024 * 1024, windowsHide: true }, (runErr, stdout, stderr) => {
                    try { fs.unlinkSync(stateFile); } catch (_) {}
                    const durationMs = Date.now() - startMs;

                    if (runErr && runErr.killed) {
                        return resolve({
                            ok: false, stage: 'runtime', cachedCompile, durationMs,
                            compileErrors: [],
                            runtimeError: 'Zaman aşımı (4 sn): Kodda sonsuz döngü olabilir (ör. while içinde sayaç artırılmamış).',
                            toasts: [], logs: [], warnings: staticWarnings, stdout: '', views: prep.widgets
                        });
                    }

                    const marker = '__LAB_RESULT_JSON__';
                    const idx = stdout.lastIndexOf(marker);
                    if (idx === -1) {
                        return resolve({
                            ok: false, stage: 'runtime', cachedCompile, durationMs,
                            compileErrors: [],
                            runtimeError: (stderr || stdout || (runErr && runErr.message) || 'Bilinmeyen çalışma hatası').trim(),
                            toasts: [], logs: [], warnings: staticWarnings, stdout: '', views: prep.widgets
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
                            warnings: [...staticWarnings, ...(parsed.warnings || [])],
                            stdout: parsed.stdout || '',
                            views: parsed.views || prep.widgets
                        });
                    } catch (e) {
                        return resolve({
                            ok: false, stage: 'runtime', cachedCompile, durationMs,
                            compileErrors: [], runtimeError: 'Çıktı ayrıştırma hatası: ' + e.message,
                            toasts: [], logs: [], warnings: staticWarnings, stdout, views: prep.widgets
                        });
                    }
                });
            };

            if (fs.existsSync(mainClassPath)) {
                return executeCompiled(true);
            }

            fs.writeFileSync(mainJavaPath, prep.finalJavaSource, 'utf8');
            fs.writeFileSync(rJavaPath, prep.rSource, 'utf8');
            execFile(this.jdk.javac, [
                '-encoding', 'UTF-8',
                '-cp', this.sdkBuildDir,
                '-d', classesDir,
                rJavaPath,
                mainJavaPath
            ], { timeout: 10000, maxBuffer: 2 * 1024 * 1024, windowsHide: true }, (compErr, stdout, stderr) => {
                if (compErr) {
                    return resolve({
                        ok: false, stage: 'compile', cachedCompile: false,
                        durationMs: Date.now() - startMs,
                        compileErrors: parseJavacErrors(stderr || compErr.message, prep.lineOffset, prep.mainFileName),
                        runtimeError: null, toasts: [], logs: [], warnings: staticWarnings, stdout: '', views: prep.widgets
                    });
                }
                executeCompiled(false);
            });
        });
    }
}

module.exports = { AndroidRunner, inferWidgetsFromCode };
