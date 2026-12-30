const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { AndroidRunner, inferWidgetsFromCode } = require('./lib/androidRunner');
const { getPhoneWebviewHtml } = require('./lib/phoneHtml');
const { locateToolchain, formatDoctorReport } = require('./lib/sdkLocator');
const { parseLayoutXml, appendWidgetToXml, removeWidgetFromXml } = require('./lib/xmlLayout');
const { detectAndroidProject } = require('./lib/projectManager');
const { textDiff } = require('./lib/studioEngine');
const { StudioLanguage, ranger, docText, keyOf } = require('./lib/studioLanguage');
const { StudioPanels } = require('./lib/studioPanels');
const { StudioDebug } = require('./lib/debugAdapter');
const { L, setLanguage } = require('./lib/language');

const {
    listDevices,
    listAvds,
    launchEmulator,
    installAndLaunchApk,
    connectWirelessAdb,
    captureScreenshot,
    uninstallApp,
    startLogcatStream
} = require('./lib/adbManager');

class ExampleItem extends vscode.TreeItem {
    constructor(label, collapsibleState, meta = {}) {
        super(label, collapsibleState);
        this.meta = meta;
        if (meta.example) {
            this.description = meta.example.page || meta.example.unit;
            this.tooltip = `${meta.example.title}\n${meta.example.subtitle}\n${meta.example.examTip || ''}`;
            this.contextValue = 'example';
            this.iconPath = new vscode.ThemeIcon('file-code');
            this.command = {
                command: 'androidLab.openExample',
                title: L('Örneği Aç', 'Open Example'),
                arguments: [meta.example]
            };
        } else {
            this.iconPath = new vscode.ThemeIcon('folder');
        }
    }
}

class ExamplesTreeProvider {
    constructor(getExamplesDir) {
        this.getExamplesDir = getExamplesDir;
        this._onDidChangeTreeData = new vscode.EventEmitter();
        this.onDidChangeTreeData = this._onDidChangeTreeData.event;
        this.examples = [];
    }

    refresh() {
        this.load();
        this._onDidChangeTreeData.fire();
    }

    load() {
        const dir = this.getExamplesDir();
        const indexPath = path.join(dir, 'index.json');
        if (!fs.existsSync(indexPath)) {
            this.examples = [];
            return;
        }
        try {
            const list = JSON.parse(fs.readFileSync(indexPath, 'utf8'));
            this.examples = list.map(ex => {
                const fullPath = path.join(dir, ex.file);
                const code = fs.existsSync(fullPath) ? fs.readFileSync(fullPath, 'utf8') : '';
                return { ...ex, fullPath, code };
            });
        } catch (_) {
            this.examples = [];
        }
    }

    getExamples() {
        if (this.examples.length === 0) this.load();
        return this.examples;
    }

    getTreeItem(el) { return el; }

    getChildren(el) {
        const all = this.getExamples();
        if (!el) {
            const units = [...new Set(all.map(e => e.unit))];
            return units.map(u => new ExampleItem(`${u} (${all.filter(e => e.unit === u).length})`, vscode.TreeItemCollapsibleState.Collapsed, { unit: u }));
        }
        if (el.meta.unit) {
            return all
                .filter(e => e.unit === el.meta.unit)
                .map(ex => new ExampleItem(ex.title, vscode.TreeItemCollapsibleState.None, { example: ex }));
        }
        return [];
    }
}

class ProjectTreeProvider {
    constructor(getProject) {
        this.getProject = getProject;
        this._onDidChangeTreeData = new vscode.EventEmitter();
        this.onDidChangeTreeData = this._onDidChangeTreeData.event;
    }

    refresh() {
        this._onDidChangeTreeData.fire();
    }

    getTreeItem(el) { return el; }

    getChildren(el) {
        const proj = this.getProject();
        if (!proj) {
            if (el) return [];
            const createItem = new vscode.TreeItem(L('Yeni Android Projesi Oluştur', 'Create New Android Project'), vscode.TreeItemCollapsibleState.None);
            createItem.description = L('Gradle gerekmez', 'No Gradle needed');
            createItem.iconPath = new vscode.ThemeIcon('folder-library');
            createItem.command = { command: 'androidLab.newAndroidProject', title: L('Yeni Android Projesi Oluştur', 'Create New Android Project') };

            const docItem = new vscode.TreeItem(L('SDK & JDK Ortam Kontrolü', 'Check SDK & JDK'), vscode.TreeItemCollapsibleState.None);
            docItem.description = 'aapt2 / d8 / adb / emulator';
            docItem.iconPath = new vscode.ThemeIcon('pulse');
            docItem.command = { command: 'androidLab.checkEnvironment', title: L('Ortam Kontrolü', 'Check Setup') };

            return [createItem, docItem];
        }

        if (!el) {
            const items = [];
            const summary = new vscode.TreeItem(proj.appName, vscode.TreeItemCollapsibleState.None);
            summary.description = `${proj.packageName} (${proj.kind === 'gradle' ? 'Gradle' : 'Native APK'})`;
            summary.iconPath = new vscode.ThemeIcon('device-mobile');
            items.push(summary);

            const manifestItem = new vscode.TreeItem('AndroidManifest.xml', vscode.TreeItemCollapsibleState.None);
            manifestItem.description = `SDK ${proj.minSdk}–${proj.targetSdk}`;
            manifestItem.iconPath = new vscode.ThemeIcon('file-code');
            manifestItem.command = { command: 'vscode.open', title: L('Manifest Aç', 'Open Manifest'), arguments: [vscode.Uri.file(proj.manifestPath)] };
            items.push(manifestItem);

            const stringsPath = path.join(proj.resDir, 'values', 'strings.xml');
            if (fs.existsSync(stringsPath)) {
                const stItem = new vscode.TreeItem('strings.xml', vscode.TreeItemCollapsibleState.None);
                stItem.description = L(`${Object.keys(proj.strings || {}).length} metin`, `${Object.keys(proj.strings || {}).length} texts`);
                stItem.iconPath = new vscode.ThemeIcon('symbol-string');
                stItem.command = { command: 'vscode.open', title: L('strings.xml Aç', 'Open strings.xml'), arguments: [vscode.Uri.file(stringsPath)] };
                items.push(stItem);
            }

            const actGroup = new vscode.TreeItem(L(`Java Kaynaklar (${proj.javaFiles.length})`, `Java Sources (${proj.javaFiles.length})`), vscode.TreeItemCollapsibleState.Expanded);
            actGroup.groupKind = 'java';
            actGroup.iconPath = new vscode.ThemeIcon('symbol-class');
            items.push(actGroup);

            const layGroup = new vscode.TreeItem(`Layout XML (${proj.layouts.length})`, vscode.TreeItemCollapsibleState.Expanded);
            layGroup.groupKind = 'layouts';
            layGroup.iconPath = new vscode.ThemeIcon('layout');
            items.push(layGroup);

            const apkItem = new vscode.TreeItem(
                proj.hasApk ? L('app-debug.apk (Hazır)', 'app-debug.apk (ready)') : L('APK Henüz Derlenmedi', 'No APK built yet'),
                vscode.TreeItemCollapsibleState.None
            );
            apkItem.description = proj.hasApk ? L('Klasörü aç', 'Open the folder') : L('Derlemek için tıkla', 'Click to build');
            apkItem.iconPath = new vscode.ThemeIcon('package');
            apkItem.command = {
                command: proj.hasApk ? 'androidLab.openApkFolder' : 'androidLab.buildApk',
                title: 'APK'
            };
            items.push(apkItem);

            return items;
        }

        if (el.groupKind === 'java') {
            return proj.javaFiles.map(jf => {
                const name = path.basename(jf);
                const isLauncher = proj.launcherActivity.endsWith('.' + name.replace(/\.java$/, ''));
                const item = new vscode.TreeItem(name, vscode.TreeItemCollapsibleState.None);
                item.description = isLauncher ? 'Launcher' : path.relative(proj.srcDir, path.dirname(jf));
                item.iconPath = new vscode.ThemeIcon(isLauncher ? 'play-circle' : 'file-code');
                item.command = { command: 'vscode.open', title: L('Aç', 'Open'), arguments: [vscode.Uri.file(jf)] };
                return item;
            });
        }

        if (el.groupKind === 'layouts') {
            return proj.layouts.map(l => {
                const item = new vscode.TreeItem(l.fileName, vscode.TreeItemCollapsibleState.None);
                item.description = `R.layout.${l.name}`;
                item.contextValue = 'layout';
                item.layoutPath = l.fullPath;
                item.iconPath = new vscode.ThemeIcon('layout');
                item.command = { command: 'vscode.open', title: L('Layout Aç', 'Open Layout'), arguments: [vscode.Uri.file(l.fullPath)] };
                return item;
            });
        }

        return [];
    }
}

