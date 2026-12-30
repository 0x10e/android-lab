const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { findJdk } = require('./sdkLocator');
const { asciiPath } = require('./asciiPath');
const { lessonEnv } = require('./sqlite');
const { L } = require('./language');
const { compileSdk, compileSdkSync } = require('./sdkCompiler');
const { parseLayoutXml } = require('./xmlLayout');

function inferWidgetType(idName, code) {
    const inlineRe = new RegExp(
        '(EditText|TextView|Button|Switch|CheckBox|RadioButton|RadioGroup|ListView|Spinner|ProgressBar|SeekBar|ImageView)[^;\\n]*\\bfindViewById\\s*\\(\\s*R\\.id\\.' + idName + '\\b'
    );
    const m1 = code.match(inlineRe);
    if (m1) return m1[1];

    const assignRe = new RegExp('([A-Za-z_][A-Za-z0-9_]*)\\s*=\\s*findViewById\\s*\\(\\s*R\\.id\\.' + idName + '\\b');
    const m2 = code.match(assignRe);
    if (m2) {
        const varName = m2[1];
        const fieldRe = new RegExp('\\b(EditText|TextView|Button|Switch|CheckBox|RadioButton|RadioGroup|ListView|Spinner|ProgressBar|SeekBar|ImageView)\\b[^;]*\\b' + varName + '\\b');
        const m3 = code.match(fieldRe);
        if (m3) return m3[1];
    }

    const lower = idName.toLowerCase();
    if (lower.includes('edit') || lower.startsWith('et')) return 'EditText';
    if (lower.includes('switch') || lower.startsWith('sw')) return 'Switch';
    if (lower.includes('check') || lower.startsWith('cb')) return 'CheckBox';
    if (lower.includes('radiogroup') || lower.startsWith('rg')) return 'RadioGroup';
    if (lower.includes('radio') || lower.startsWith('rb')) return 'RadioButton';
    if (lower.includes('spinner') || lower.startsWith('sp')) return 'Spinner';
    if (lower.includes('list') || lower.startsWith('lv')) return 'ListView';
    if (lower.includes('seek') || lower.startsWith('sb')) return 'SeekBar';
    if (lower.includes('progress') || lower.startsWith('pb')) return 'ProgressBar';
    if (lower.includes('image') || lower.startsWith('img') || lower.startsWith('iv')) return 'ImageView';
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
            text: type === 'EditText' ? '10' : (type === 'Button' ? id : (type === 'TextView' ? L('Sonuç', 'Result') : id)),
            hint: type === 'EditText' ? id : '',
            checked: type === 'Switch',
            onClick: '',
            visibility: 0,
            enabled: true,
            progress: 0,
            max: 100
        });
    }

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
                    enabled: true,
                    progress: 0,
                    max: 100
                });
            }
        }
    }

    if (widgets.length === 0 && !/\bclass\s+[A-Za-z_]/.test(code)) {
        return [
            { id: 'editText_S1', type: 'EditText', text: '10', hint: L('1. Sayı', 'Number 1'), checked: false, onClick: '', visibility: 0, enabled: true, progress: 0, max: 100 },
            { id: 'editText_S2', type: 'EditText', text: '20', hint: L('2. Sayı', 'Number 2'), checked: false, onClick: '', visibility: 0, enabled: true, progress: 0, max: 100 },
            { id: 'switch_1', type: 'Switch', text: L('Örnek Switch', 'Sample switch'), hint: '', checked: true, onClick: '', visibility: 0, enabled: true, progress: 0, max: 100 },
            { id: 'button_Calistir', type: 'Button', text: L('Kodu Çalıştır', 'Run the code'), hint: '', checked: false, onClick: 'runSnippet', visibility: 0, enabled: true, progress: 0, max: 100 },
            { id: 'textView_Sonuc', type: 'TextView', text: L('Sonuç burada', 'Result'), hint: '', checked: false, onClick: '', visibility: 0, enabled: true, progress: 0, max: 100 }
        ];
    }

    return widgets;
}