class DevicesTreeProvider {
    constructor(getToolchain) {
        this.getToolchain = getToolchain;
        this._onDidChangeTreeData = new vscode.EventEmitter();
        this.onDidChangeTreeData = this._onDidChangeTreeData.event;
        this.devices = [];
        this.avds = [];
    }

    async refresh() {
        const tc = this.getToolchain();
        this.devices = await listDevices(tc);
        this.avds = await listAvds(tc);
        this._onDidChangeTreeData.fire();
    }

    getTreeItem(el) { return el; }

    async getChildren(el) {
        if (!el) {
            const tc = this.getToolchain();
            this.devices = await listDevices(tc);
            this.avds = await listAvds(tc);

            const items = [];
            const devGroup = new vscode.TreeItem(L(`Bağlı Cihazlar (${this.devices.length})`, `Connected Devices (${this.devices.length})`), vscode.TreeItemCollapsibleState.Expanded);
            devGroup.groupKind = 'devices';
            devGroup.iconPath = new vscode.ThemeIcon('device-mobile');
            items.push(devGroup);

            const avdGroup = new vscode.TreeItem(L(`Kurulu Emülatörler (${this.avds.length})`, `Installed Emulators (${this.avds.length})`), vscode.TreeItemCollapsibleState.Expanded);
            avdGroup.groupKind = 'avds';
            avdGroup.iconPath = new vscode.ThemeIcon('vm');
            items.push(avdGroup);

            return items;
        }

        if (el.groupKind === 'devices') {
            if (this.devices.length === 0) {
                const none = new vscode.TreeItem(L('Bağlı cihaz yok (USB veya Wi-Fi ADB)', 'No device connected (USB or Wi-Fi ADB)'), vscode.TreeItemCollapsibleState.None);
                none.description = L('Wi-Fi Bağlan', 'Connect over Wi-Fi');
                none.iconPath = new vscode.ThemeIcon('radio-tower');
                none.command = { command: 'androidLab.adbWirelessConnect', title: L('Wi-Fi ADB Bağlan', 'Connect over Wi-Fi ADB') };
                return [none];
            }
            return this.devices.map(d => {
                const item = new vscode.TreeItem(d.model, vscode.TreeItemCollapsibleState.None);
                item.description = `${d.serial} · ${d.state}`;
                item.contextValue = 'adbDevice';
                item.device = d;
                item.iconPath = new vscode.ThemeIcon(d.isEmulator ? 'vm-running' : (d.isWireless ? 'radio-tower' : 'device-mobile'));
                return item;
            });
        }

        if (el.groupKind === 'avds') {
            if (this.avds.length === 0) {
                const none = new vscode.TreeItem(L('AVD bulunamadı (Sanal Telefon veya USB cihaz kullan)', 'No emulator found (use the virtual phone or a USB device)'), vscode.TreeItemCollapsibleState.None);
                none.iconPath = new vscode.ThemeIcon('info');
                return [none];
            }
            return this.avds.map(avd => {
                const item = new vscode.TreeItem(avd, vscode.TreeItemCollapsibleState.None);
                item.description = L('Emülatörü başlat', 'Start the emulator');
                item.contextValue = 'avd';
                item.avdName = avd;
                item.iconPath = new vscode.ThemeIcon('play');
                item.command = { command: 'androidLab.launchEmulator', title: L('Başlat', 'Start'), arguments: [item] };
                return item;
            });
        }

        return [];
    }
}

class WidgetsTreeProvider {
    constructor(getWidgets) {
        this.getWidgets = getWidgets;
        this._onDidChangeTreeData = new vscode.EventEmitter();
        this.onDidChangeTreeData = this._onDidChangeTreeData.event;
    }

    refresh() {
        this._onDidChangeTreeData.fire();
    }

    getTreeItem(el) { return el; }

    getChildren() {
        const ws = this.getWidgets();
        return ws.map((w, idx) => {
            const item = new vscode.TreeItem(`R.id.${w.id}`, vscode.TreeItemCollapsibleState.None);
            item.description = w.type + (w.onClick ? ` · ${w.onClick}()` : '');
            item.contextValue = 'widget';
            item.widget = w;
            item.widgetIndex = idx;
            item.iconPath = new vscode.ThemeIcon(
                w.type === 'Button' ? 'play-circle'
                    : (w.type === 'EditText' ? 'edit'
                        : (w.type === 'ListView' || w.type === 'Spinner' ? 'list-unordered'
                            : (w.type === 'ImageView' ? 'file-media'
                                : (w.type === 'Switch' || w.type === 'CheckBox' ? 'pass' : 'symbol-string'))))
            );
            return item;
        });
    }
}

function activate(context) {
    // A copy of the site on the desktop shares its projects and its lesson pack with the extension.
    const siteDirs = ['android-lab', 'MobilUygulamalarLab'].map(n => path.join(os.homedir(), 'Desktop', n));
    const desktopLabDir = siteDirs.find(d => fs.existsSync(path.join(d, 'studio', 'api.js'))) || siteDirs[0];
    // Started from the repository (F5) the extension uses its files; the packaged one carries a copy in bundled/.
    const repoDir = path.join(context.extensionPath, '..');
    const baseDir = fs.existsSync(path.join(repoDir, 'studio', 'api.js')) ? repoDir : path.join(context.extensionPath, 'bundled');
    const publicDir = path.join(baseDir, 'public');
    const getExamplesDir = () => {
        const pack = (dir) => path.join(dir, 'dersler', 'ornekler');
        return fs.existsSync(path.join(pack(desktopLabDir), 'index.json')) ? pack(desktopLabDir) : pack(baseDir);
    };
    const config = () => vscode.workspace.getConfiguration('androidLab');
    const toolPaths = () => ({ jdkPath: config().get('jdkPath', ''), androidSdkPath: config().get('androidSdkPath', '') });
    const getToolchain = () => locateToolchain(toolPaths());

    const runner = new AndroidRunner(path.join(baseDir, 'android-sdk', 'src'), config().get('jdkPath', ''));
    const diagnostics = vscode.languages.createDiagnosticCollection('android-lab');
    const buildDiagnostics = vscode.languages.createDiagnosticCollection('android-lab-build');
    const outputChannel = vscode.window.createOutputChannel('Android Lab');
    context.subscriptions.push(diagnostics, buildDiagnostics, outputChannel);

    const examplesProvider = new ExamplesTreeProvider(getExamplesDir);

    /* ---------- the studio that the site uses too ---------- */
    // The site keeps its projects in projeler/; both show the same list when it is installed.
    const projectsDir = config().get('projectsDir', '') || (fs.existsSync(path.join(desktopLabDir, 'studio')) ? path.join(desktopLabDir, 'projeler') : path.join(os.homedir(), 'AndroidLabProjects'));
    const { createStudioApi } = require(path.join(baseDir, 'studio', 'api'));
    const api = createStudioApi({
        root: baseDir, sdkBuildDir: runner.sdkBuildDir, projectsDir, cacheRoot: path.join(context.globalStorageUri.fsPath, 'studio'),
        toolchain: toolPaths, prepareSdk: () => runner.prepareSdk(), fetchLibraries: true, loadExamples: () => { examplesProvider.load(); return examplesProvider.examples; }
    });
    const LOOK = 'mobil11_lab_prefs_v4';
    const store = {
        get: () => context.globalState.get('studioPrefs') || { [LOOK]: { lang: /^tr/i.test(vscode.env.language) ? 'tr' : 'en', theme: vscode.window.activeColorTheme.kind === vscode.ColorThemeKind.Light ? 'paper' : 'graphite' } },
        set: (v) => { const p = context.globalState.update('studioPrefs', v); setLanguage(uiLang()); return p; }
    };
    const uiLang = () => (store.get()[LOOK] || {}).lang || 'en';
    setLanguage(uiLang());
    let hostPromise = null;
    const getHost = () => {
        if (!hostPromise) {
            const { startHost } = require(path.join(baseDir, 'studio', 'host'));
            hostPromise = startHost({ publicDir, api, store });
            hostPromise.catch(() => { hostPromise = null; });
        }
        return hostPromise;
    };
    context.subscriptions.push({ dispose: () => { if (hostPromise) hostPromise.then(h => h.dispose(), () => {}); api.dispose(); } });

    const language = new StudioLanguage({
        api, publicDir, diagnostics, lang: () => uiLang(), loose: looseSource,
        showInDesign: async (link, rel, nodePath) => {
            const p = await panels.show('design', link.root, rel);
            const { xml, ws } = link.engine;
            const node = nodePath && xml.nodeAt(xml.parse(ws.text(rel)).root, nodePath);
            if (node) panels.whenReady(p, () => panels.send(p, 'select', { offset: node.nameStart }));
        },
        changed: () => projectProvider.refresh()
    });
    const panels = new StudioPanels({ api, output: outputChannel, getHost, icon: vscode.Uri.file(path.join(context.extensionPath, 'media', 'tab-icon.svg')), rootOf: (f) => language.rootOf(f), run: (root) => runProject(root), debug: (root) => debug.start(root), create: async (root, kind) => (await language.link(root)).create(kind) });
    panels.onLibraries = () => language.reload();
    panels.register(context);
    const debug = new StudioDebug({ api, language, panels, lang: () => uiLang(), projectRoot: () => { const p = getActiveProject(); return p ? path.resolve(p.rootDir) : ''; } });
    debug.register(context);

    const widgetsByKey = new Map();
    const prefsByFile = new Map();
    let activeJavaDoc = null;
    let phonePanel = null;
    let lessonDoc = null; // what the lesson phone shows
    let liveModeEnabled = false;
    let liveDebounceTimer = null;
    let activeLogcat = null;

    const projectOf = (doc) => (doc && doc.uri.scheme === 'file' ? detectAndroidProject(doc.uri.fsPath) : null);

    function getActiveProject() {
        const editor = vscode.window.activeTextEditor;
        const p = projectOf(editor && editor.document) || projectOf(activeJavaDoc);
        if (p) return p;
        for (const folder of (vscode.workspace.workspaceFolders || [])) {
            const found = detectAndroidProject(folder.uri.fsPath);
            if (found) return found;
        }
        return null;
    }

    /** What "Run" means now: { project } or { doc } for a single lesson file. */
    function runTarget() {
        const editor = vscode.window.activeTextEditor;
        const doc = editor && ['java', 'xml'].includes(editor.document.languageId) ? editor.document : null;
        const own = projectOf(doc);
        if (own) return { project: own };
        const java = getTargetJavaDoc();
        const project = java ? projectOf(java) : getActiveProject();
        return project ? { project } : { doc: java };
    }

    /**
     * Source files that make a single lesson file compile, for completion and live checks. shift is where the text
     * starts in the wrapped file. Java files that have nothing to do with Android are left alone.
     */
    function looseSource(text, doc) {
        if (doc.uri.scheme === 'file' && !/\bandroidx?\.|\bR\.(?:id|layout)\.|\bToast\b|\bLog\.[deiw]\(/.test(text)) return null;
        // Same length, so that offsets stay valid.
        const code = text.replace(/^([ \t]*)(package\s+[\w.]+\s*;)/m, (_, a, b) => a + ' '.repeat(b.length));
        const prep = runner.prepareSources(code, widgetsOf(doc));
        const main = prep.sources[1];
        return { files: prep.sources.map(s => ({ path: s.relPath, text: s.content })), path: main.relPath, shift: prep.isSnippet ? main.content.lastIndexOf(code + '\n    }\n}\n') : 0, wrapped: prep.isSnippet };
    }

    const projectProvider = new ProjectTreeProvider(getActiveProject);
    const devicesProvider = new DevicesTreeProvider(getToolchain);

    function findLayoutFileForJava(doc, project) {
        if (!doc || !project) return null;
        const code = doc.getText();
        const m = code.match(/setContentView\s*\(\s*R\.layout\.([A-Za-z0-9_]+)\s*\)/);
        if (m) {
            const p = path.join(project.resDir, 'layout', `${m[1]}.xml`);
            if (fs.existsSync(p)) return p;
        }
        const mainXml = path.join(project.resDir, 'layout', 'activity_main.xml');
        return fs.existsSync(mainXml) ? mainXml : null;
    }

    function getTargetJavaDoc() {
        const editor = vscode.window.activeTextEditor;
        if (editor && editor.document.languageId === 'java') {
            activeJavaDoc = editor.document;
            return activeJavaDoc;
        }
        if (activeJavaDoc && !activeJavaDoc.isClosed) return activeJavaDoc;
        const anyJava = vscode.workspace.textDocuments.find(d => d.languageId === 'java');
        if (anyJava) {
            activeJavaDoc = anyJava;
            return anyJava;
        }
        return null;
    }

    function getActiveLayoutXmlInfo() {
        const editor = vscode.window.activeTextEditor;
        if (editor && editor.document.languageId === 'xml') {
            const fp = editor.document.uri.fsPath || '';
            if (fp.toLowerCase().includes(`${path.sep}layout${path.sep}`)) {
                return { xmlPath: fp, xmlText: editor.document.getText(), project: projectOf(editor.document), isXmlEditor: true };
            }
        }
        const javaDoc = getTargetJavaDoc();
        const proj = projectOf(javaDoc);
        if (proj) {
            const layoutPath = findLayoutFileForJava(javaDoc, proj);
            if (layoutPath && fs.existsSync(layoutPath)) {
                const openDoc = vscode.workspace.textDocuments.find(d => d.uri.fsPath && path.normalize(d.uri.fsPath).toLowerCase() === path.normalize(layoutPath).toLowerCase());
                const xmlText = openDoc ? openDoc.getText() : fs.readFileSync(layoutPath, 'utf8');
                return { xmlPath: layoutPath, xmlText, project: proj, isXmlEditor: false };
            }
        }
        return null;
    }

    function getCurrentWidgets() {
        const xmlInfo = getActiveLayoutXmlInfo();
        if (xmlInfo) {
            const parsed = parseLayoutXml(xmlInfo.xmlText, xmlInfo.project ? xmlInfo.project.strings : {});
            const cached = widgetsByKey.get(xmlInfo.xmlPath);
            // Preserve live typed user inputs for matching widget IDs while picking up XML additions/edits
            if (Array.isArray(cached) && !xmlInfo.isXmlEditor) {
                const oldMap = new Map(cached.map(w => [w.id, w]));
                const merged = parsed.map(w => {
                    const prev = oldMap.get(w.id);
                    if (!prev || prev.type !== w.type) return w;
                    return {
                        ...w,
                        text: w.type === 'EditText' ? prev.text : w.text,
                        checked: (w.type === 'Switch' || w.type === 'CheckBox') ? prev.checked : w.checked,
                        items: prev.items
                    };
                });
                widgetsByKey.set(xmlInfo.xmlPath, merged);
                return merged;
            }
            widgetsByKey.set(xmlInfo.xmlPath, parsed);
            return parsed;
        }

        const doc = getTargetJavaDoc();
        return doc ? widgetsOf(doc) : [];
    }

    /** Components of a single lesson file: from the lesson, or guessed from the code. */
    function widgetsOf(doc) {
        const key = doc.uri.toString();
        if (!widgetsByKey.has(key)) {
            const matched = examplesProvider.getExamples().find(ex => path.normalize(ex.fullPath).toLowerCase() === path.normalize(doc.uri.fsPath || '').toLowerCase());
            const initWidgets = matched
                ? JSON.parse(JSON.stringify(matched.widgets || []))
                : inferWidgetsFromCode(doc.getText());
            widgetsByKey.set(key, initWidgets);
        }
        return widgetsByKey.get(key);
    }

    const widgetsProvider = new WidgetsTreeProvider(getCurrentWidgets);

    vscode.commands.executeCommand('setContext', 'androidLab.lessons', examplesProvider.getExamples().length > 0);
    vscode.window.registerTreeDataProvider('androidLab.projectView', projectProvider);
    vscode.window.registerTreeDataProvider('androidLab.devicesView', devicesProvider);
    vscode.window.registerTreeDataProvider('androidLab.widgetsView', widgetsProvider);
    vscode.window.registerTreeDataProvider('androidLab.examplesView', examplesProvider);

    function pushExamplesToPhone() {
        if (!phonePanel) return;
        const list = examplesProvider.getExamples().map(ex => ({
            id: ex.id,
            unit: ex.unit,
            title: ex.title,
            code: ex.code || ''
        }));
        phonePanel.webview.postMessage({ type: 'examples', examples: list });
    }

    /** The lesson phone shows single files; projects have their own phone (studioPanels.js). */
    function pushStateToPhone() {
        if (!phonePanel) return;
        const phoneDark = config().get('phoneDark', false);
        const doc = getTargetJavaDoc();
        if (projectOf(doc)) return;
        lessonDoc = doc;
        if (!doc) {
            phonePanel.webview.postMessage({ type: 'state', fileName: L('Java dosyası seçilmedi', 'No Java file selected'), title: 'Android Lab', mode: 'activity', widgets: [], rawXml: '', xmlFileName: '', project: null, canGoBack: false, phoneDark });
            return;
        }
        const matched = examplesProvider.getExamples().find(ex => path.normalize(ex.fullPath).toLowerCase() === path.normalize(doc.uri.fsPath || '').toLowerCase());
        const name = path.basename(doc.fileName || 'MainActivity.java');
        phonePanel.webview.postMessage({
            type: 'state', fileName: name, title: matched ? matched.title : name, mode: /\bclass\s+[A-Za-z_]/.test(doc.getText()) ? 'activity' : 'snippet',
            widgets: widgetsOf(doc), rawXml: '', xmlFileName: '', project: null, canGoBack: false, phoneDark
        });
    }

    function ensurePhonePanel(preserveFocus = true) {
        if (phonePanel) {
            phonePanel.reveal(vscode.ViewColumn.Beside, preserveFocus);
            pushStateToPhone();
            return phonePanel;
        }
        phonePanel = vscode.window.createWebviewPanel(
            'androidLabPhone',
            L('Sanal Android', 'Virtual Android'),
            { viewColumn: vscode.ViewColumn.Beside, preserveFocus },
            { enableScripts: true, retainContextWhenHidden: true }
        );
        const keepWidgets = (list) => {
            if (!lessonDoc || !Array.isArray(list)) return;
            widgetsByKey.set(lessonDoc.uri.toString(), list);
            widgetsProvider.refresh();
        };
        const nonce = crypto.randomBytes(12).toString('hex');
        phonePanel.webview.html = getPhoneWebviewHtml(nonce, L);
        phonePanel.onDidDispose(() => { phonePanel = null; });
        phonePanel.webview.onDidReceiveMessage(async (msg) => {
            if (msg.type === 'ready') {
                pushExamplesToPhone();
                pushStateToPhone();
            } else if (msg.type === 'syncWidgets') {
                keepWidgets(msg.widgets);
            } else if (msg.type === 'run') {
                keepWidgets(msg.widgets);
                await runLesson(lessonDoc, msg.action || 'RUN');
            } else if (msg.type === 'buildApk') {
                await vscode.commands.executeCommand('androidLab.buildApk');
            } else if (msg.type === 'buildAndDeploy') {
                await vscode.commands.executeCommand('androidLab.buildAndDeploy');
            } else if (msg.type === 'setLiveMode') {
                liveModeEnabled = Boolean(msg.enabled);
                if (liveModeEnabled) await runLesson(lessonDoc);
            } else if (msg.type === 'applyCode' && typeof msg.code === 'string') {
                const doc = lessonDoc;
                if (doc) {
                    const edit = new vscode.WorkspaceEdit();
                    const fullRange = new vscode.Range(0, 0, doc.lineCount, 0);
                    edit.replace(doc.uri, fullRange, msg.code);
                    await vscode.workspace.applyEdit(edit);
                    await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
                    vscode.window.showInformationMessage(L('Önizleme kodu VS Code editörüne uygulandı.', 'The preview code was copied into the editor.'));
                } else {
                    const newDoc = await vscode.workspace.openTextDocument({ language: 'java', content: msg.code });
                    activeJavaDoc = newDoc;
                    await vscode.window.showTextDocument(newDoc, vscode.ViewColumn.One);
                }
            } else if (msg.type === 'addWidget') {
                await vscode.commands.executeCommand('androidLab.addWidget');
            }
        });
        return phonePanel;
    }

    /** Starts the app of a project on the virtual phone. activity: full class name, or nothing for the launcher. */
    async function runProject(root, activity) {
        await panels.runPhone(root, { activity });
    }

    async function runActive() {
        const { project, doc } = runTarget();
        if (project) await runProject(path.resolve(project.rootDir));
        else await runLesson(doc);
    }

    async function runLesson(doc, action = 'RUN') {
        if (!doc) {
            vscode.window.showWarningMessage(L('Çalıştırmak için önce bir Java dosyası veya Android projesi aç.', 'Open a Java file or an Android project first.'));
            return;
        }

        lessonDoc = doc;
        ensurePhonePanel(true);
        const ws = widgetsOf(doc);
        phonePanel.webview.postMessage({ type: 'running', label: L('Derleniyor...', 'Compiling...') });

        const prefKey = doc.uri.toString();
        const res = await runner.run(doc.getText(), ws, action, { activeFilePath: doc.uri.fsPath || '', extras: {}, prefs: prefsByFile.get(prefKey) || {} });

        // The live checks already show most problems; add only what they did not find.
        const live = language.enabled();
        if (!live || (res.compileErrors || []).length) {
            const known = live && (diagnostics.get(doc.uri) || []).some(d => d.severity === vscode.DiagnosticSeverity.Error);
            if (!known) {
                const diagList = (res.compileErrors || []).map((err) => {
                    const lineIdx = Math.max(0, Math.min(doc.lineCount - 1, (err.line || 1) - 1));
                    return new vscode.Diagnostic(doc.lineAt(lineIdx).range, err.hint ? L(`${err.message} — İpucu: ${err.hint}`, `${err.message} — Hint: ${err.hint}`) : err.message, vscode.DiagnosticSeverity.Error);
                });
                if (!live) for (const warn of (res.warnings || [])) diagList.push(new vscode.Diagnostic(new vscode.Range(0, 0, 0, 1), warn, vscode.DiagnosticSeverity.Warning));
                diagnostics.set(doc.uri, diagList);
            }
        }

        // Save SharedPreferences updates in session
        if (res.prefs && typeof res.prefs === 'object' && Object.keys(res.prefs).length > 0) prefsByFile.set(prefKey, res.prefs);

        // Sync updated widget state back
        if (Array.isArray(res.views) && res.views.length > 0) {
            const map = new Map(res.views.map(v => [v.id, v]));
            for (const w of ws) {
                const u = map.get(w.id);
                if (u) {
                    if (w.type !== 'Button') w.text = u.text;
                    w.checked = u.checked;
                    if (Array.isArray(u.items) && u.items.length) w.items = u.items;
                    if (typeof u.progress === 'number') w.progress = u.progress;
                    if (typeof u.max === 'number' && u.max > 0) w.max = u.max;
                    w.visibility = u.visibility;
                    w.enabled = u.enabled;
                }
            }
            widgetsProvider.refresh();
        }

        if ((res.logs || []).length > 0) {
            outputChannel.appendLine(`--- ${path.basename(doc.fileName)} (${res.durationMs}ms) ---`);
            for (const l of res.logs) {
                outputChannel.appendLine(`[${l.level}/${l.tag}] ${l.message}`);
            }
        }

        if (phonePanel) {
            phonePanel.webview.postMessage({ type: 'result', result: res });
        }
    }

    /** Builds the APK like the site does. Resolves with what a deployment needs, or null. */
    async function runBuildApk(showNotify = true) {
        const proj = getActiveProject();
        if (!proj) {
            const act = await vscode.window.showWarningMessage(
                L('Açık bir Android projesi bulunamadı. Yeni bir Android projesi oluşturmak ister misin?', 'No Android project is open. Do you want to create one?'),
                L('Yeni Android Projesi Oluştur', 'Create New Android Project')
            );
            if (act) await vscode.commands.executeCommand('androidLab.newAndroidProject');
            return null;
        }

        await vscode.workspace.saveAll(false);
        outputChannel.show(true);
        outputChannel.appendLine(`\n=== APK Build: ${proj.appName} (${proj.packageName}) ===`);
        const { id } = await api.actions.open({ dir: proj.rootDir });
        const result = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: L(`APK Derleniyor: ${proj.appName}`, `Building APK: ${proj.appName}`), cancellable: false }, async (progress) => {
            const leave = api.subscribe(id, (m) => { if (m.type === 'build') { outputChannel.appendLine(m.line); progress.report({ message: m.line }); } });
            try { return await api.actions.build({ id }); } catch (e) { return { ok: false, stage: 'start', error: e.message, diagnostics: [], resourceErrors: [] }; } finally { leave(); }
        });

        buildDiagnostics.clear();
        if (!result.ok) {
            const byFile = new Map();
            for (const e of [...result.diagnostics, ...result.resourceErrors]) {
                const uri = vscode.Uri.file(path.join(proj.rootDir, e.path));
                // The live checks usually show the same error already.
                if (!fs.existsSync(uri.fsPath) || (diagnostics.get(uri) || []).some(d => d.severity === vscode.DiagnosticSeverity.Error)) continue;
                const line = Math.max(0, (e.line || 1) - 1);
                const list = byFile.get(uri.fsPath) || { uri, items: [] };
                list.items.push(new vscode.Diagnostic(new vscode.Range(line, 0, line, 120), e.message, e.severity === 'warning' ? vscode.DiagnosticSeverity.Warning : vscode.DiagnosticSeverity.Error));
                byFile.set(uri.fsPath, list);
            }
            for (const { uri, items } of byFile.values()) buildDiagnostics.set(uri, items);
            outputChannel.appendLine(`BUILD FAILED [${result.stage}]:\n${result.error}`);
            vscode.window.showErrorMessage(L(`APK derleme hatası (${result.stage}). Detaylar "Android Lab" çıktı panelinde.`, `The APK build failed (${result.stage}). See the "Android Lab" output for details.`));
            return null;
        }

        projectProvider.refresh();
        const built = { apkPath: proj.apkPath, packageName: proj.packageName, launcherActivity: proj.launcherActivity };
        if (showNotify) {
            const pick = await vscode.window.showInformationMessage(
                L(`APK derlendi: build/app-debug.apk (${(result.size / 1024).toFixed(1)} KB · ${result.ms} ms)`, `APK ready: build/app-debug.apk (${(result.size / 1024).toFixed(1)} KB · ${result.ms} ms)`),
                L('Cihaza Kur & Çalıştır', 'Install & Run on Device'),
                L('APK Klasörünü Aç', 'Open APK Folder')
            );
            if (pick === L('Cihaza Kur & Çalıştır', 'Install & Run on Device')) await runDeployToDevice(null, built);
            else if (pick === L('APK Klasörünü Aç', 'Open APK Folder')) vscode.commands.executeCommand('revealFileInOS', vscode.Uri.file(proj.apkPath));
        }
        return built;
    }

    async function pickOnlineDevice(tc, itemArg) {
        if (itemArg && itemArg.device && itemArg.device.serial) {
            return itemArg.device;
        }
        const devs = (await listDevices(tc)).filter(d => d.state === 'device');
        if (devs.length === 1) return devs[0];
        if (devs.length > 1) {
            const pick = await vscode.window.showQuickPick(
                devs.map(d => ({ label: d.model, description: d.serial, device: d })),
                { placeHolder: L('Uygulamanın kurulacağı Android cihazı seç', 'Choose the device to install on') }
            );
            return pick ? pick.device : null;
        }
        const avds = await listAvds(tc);
        const choices = [];
        if (avds.length > 0) choices.push(L(`Emülatörü Başlat (${avds[0]})`, `Start Emulator (${avds[0]})`));
        choices.push(L('Wi-Fi ADB Bağlan', 'Connect over Wi-Fi ADB'));
        const sel = await vscode.window.showWarningMessage(
            L('Bağlı Android cihaz veya açık emülatör bulunamadı.', 'No connected device or running emulator was found.'),
            ...choices
        );
        if (sel && sel === choices[0] && avds.length > 0) {
            launchEmulator(tc, avds[0]);
            vscode.window.showInformationMessage(L(`${avds[0]} emülatörü başlatılıyor. Açıldığında tekrar "Cihaza Kur"a bas.`, `Starting the emulator ${avds[0]}. Press "Install" again when it is ready.`));
        } else if (sel === L('Wi-Fi ADB Bağlan', 'Connect over Wi-Fi ADB')) {
            await vscode.commands.executeCommand('androidLab.adbWirelessConnect');
        }
        return null;
    }

    async function runDeployToDevice(itemArg = null, prebuiltResult = null) {
        const tc = getToolchain();
        if (!tc.canUseAdb) {
            vscode.window.showErrorMessage(L('ADB bulunamadı. Android SDK platform-tools yolunu kontrol et.', 'ADB was not found. Check the platform-tools of your Android SDK.'));
            return;
        }
        const device = await pickOnlineDevice(tc, itemArg);
        if (!device) return;

        const buildRes = prebuiltResult || await runBuildApk(false);
        if (!buildRes) return;

        outputChannel.show(true);
        const deployRes = await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: L(`${device.model} cihazına kuruluyor...`, `Installing on ${device.model}...`),
            cancellable: false
        }, async (progress) => {
            return installAndLaunchApk(
                tc,
                device.serial,
                buildRes.apkPath,
                buildRes.packageName,
                buildRes.launcherActivity,
                (msg) => {
                    outputChannel.appendLine(msg);
                    progress.report({ message: msg });
                }
            );
        });

        if (!deployRes.ok) {
            outputChannel.appendLine(`DEPLOY ERROR: ${deployRes.error}`);
            vscode.window.showErrorMessage(L(`Kurulum hatası: ${deployRes.error}`, `Installation failed: ${deployRes.error}`));
            return;
        }
        vscode.window.showInformationMessage(L(`Uygulama ${device.model} cihazında başlatıldı!`, `The app was started on ${device.model}.`));
    }

    // Status Bar Controls
    const statusRunBtn = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 102);
    statusRunBtn.text = L('$(play) Sanal Çalıştır', '$(play) Run on Virtual Phone');
    statusRunBtn.tooltip = L('Projeyi veya aktif Java dosyasını Sanal Telefonda çalıştır (Ctrl+Alt+R)', 'Run the project or the active Java file on the virtual phone (Ctrl+Alt+R)');
    statusRunBtn.command = 'androidLab.runActiveFile';
    statusRunBtn.show();

    const statusBuildBtn = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 101);
    statusBuildBtn.text = L('$(package) APK Derle', '$(package) Build APK');
    statusBuildBtn.tooltip = L('Android Studio olmadan imzalı gerçek .apk derle (Ctrl+Alt+B)', 'Build a signed APK without Android Studio (Ctrl+Alt+B)');
    statusBuildBtn.command = 'androidLab.buildApk';
    statusBuildBtn.show();

    const statusDeployBtn = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    statusDeployBtn.text = L('$(rocket) Cihaza Kur', '$(rocket) Install');
    statusDeployBtn.tooltip = L('APK derle ve bağlı Android telefona / emülatöre kur (Ctrl+Alt+D)', 'Build the APK and install it on a connected phone or emulator (Ctrl+Alt+D)');
    statusDeployBtn.command = 'androidLab.buildAndDeploy';
    statusDeployBtn.show();

    context.subscriptions.push(statusRunBtn, statusBuildBtn, statusDeployBtn);

    // Commands
    /** Changes a layout through its document, so unsaved text and undo survive. */
    async function replaceDocument(file, text) {
        const doc = await vscode.workspace.openTextDocument(file);
        const old = docText(doc);
        const d = textDiff(old, text.replace(/\r\n/g, '\n'));
        const edit = new vscode.WorkspaceEdit();
        edit.replace(doc.uri, ranger(old)(d.start, d.end), d.text);
        await vscode.workspace.applyEdit(edit);
        await doc.save();
    }

    async function createInProject(kind) {
        const proj = getActiveProject();
        if (!proj) {
            vscode.window.showWarningMessage(L('Önce bir Android projesi aç (veya Yeni Android Projesi Oluştur).', 'Open an Android project first, or create a new one.'));
            return;
        }
        await (await language.link(path.resolve(proj.rootDir))).create(kind);
    }

    /** { root, rel } of the layout that belongs to the active editor, or null. */
    async function activeLayout(item) {
        let file = item && (item.layoutPath || item.fsPath);
        const editor = vscode.window.activeTextEditor;
        if (!file && editor && projectOf(editor.document)) file = editor.document.uri.fsPath;
        const root = file && language.rootOf(file);
        if (!root) return null;
        const { ws } = (await language.link(root)).engine;
        const rel = path.relative(root, file).split(path.sep).join('/');
        if (ws.kind(rel) === 'layout') return { root, rel, ws };
        const m = /R\.layout\.(\w+)/.exec(ws.text(rel) || '');
        const where = m && ws.res.where.get('layout/' + m[1]);
        return where ? { root, rel: where.path, ws } : null;
    }

    context.subscriptions.push(
        vscode.commands.registerCommand('androidLab.openStudio', async () => {
            const proj = getActiveProject();
            if (proj) await panels.saveAll(path.resolve(proj.rootDir));
            await panels.show('full', proj ? path.resolve(proj.rootDir) : '', '', { column: vscode.ViewColumn.Active, focus: true });
        }),
        vscode.commands.registerCommand('androidLab.openDesign', async (item) => {
            const l = await activeLayout(item);
            if (l) await panels.show('design', l.root, l.rel);
            else vscode.window.showInformationMessage(L('Tasarım için bir Android projesindeki layout XML veya Activity dosyasını aç.', 'Open a layout XML or an Activity of an Android project to design it.'));
        }),
        vscode.commands.registerCommand('androidLab.runCurrentActivity', async () => {
            const editor = vscode.window.activeTextEditor;
            const root = editor && language.rootOf(editor.document.uri.fsPath);
            if (!root) { await runActive(); return; }
            const { ws } = (await language.link(root)).engine;
            let rel = path.relative(root, editor.document.uri.fsPath).split(path.sep).join('/');
            if (ws.kind(rel) === 'layout') rel = ws.layoutOwner(rel);
            if (!/Activity\.java$/.test(rel || '')) { vscode.window.showInformationMessage(L('Önce bir Activity veya layout dosyası aç.', 'Open an Activity or a layout file first.')); return; }
            await runProject(root, rel.slice(ws.project.srcPrefix.length).replace(/\.java$/, '').split('/').join('.'));
        }),
        vscode.commands.registerCommand('androidLab.debugApp', async () => {
            const { project } = runTarget();
            if (project) await debug.start(path.resolve(project.rootDir));
            else vscode.window.showWarningMessage(L('Hata ayıklamak için bir Android projesinin dosyasını aç. Tek dosyalık ders örneklerinde hata ayıklama yok.', 'Open a file of an Android project to debug it. Single Java files cannot be debugged.'));
        }),
        vscode.commands.registerCommand('androidLab.newAndroidProject', async () => {
            const appName = await vscode.window.showInputBox({ prompt: L('Uygulama Adı (App Name)', 'Application name'), value: L('Uygulamam', 'My App'), ignoreFocusOut: true });
            if (!appName) return;

            const safeSlug = appName.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^\d+/, '') || L('uygulama', 'app');
            const packageName = await vscode.window.showInputBox({ prompt: L('Paket Adı (Package ID)', 'Package name'), value: L(`com.ornek.${safeSlug}`, `com.example.${safeSlug}`), ignoreFocusOut: true, validateInput: (v) => (/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(v) ? undefined : L('Paket adı com.ornek.uygulama biçiminde olmalı', 'The package name must look like com.example.app')) });
            if (!packageName) return;

            const { templates } = await api.actions.state();
            const tplPick = await vscode.window.showQuickPick(templates.map(t => ({ label: L(t.tr, t.en)[0], description: L(t.tr, t.en)[1], id: t.id })), { placeHolder: L('Başlangıç şablonunu seç', 'Choose a template') });
            if (!tplPick) return;

            fs.mkdirSync(projectsDir, { recursive: true });
            const parentPick = await vscode.window.showOpenDialog({ canSelectFiles: false, canSelectFolders: true, canSelectMany: false, openLabel: L('Projeyi Buraya Oluştur', 'Create the Project Here'), defaultUri: vscode.Uri.file(projectsDir) });
            if (!parentPick || !parentPick[0]) return;

            const { dir } = await api.actions.create({ appName, packageName, template: tplPick.id, minSdk: 24, lang: uiLang() }, { parent: parentPick[0].fsPath });
            language.forget();
            const openAction = await vscode.window.showInformationMessage(L(`Android projesi oluşturuldu: ${dir}`, `Android project created: ${dir}`), L('Bu Pencerede Aç', 'Open in This Window'), L('Yeni Pencerede Aç', 'Open in New Window'));
            if (openAction) await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.file(dir), openAction === L('Yeni Pencerede Aç', 'Open in New Window'));
        }),

        vscode.commands.registerCommand('androidLab.addProjectActivity', () => createInProject('activity')),
        vscode.commands.registerCommand('androidLab.addProjectLayout', () => createInProject('layout')),
        vscode.commands.registerCommand('androidLab.addProjectClass', () => createInProject('class')),
        vscode.commands.registerCommand('androidLab.addProjectDatabase', () => createInProject('sqlite')),


        vscode.commands.registerCommand('androidLab.buildApk', () => runBuildApk(true)),
        vscode.commands.registerCommand('androidLab.buildAndDeploy', (item) => runDeployToDevice(item, null)),

        vscode.commands.registerCommand('androidLab.launchEmulator', async (item) => {
            const tc = getToolchain();
            if (!tc.canLaunchEmulator) {
                vscode.window.showErrorMessage(L('Android Emulator bulunamadı.', 'The Android Emulator was not found.'));
                return;
            }
            let avdName = item && item.avdName;
            if (!avdName) {
                const avds = await listAvds(tc);
                if (avds.length === 0) {
                    vscode.window.showWarningMessage(L('Kurulu AVD emülatör bulunamadı.', 'No installed emulator was found.'));
                    return;
                }
                avdName = avds.length === 1 ? avds[0] : await vscode.window.showQuickPick(avds, { placeHolder: L('Başlatılacak emülatörü seç', 'Choose the emulator to start') });
            }
            if (!avdName) return;
            launchEmulator(tc, avdName);
            vscode.window.showInformationMessage(L(`${avdName} emülatörü başlatılıyor...`, `Starting the emulator ${avdName}...`));
            setTimeout(() => devicesProvider.refresh(), 5000);
        }),

        vscode.commands.registerCommand('androidLab.adbWirelessConnect', async () => {
            const tc = getToolchain();
            if (!tc.canUseAdb) {
                vscode.window.showErrorMessage(L('ADB bulunamadı.', 'ADB was not found.'));
                return;
            }
            const addr = await vscode.window.showInputBox({
                prompt: L('Telefonun Kablosuz Hata Ayıklama adresi (IP:Port)', 'Wireless debugging address of the phone (IP:port)'),
                placeHolder: '192.168.1.42:5555'
            });
            if (!addr) return;
            const res = await connectWirelessAdb(tc, addr);
            devicesProvider.refresh();
            if (res.ok) vscode.window.showInformationMessage(L(`Bağlandı: ${res.message}`, `Connected: ${res.message}`));
            else vscode.window.showErrorMessage(L(`Bağlantı başarısız: ${res.message}`, `Could not connect: ${res.message}`));
        }),

        vscode.commands.registerCommand('androidLab.startDeviceLogcat', async (item) => {
            if (activeLogcat) {
                activeLogcat.stop();
                activeLogcat = null;
                outputChannel.appendLine(L('--- Cihaz Logcat durduruldu ---', '--- Device Logcat stopped ---'));
                vscode.window.showInformationMessage(L('Cihaz Logcat akışı durduruldu.', 'The device Logcat was stopped.'));
                return;
            }
            const tc = getToolchain();
            const device = await pickOnlineDevice(tc, item);
            if (!device) return;
            const proj = getActiveProject();
            outputChannel.show(true);
            outputChannel.appendLine(L(`--- Canlı Logcat başlatıldı: ${device.model} (${device.serial}) ---`, `--- Live Logcat started: ${device.model} (${device.serial}) ---`));
            activeLogcat = await startLogcatStream(
                tc,
                device.serial,
                proj ? proj.packageName : '',
                (line) => {
                    outputChannel.appendLine(line);
                },
                () => { activeLogcat = null; }
            );
            vscode.window.showInformationMessage(L(`Canlı Logcat başlatıldı (${device.model}). Durdurmak için komutu tekrar çalıştır.`, `Live Logcat started (${device.model}). Run the command again to stop it.`));
        }),

        vscode.commands.registerCommand('androidLab.deviceScreenshot', async (item) => {
            const tc = getToolchain();
            const device = await pickOnlineDevice(tc, item);
            if (!device) return;
            const proj = getActiveProject();
            const outDir = proj ? path.join(proj.buildDir, 'screenshots') : os.tmpdir();
            const outFile = path.join(outDir, `screen_${Date.now()}.png`);
            const res = await captureScreenshot(tc, device.serial, outFile);
            if (res.ok) {
                await vscode.commands.executeCommand('vscode.open', vscode.Uri.file(res.path));
            } else {
                vscode.window.showErrorMessage(L(`Ekran görüntüsü alınamadı: ${res.error}`, `Could not take the screenshot: ${res.error}`));
            }
        }),

        vscode.commands.registerCommand('androidLab.uninstallApp', async (item) => {
            const proj = getActiveProject();
            if (!proj) {
                vscode.window.showWarningMessage(L('Önce bir Android projesi aç.', 'Open an Android project first.'));
                return;
            }
            const tc = getToolchain();
            const device = await pickOnlineDevice(tc, item);
            if (!device) return;
            const res = await uninstallApp(tc, device.serial, proj.packageName);
            vscode.window.showInformationMessage(`${proj.packageName}: ${res.message}`);
        }),

        vscode.commands.registerCommand('androidLab.checkEnvironment', () => {
            const tc = getToolchain();
            const report = formatDoctorReport(tc);
            outputChannel.show(true);
            outputChannel.appendLine('\n' + report);
            if (tc.canBuildApk) {
                vscode.window.showInformationMessage(L(`Android SDK & JDK hazır! (Build-Tools ${tc.sdk.buildToolsVersion}, ${tc.sdk.platformName})`, `Android SDK and JDK are ready (build-tools ${tc.sdk.buildToolsVersion}, ${tc.sdk.platformName}).`));
            } else {
                vscode.window.showWarningMessage(L('Android SDK veya JDK eksik. Detaylar Output panelinde.', 'The Android SDK or the JDK is missing. See the Output panel for details.'));
            }
        }),

        vscode.commands.registerCommand('androidLab.openApkFolder', () => {
            const proj = getActiveProject();
            if (proj && fs.existsSync(proj.apkPath)) {
                vscode.commands.executeCommand('revealFileInOS', vscode.Uri.file(proj.apkPath));
            } else {
                vscode.window.showInformationMessage(L('Henüz derlenmiş APK bulunamadı. Önce "APK Derle" çalıştır.', 'There is no APK yet. Run "Build APK" first.'));
            }
        }),

        vscode.commands.registerCommand('androidLab.refreshProject', () => projectProvider.refresh()),
        vscode.commands.registerCommand('androidLab.refreshDevices', () => devicesProvider.refresh()),

        vscode.commands.registerCommand('androidLab.openPhone', async () => {
            const { project } = runTarget();
            if (project) await panels.show('phone', path.resolve(project.rootDir));
            else ensurePhonePanel(true);
        }),
        vscode.commands.registerCommand('androidLab.openDatabase', async () => {
            const { project } = runTarget();
            if (project) await panels.show('data', path.resolve(project.rootDir));
            else vscode.window.showInformationMessage(L('Veritabanları bir Android projesi içinden açılır. Önce bir proje aç veya oluştur.', 'Databases are opened from an Android project. Open or create a project first.'));
        }),
        vscode.commands.registerCommand('androidLab.openLibraries', async () => {
            const { project } = runTarget();
            if (project) await panels.show('libs', path.resolve(project.rootDir));
            else vscode.window.showInformationMessage(L('Kütüphaneler bir Android projesine eklenir. Önce bir proje aç veya oluştur.', 'Libraries are added to an Android project. Open or create a project first.'));
        }),
        vscode.commands.registerCommand('androidLab.openCodePreview', () => {
            ensurePhonePanel(true);
            pushExamplesToPhone();
            if (phonePanel) phonePanel.webview.postMessage({ type: 'openPreview' });
        }),
        vscode.commands.registerCommand('androidLab.previewExample', (item) => {
            const ex = item && item.meta ? item.meta.example : item;
            ensurePhonePanel(true);
            pushExamplesToPhone();
            if (phonePanel) {
                phonePanel.webview.postMessage({ type: 'openPreview', exampleId: ex ? ex.id : undefined });
            }
        }),
        vscode.commands.registerCommand('androidLab.runActiveFile', runActive),
        vscode.commands.registerCommand('androidLab.refreshExamples', () => {
            examplesProvider.refresh();
            pushExamplesToPhone();
        }),
        vscode.commands.registerCommand('androidLab.openExample', async (example) => {
            if (!example || !fs.existsSync(example.fullPath)) return;
            const doc = await vscode.workspace.openTextDocument(example.fullPath);
            activeJavaDoc = doc;
            widgetsByKey.set(doc.uri.toString(), JSON.parse(JSON.stringify(example.widgets || [])));
            await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
            widgetsProvider.refresh();
            ensurePhonePanel(true);
            pushStateToPhone();
        }),
        vscode.commands.registerCommand('androidLab.newActivity', async () => {
            const content = `import android.app.Activity;\nimport android.os.Bundle;\nimport android.view.View;\nimport android.widget.EditText;\nimport android.widget.TextView;\nimport android.widget.Toast;\n\npublic class MainActivity extends Activity {\n    EditText editText_1;\n    TextView textView_Sonuc;\n\n    @Override\n    protected void onCreate(Bundle savedInstanceState) {\n        super.onCreate(savedInstanceState);\n        setContentView(R.layout.activity_main);\n        editText_1 = findViewById(R.id.editText_1);\n        textView_Sonuc = findViewById(R.id.textView_Sonuc);\n    }\n\n    public void ${L('kontrolEt', 'check')}(View view) {\n        int ${L('sayi', 'number')} = Integer.parseInt(editText_1.getText().toString());\n        Toast.makeText(this, "${L('Girilen', 'You entered')}: " + ${L('sayi', 'number')}, Toast.LENGTH_SHORT).show();\n        textView_Sonuc.setText("${L('Sonuç', 'Result')}: " + ${L('sayi', 'number')});\n    }\n}\n`;
            const doc = await vscode.workspace.openTextDocument({ language: 'java', content });
            activeJavaDoc = doc;
            await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
            widgetsProvider.refresh();
            ensurePhonePanel(true);
        }),
        vscode.commands.registerCommand('androidLab.newSnippet', async () => {
            const content = `${L('// HIZLI KOD MODU — Sınıf yazmadan doğrudan Toast / if / for dene!', '// QUICK CODE: try Toast, if and for without writing a class.')}\nint s1 = Integer.parseInt(editText_S1.getText().toString());\nint s2 = Integer.parseInt(editText_S2.getText().toString());\nToast.makeText(this, "${L('Toplam', 'Sum')}: " + (s1 + s2), Toast.LENGTH_SHORT).show();\ntextView_Sonuc.setText("${L('Sonuç', 'Result')}: " + (s1 + s2));\n`;
            const doc = await vscode.workspace.openTextDocument({ language: 'java', content });
            activeJavaDoc = doc;
            await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
            widgetsProvider.refresh();
            ensurePhonePanel(true);
        }),
        vscode.commands.registerCommand('androidLab.addWidget', async () => {
            const xmlInfo = getActiveLayoutXmlInfo();
            const doc = getTargetJavaDoc();
            if (!xmlInfo && !doc) {
                vscode.window.showInformationMessage(L('Önce bir Java veya res/layout/*.xml dosyası aç.', 'Open a Java file or a res/layout/*.xml file first.'));
                return;
            }
            const type = await vscode.window.showQuickPick(
                ['EditText', 'Button', 'TextView', 'Switch', 'CheckBox', 'ListView', 'ProgressBar', 'SeekBar', 'ImageView', 'Spinner'],
                { placeHolder: L('Eklenecek Android bileşen tipini seç', 'Choose the type of view to add') }
            );
            if (!type) return;
            const ws = getCurrentWidgets();
            const prefix = type.charAt(0).toLowerCase() + type.slice(1) + '_';
            const id = await vscode.window.showInputBox({ prompt: L('Bileşen android:id adı (R.id.<ad>)', 'android:id of the view (R.id.<name>)'), value: prefix + (ws.length + 1) });
            if (!id) return;
            const cleanId = id.replace(/[^A-Za-z0-9_]/g, '');
            const text = await vscode.window.showInputBox({ prompt: type === 'EditText' ? L('Başlangıç değeri', 'Initial value') : L('Görünen yazı (android:text)', 'Visible text (android:text)'), value: type === 'Button' ? L('Çalıştır', 'Run') : '' });
            let onClick = '';
            if (type === 'Button') {
                onClick = (await vscode.window.showInputBox({ prompt: L('Button onClick metot adı (isteğe bağlı)', 'Name of the onClick method (optional)'), value: L('islemYap', 'onAction') })) || '';
            }
            const newWidget = {
                id: cleanId, type, text: text || '', hint: type === 'EditText' ? cleanId : '',
                checked: false, onClick: onClick.replace(/[^A-Za-z0-9_]/g, ''), visibility: 0, enabled: true, progress: 0, max: 100
            };

            const syncXml = vscode.workspace.getConfiguration('androidLab').get('syncWidgetsToXml', true);
            if (xmlInfo && syncXml && fs.existsSync(xmlInfo.xmlPath)) {
                const updatedXml = appendWidgetToXml(xmlInfo.xmlText, newWidget);
                await replaceDocument(xmlInfo.xmlPath, updatedXml);
                widgetsByKey.delete(xmlInfo.xmlPath);
            } else {
                ws.push(newWidget);
            }
            widgetsProvider.refresh();
            pushStateToPhone();
        }),
        vscode.commands.registerCommand('androidLab.insertFindViewById', (item) => {
            const editor = vscode.window.activeTextEditor;
            if (!editor || !item || !item.widget) return;
            const w = item.widget;
            editor.insertSnippet(new vscode.SnippetString(`${w.type} ${w.id} = findViewById(R.id.${w.id});\n`));
        }),
        vscode.commands.registerCommand('androidLab.deleteWidget', async (item) => {
            if (!item || typeof item.widgetIndex !== 'number') return;
            const xmlInfo = getActiveLayoutXmlInfo();
            const syncXml = vscode.workspace.getConfiguration('androidLab').get('syncWidgetsToXml', true);
            if (xmlInfo && syncXml && item.widget && fs.existsSync(xmlInfo.xmlPath)) {
                const updatedXml = removeWidgetFromXml(xmlInfo.xmlText, item.widget.id);
                await replaceDocument(xmlInfo.xmlPath, updatedXml);
                widgetsByKey.delete(xmlInfo.xmlPath);
            } else {
                const ws = getCurrentWidgets();
                ws.splice(item.widgetIndex, 1);
            }
            widgetsProvider.refresh();
            pushStateToPhone();
        })
    );

    language.register(context);

    // Sync active Java/XML editors, config reload, & run-on-save
    context.subscriptions.push(
        vscode.workspace.onDidChangeConfiguration(async (ev) => {
            if (ev.affectsConfiguration('androidLab.androidSdkPath') || ev.affectsConfiguration('androidLab.jdkPath')) {
                runner.refreshJdk(config().get('jdkPath', ''));
                devicesProvider.refresh();
                projectProvider.refresh();
                await language.restart();
            }
            if (ev.affectsConfiguration('androidLab.languageFeatures')) language.toggled();
        }),
        vscode.window.onDidChangeActiveTextEditor((editor) => {
            if (!editor) return;
            if (editor.document.languageId === 'java') {
                activeJavaDoc = editor.document;
                projectProvider.refresh();
            } else if (editor.document.languageId !== 'xml') return;
            widgetsProvider.refresh();
            pushStateToPhone();
        }),
        vscode.workspace.onDidSaveTextDocument((doc) => {
            if (doc.languageId !== 'xml' && doc.languageId !== 'java') return;
            projectProvider.refresh();
            if (doc.languageId === 'xml') widgetsProvider.refresh();
            const project = projectOf(doc);
            if (!config().get('runOnSave', false)) return;
            // A project restarts only while its phone is open, and never in the middle of debugging.
            if (project) { const root = path.resolve(project.rootDir); if (panels.get('phone', root) && !debug.active(root)) runProject(root); } else if (doc.languageId === 'java') runLesson(doc);
        }),
        vscode.workspace.onDidChangeTextDocument((ev) => {
            if (!liveModeEnabled || ev.document.languageId !== 'java' || !phonePanel || !ev.contentChanges.length || projectOf(ev.document)) return;
            activeJavaDoc = ev.document;
            clearTimeout(liveDebounceTimer);
            liveDebounceTimer = setTimeout(() => runLesson(ev.document), 700);
        })
    );
    return { api, language, panels, debug };
}

function deactivate() {}

module.exports = { activate, deactivate };