function turkishHintForError(msg) {
    const m = msg.toLowerCase();
    if (m.includes("';' expected")) return L('Satır sonuna noktalı virgül (;) koymayı unutmuş olabilirsin.', 'A semicolon (;) may be missing at the end of the line.');
    if (m.includes('reached end of file while parsing')) return L('Açtığın { süslü parantezlerden biri kapatılmamış.', 'One of the opened braces { is not closed.');
    if (m.includes('missing return statement')) return L('void olmayan bir metot mutlaka return ...; ile değer döndürmelidir.', 'A method that is not void must return a value with return ...;');
    if (m.includes('incompatible types')) return L('Değişken tipi uyuşmuyor (ör. String -> int için Integer.parseInt(...) gerekir).', 'The types do not match (for example, String -> int needs Integer.parseInt(...)).');
    if (m.includes('cannot find symbol')) return L('Değişken/metot adı yanlış yazılmış (büyük-küçük harf duyarlıdır) veya import eksik olabilir.', 'The name may be misspelled (upper and lower case matter) or an import is missing.');
    if (m.includes('unclosed string literal')) return L('Çift tırnak (") açılmış ama kapatılmamış.', 'A double quote (") is not closed.');
    return '';
}

function parseJavacErrors(stderr, lineOffset, mainFileName) {
    const lines = stderr.split(/\r?\n/);
    const errors = [];
    const re = /^(.+?\.java):(\d+):\s*(error|warning):\s*(.+)$/;
    for (let i = 0; i < lines.length; i++) {
        const match = lines[i].match(re);
        if (match) {
            const filePath = match[1].trim();
            const file = path.basename(filePath);
            const rawLine = Number(match[2]);
            const adjustedLine = file === mainFileName ? Math.max(1, rawLine - lineOffset) : rawLine;
            const detail = [];
            if (lines[i + 1] && !re.test(lines[i + 1])) detail.push(lines[i + 1]);
            if (lines[i + 2] && lines[i + 2].includes('^')) detail.push(lines[i + 2]);
            errors.push({
                filePath,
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
        warnings.push(L('String karşılaştırmasında == yerine .equals() kullanmalısın!', 'Use .equals() instead of == to compare Strings.'));
    }
    return warnings;
}

const ALLOWED_TYPES = [
    'EditText', 'TextView', 'Button', 'Switch', 'CheckBox',
    'RadioButton', 'RadioGroup', 'ListView', 'Spinner',
    'ProgressBar', 'SeekBar', 'ImageView'
];

class AndroidRunner {
    constructor(sdkSrcDir, customJdkPath = '') {
        this.customJdkPath = customJdkPath;
        this.jdk = findJdk(customJdkPath);
        this.sdkSrcDir = sdkSrcDir;
        const temp = path.join(os.tmpdir(), 'android-lab-vscode');
        fs.mkdirSync(temp, { recursive: true });
        const baseCache = asciiPath(temp);
        this.sdkBuildDir = path.join(baseCache, 'sdk-build');
        this.cacheDir = path.join(baseCache, 'builds');
        this.sdkReady = false;
    }

    refreshJdk(customJdkPath = '') {
        this.customJdkPath = customJdkPath;
        this.jdk = findJdk(customJdkPath);
        this.sdkReady = false;
    }

    ensureSdkCompiled() {
        if (this.sdkReady) return;
        fs.mkdirSync(this.cacheDir, { recursive: true });
        compileSdkSync(this.jdk.javac, this.sdkSrcDir, this.sdkBuildDir);
        this.sdkReady = true;
    }

    /** Same work without blocking the editor. */
    async prepareSdk() {
        if (this.sdkReady) return;
        fs.mkdirSync(this.cacheDir, { recursive: true });
        await compileSdk(this.jdk.javac, this.sdkSrcDir, this.sdkBuildDir);
        this.sdkReady = true;
    }

    normalizeWidgets(widgetsInput, rawCode) {
        const widgets = Array.isArray(widgetsInput) && widgetsInput.length > 0
            ? widgetsInput.map(w => ({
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
                    enabled: true,
                    progress: 0,
                    max: 100
                });
            }
        }
        return widgets;
    }

    generateRSource({ packageName = '', layoutNames = ['activity_main'], allIdNames = [], stringEntries = [], drawableNames = [] }) {
        const rLines = [];
        if (packageName) rLines.push(`package ${packageName};`, '');
        rLines.push('public final class R {');
        rLines.push('    public static final class layout {');
        const uniqLayouts = [...new Set(['activity_main', ...layoutNames])];
        uniqLayouts.forEach((l, i) => {
            rLines.push(`        public static final int ${l.replace(/[^A-Za-z0-9_]/g, '_')} = ${1000 + i};`);
        });
        rLines.push('    }');

        rLines.push('    public static final class id {');
        allIdNames.forEach((idObj) => {
            rLines.push(`        public static final int ${idObj.id} = ${idObj.idInt};`);
        });
        rLines.push('    }');

        rLines.push('    public static final class string {');
        stringEntries.forEach((se) => {
            rLines.push(`        public static final int ${se.key} = ${se.idInt};`);
        });
        rLines.push('    }');

        rLines.push('    public static final class drawable {');
        const uniqDrawables = [...new Set(['ic_launcher', ...drawableNames])];
        uniqDrawables.forEach((d, i) => {
            rLines.push(`        public static final int ${d.replace(/[^A-Za-z0-9_]/g, '_')} = ${4000 + i};`);
        });
        rLines.push('    }');
        rLines.push('}');
        return rLines.join('\n') + '\n';
    }

    prepareSources(rawCode, widgetsInput, opts = {}) {
        const project = opts.project || null;
        const activeFilePath = opts.activeFilePath || '';
        const hasClassDecl = /\bclass\s+[A-Za-z_][A-Za-z0-9_]*/.test(rawCode);
        const isSnippet = !hasClassDecl;

        const widgets = this.normalizeWidgets(widgetsInput, rawCode);

        // Multi-file Android Project Mode (real package + all src/*.java + all layouts + strings.xml)
        if (project && !isSnippet) {
            const pkgMatch = rawCode.match(/^\s*package\s+([A-Za-z0-9_.]+)\s*;/m);
            const packageName = pkgMatch ? pkgMatch[1] : project.packageName;

            let simpleClassName = 'MainActivity';
            const pubMatch = rawCode.match(/\bpublic\s+class\s+([A-Za-z_][A-Za-z0-9_]*)/);
            if (pubMatch) simpleClassName = pubMatch[1];
            else {
                const anyMatch = rawCode.match(/\bclass\s+([A-Za-z_][A-Za-z0-9_]*)/);
                if (anyMatch) simpleClassName = anyMatch[1];
            }
            const fqMainClass = packageName ? `${packageName}.${simpleClassName}` : simpleClassName;

            // Gather ALL R.id.* across all project layouts & Java files so every class compiles!
            const idMap = new Map();
            const activeWidgetsAssigned = [];
            let nextId = 2001;
            for (const w of widgets) {
                const idInt = nextId++;
                idMap.set(w.id, idInt);
                activeWidgetsAssigned.push({ ...w, idInt });
            }

            const layoutNames = (project.layouts || []).map(l => l.name);
            for (const lay of (project.layouts || [])) {
                try {
                    const xml = fs.readFileSync(lay.fullPath, 'utf8');
                    const parsedW = parseLayoutXml(xml, project.strings || {});
                    for (const pw of parsedW) {
                        if (!idMap.has(pw.id)) idMap.set(pw.id, nextId++);
                    }
                } catch (_) {}
            }

            const sources = [];
            const normActive = activeFilePath ? path.normalize(activeFilePath).toLowerCase() : '';
            let includedActive = false;

            for (const jf of (project.javaFiles || [])) {
                const isAct = normActive && path.normalize(jf).toLowerCase() === normActive;
                const content = isAct ? rawCode : fs.readFileSync(jf, 'utf8');
                if (isAct) includedActive = true;
                const rel = path.relative(project.srcDir, jf);
                sources.push({ relPath: rel, content, origPath: jf });

                const idRe = /\bR\.id\.([A-Za-z_][A-Za-z0-9_]*)\b/g;
                let im;
                while ((im = idRe.exec(content)) !== null) {
                    if (!idMap.has(im[1])) idMap.set(im[1], nextId++);
                }
            }

            if (!includedActive) {
                const rel = path.join(...packageName.split('.'), `${simpleClassName}.java`);
                sources.push({ relPath: rel, content: rawCode, origPath: activeFilePath || `${simpleClassName}.java` });
            }

            const stringEntries = Object.entries(project.strings || {}).map(([k, v], i) => ({
                key: k.replace(/[^A-Za-z0-9_]/g, '_'),
                value: v,
                idInt: 3001 + i
            }));

            const drawableDir = path.join(project.resDir, 'drawable');
            const drawableNames = fs.existsSync(drawableDir)
                ? fs.readdirSync(drawableDir).map(f => path.parse(f).name)
                : [];

            const allIdNames = [...idMap.entries()].map(([id, idInt]) => ({ id, idInt }));
            const rSource = this.generateRSource({
                packageName,
                layoutNames,
                allIdNames,
                stringEntries,
                drawableNames
            });
            const rRelPath = path.join(...packageName.split('.'), 'R.java');
            sources.push({ relPath: rRelPath, content: rSource, origPath: rRelPath });

            return {
                isSnippet: false,
                isProject: true,
                mainClassName: fqMainClass,
                mainFileName: `${simpleClassName}.java`,
                sources,
                lineOffset: 0,
                widgets: activeWidgetsAssigned,
                stringEntries
            };
        }

        // Single-file / Quick-Snippet Mode (backwards compatible with the lesson examples)
        const idAssignments = widgets.map((w, idx) => ({ ...w, idInt: 2001 + idx }));
        const layoutRefs = ['activity_main'];
        const layRe = /\bR\.layout\.([A-Za-z_][A-Za-z0-9_]*)\b/g;
        let lm;
        while ((lm = layRe.exec(rawCode)) !== null) layoutRefs.push(lm[1]);

        const rSource = this.generateRSource({
            packageName: '',
            layoutNames: layoutRefs,
            allIdNames: idAssignments.map(w => ({ id: w.id, idInt: w.idInt })),
            stringEntries: [],
            drawableNames: ['ic_launcher']
        });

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
                'import android.content.*;',
                'import android.app.AlertDialog;',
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

        return {
            isSnippet,
            isProject: false,
            mainClassName,
            mainFileName: `${mainClassName}.java`,
            sources: [
                { relPath: 'R.java', content: rSource, origPath: 'R.java' },
                { relPath: `${mainClassName}.java`, content: finalJavaSource, origPath: activeFilePath || `${mainClassName}.java` }
            ],
            lineOffset,
            widgets: idAssignments,
            stringEntries: []
        };
    }

    run(code, widgets, action = 'RUN', opts = {}) {
        return new Promise((resolve) => {
            const startMs = Date.now();
            try {
                this.ensureSdkCompiled();
            } catch (err) {
                return resolve({
                    ok: false,
                    stage: 'sdk',
                    durationMs: Date.now() - startMs,
                    compileErrors: [{ file: 'SDK', line: 1, severity: 'error', message: L('JDK/javac bulunamadı veya SDK derlenemedi: ', 'JDK/javac was not found or the SDK could not be compiled: ') + err.message, snippet: '', hint: L('JDK 17+ kurulu olmalı veya androidLab.jdkPath ayarlanmalıdır.', 'Install JDK 17 or newer, or set androidLab.jdkPath.') }],
                    runtimeError: null,
                    toasts: [],
                    logs: [],
                    dialogs: [],
                    navigation: null,
                    warnings: [],
                    stdout: '',
                    views: widgets || []
                });
            }

            const staticWarnings = detectStaticWarnings(code);
            const prep = this.prepareSources(code, widgets, opts);

            const hasher = crypto.createHash('sha256');
            hasher.update(prep.mainClassName + '\0');
            for (const s of prep.sources) {
                hasher.update(s.relPath + '\0' + s.content + '\0');
            }
            const hash = hasher.digest('hex').slice(0, 16);

            const buildDir = path.join(this.cacheDir, hash);
            const srcOutDir = path.join(buildDir, 'src');
            const classesDir = path.join(buildDir, 'classes');
            const mainClassRel = prep.mainClassName.split('.').join(path.sep) + '.class';
            const mainClassPath = path.join(classesDir, mainClassRel);
            fs.mkdirSync(classesDir, { recursive: true });

            const executeCompiled = (cachedCompile) => {
                const stateFile = path.join(buildDir, `state_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.txt`);
                const stateLines = [];

                // String resources
                for (const se of (prep.stringEntries || [])) {
                    stateLines.push(`S|${se.idInt}|${se.key}|${Buffer.from(se.value || '', 'utf8').toString('base64')}`);
                }
                // Incoming Intent extras
                if (opts.extras && typeof opts.extras === 'object') {
                    for (const [k, v] of Object.entries(opts.extras)) {
                        stateLines.push(`E|${k}|${Buffer.from(String(v == null ? '' : v), 'utf8').toString('base64')}`);
                    }
                }
                // Persisted SharedPreferences
                if (opts.prefs && typeof opts.prefs === 'object') {
                    for (const [pName, kvMap] of Object.entries(opts.prefs)) {
                        if (!kvMap || typeof kvMap !== 'object') continue;
                        for (const [k, v] of Object.entries(kvMap)) {
                            stateLines.push(`P|${pName}|${k}|string|${Buffer.from(String(v == null ? '' : v), 'utf8').toString('base64')}`);
                        }
                    }
                }
                // Widgets
                for (const w of prep.widgets) {
                    stateLines.push([
                        w.type, w.idInt, w.id,
                        Buffer.from(w.text, 'utf8').toString('base64'),
                        Buffer.from(w.hint, 'utf8').toString('base64'),
                        String(w.checked), w.onClick, w.visibility, String(w.enabled), String(w.progress || 0), String(w.max || 100)
                    ].join('|'));
                }
                fs.writeFileSync(stateFile, stateLines.join('\n'), 'utf8');

                const cp = `${this.sdkBuildDir}${path.delimiter}${classesDir}`;
                const runnerAction = prep.isSnippet ? 'RUN' : (action || 'RUN');
                const env = lessonEnv(buildDir, runnerAction);

                execFile(this.jdk.java, [
                    '-Dfile.encoding=UTF-8',
                    '-Dstdout.encoding=UTF-8',
                    '-Dstderr.encoding=UTF-8',
                    '-cp', cp,
                    'com.lab.LabRunner',
                    stateFile,
                    prep.mainClassName,
                    runnerAction
                ], { timeout: 4000, maxBuffer: 2 * 1024 * 1024, windowsHide: true, env }, (runErr, stdout, stderr) => {
                    try { fs.unlinkSync(stateFile); } catch (_) {}
                    const durationMs = Date.now() - startMs;

                    if (runErr && runErr.killed) {
                        return resolve({
                            ok: false, stage: 'runtime', cachedCompile, durationMs,
                            compileErrors: [],
                            runtimeError: L('Zaman aşımı (4 sn): Kodda sonsuz döngü olabilir (ör. while içinde sayaç artırılmamış).', 'Timeout (4 s): the code may contain an endless loop.'),
                            toasts: [], logs: [], dialogs: [], navigation: null, warnings: staticWarnings, stdout: '', views: prep.widgets
                        });
                    }

                    const marker = '__LAB_RESULT_JSON__';
                    const idx = stdout.lastIndexOf(marker);
                    if (idx === -1) {
                        return resolve({
                            ok: false, stage: 'runtime', cachedCompile, durationMs,
                            compileErrors: [],
                            runtimeError: (stderr || stdout || (runErr && runErr.message) || L('Bilinmeyen çalışma hatası', 'Unknown runtime error')).trim(),
                            toasts: [], logs: [], dialogs: [], navigation: null, warnings: staticWarnings, stdout: '', views: prep.widgets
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
                            title: parsed.title || '',
                            finished: Boolean(parsed.finished),
                            navigation: parsed.navigation || null,
                            dialogs: parsed.dialogs || [],
                            prefs: parsed.prefs || {},
                            toasts: parsed.toasts || [],
                            logs: parsed.logs || [],
                            warnings: [...staticWarnings, ...(parsed.warnings || [])],
                            stdout: parsed.stdout || '',
                            views: parsed.views || prep.widgets
                        });
                    } catch (e) {
                        return resolve({
                            ok: false, stage: 'runtime', cachedCompile, durationMs,
                            compileErrors: [], runtimeError: L('Çıktı ayrıştırma hatası: ', 'Could not read the output: ') + e.message,
                            toasts: [], logs: [], dialogs: [], navigation: null, warnings: staticWarnings, stdout, views: prep.widgets
                        });
                    }
                });
            };

            if (fs.existsSync(mainClassPath)) {
                return executeCompiled(true);
            }

            const writtenFiles = [];
            for (const s of prep.sources) {
                const dest = path.join(srcOutDir, s.relPath);
                fs.mkdirSync(path.dirname(dest), { recursive: true });
                fs.writeFileSync(dest, s.content, 'utf8');
                writtenFiles.push(dest);
            }

            execFile(this.jdk.javac, [
                '-encoding', 'UTF-8',
                '-cp', this.sdkBuildDir,
                '-d', classesDir,
                ...writtenFiles
            ], { timeout: 12000, maxBuffer: 2 * 1024 * 1024, windowsHide: true }, (compErr, stdout, stderr) => {
                if (compErr) {
                    return resolve({
                        ok: false, stage: 'compile', cachedCompile: false,
                        durationMs: Date.now() - startMs,
                        compileErrors: parseJavacErrors(stderr || compErr.message, prep.lineOffset, prep.mainFileName),
                        runtimeError: null, toasts: [], logs: [], dialogs: [], navigation: null, warnings: staticWarnings, stdout: '', views: prep.widgets
                    });
                }
                executeCompiled(false);
            });
        });
    }
}

module.exports = { AndroidRunner, inferWidgetsFromCode };
