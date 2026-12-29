const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { AndroidRunner, inferWidgetsFromCode } = require('./lib/androidRunner');
const { getPhoneWebviewHtml } = require('./lib/phoneHtml');
const { locateToolchain, formatDoctorReport } = require('./lib/sdkLocator');
const { parseLayoutXml, appendWidgetToXml, removeWidgetFromXml } = require('./lib/xmlLayout');
const {
    detectAndroidProject,
    scaffoldProject,
    addActivityToProject,
    addLayoutToProject,
    addJavaClassToProject
} = require('./lib/projectManager');
const { buildProjectApk } = require('./lib/apkBuilder');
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
                command: 'mobilLab.openExample',
                title: 'Örneği Aç',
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
            const createItem = new vscode.TreeItem('Yeni Android Projesi Oluştur', vscode.TreeItemCollapsibleState.None);
            createItem.description = 'Zero-Gradle · 2 sn APK';
            createItem.iconPath = new vscode.ThemeIcon('folder-library');
            createItem.command = { command: 'mobilLab.newAndroidProject', title: 'Yeni Android Projesi Oluştur' };

            const docItem = new vscode.TreeItem('SDK & JDK Ortam Kontrolü', vscode.TreeItemCollapsibleState.None);
            docItem.description = 'aapt2 / d8 / adb / emulator';
            docItem.iconPath = new vscode.ThemeIcon('pulse');
            docItem.command = { command: 'mobilLab.checkEnvironment', title: 'Ortam Kontrolü' };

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
            manifestItem.command = { command: 'vscode.open', title: 'Manifest Aç', arguments: [vscode.Uri.file(proj.manifestPath)] };
            items.push(manifestItem);

            const stringsPath = path.join(proj.resDir, 'values', 'strings.xml');
            if (fs.existsSync(stringsPath)) {
                const stItem = new vscode.TreeItem('strings.xml', vscode.TreeItemCollapsibleState.None);
                stItem.description = `${Object.keys(proj.strings || {}).length} metin`;
                stItem.iconPath = new vscode.ThemeIcon('symbol-string');
                stItem.command = { command: 'vscode.open', title: 'strings.xml Aç', arguments: [vscode.Uri.file(stringsPath)] };
                items.push(stItem);
            }

            const actGroup = new vscode.TreeItem(`Java Kaynaklar (${proj.javaFiles.length})`, vscode.TreeItemCollapsibleState.Expanded);
            actGroup.groupKind = 'java';
            actGroup.iconPath = new vscode.ThemeIcon('symbol-class');
            items.push(actGroup);

            const layGroup = new vscode.TreeItem(`Layout XML (${proj.layouts.length})`, vscode.TreeItemCollapsibleState.Expanded);
            layGroup.groupKind = 'layouts';
            layGroup.iconPath = new vscode.ThemeIcon('layout');
            items.push(layGroup);

            const apkItem = new vscode.TreeItem(
                proj.hasApk ? 'app-debug.apk (Hazır)' : 'APK Henüz Derlenmedi',
                vscode.TreeItemCollapsibleState.None
            );
            apkItem.description = proj.hasApk ? 'Klasörü aç' : 'Derlemek için tıkla';
            apkItem.iconPath = new vscode.ThemeIcon('package');
            apkItem.command = {
                command: proj.hasApk ? 'mobilLab.openApkFolder' : 'mobilLab.buildApk',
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
                item.command = { command: 'vscode.open', title: 'Aç', arguments: [vscode.Uri.file(jf)] };
                return item;
            });
        }

        if (el.groupKind === 'layouts') {
            return proj.layouts.map(l => {
                const item = new vscode.TreeItem(l.fileName, vscode.TreeItemCollapsibleState.None);
                item.description = `R.layout.${l.name}`;
                item.iconPath = new vscode.ThemeIcon('layout');
                item.command = { command: 'vscode.open', title: 'Layout Aç', arguments: [vscode.Uri.file(l.fullPath)] };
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
            const devGroup = new vscode.TreeItem(`Bağlı Cihazlar (${this.devices.length})`, vscode.TreeItemCollapsibleState.Expanded);
            devGroup.groupKind = 'devices';
            devGroup.iconPath = new vscode.ThemeIcon('device-mobile');
            items.push(devGroup);

            const avdGroup = new vscode.TreeItem(`Kurulu Emülatörler (${this.avds.length})`, vscode.TreeItemCollapsibleState.Expanded);
            avdGroup.groupKind = 'avds';
            avdGroup.iconPath = new vscode.ThemeIcon('vm');
            items.push(avdGroup);

            return items;
        }

        if (el.groupKind === 'devices') {
            if (this.devices.length === 0) {
                const none = new vscode.TreeItem('Bağlı cihaz yok (USB veya Wi-Fi ADB)', vscode.TreeItemCollapsibleState.None);
                none.description = 'Wi-Fi Bağlan';
                none.iconPath = new vscode.ThemeIcon('radio-tower');
                none.command = { command: 'mobilLab.adbWirelessConnect', title: 'Wi-Fi ADB Bağlan' };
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
                const none = new vscode.TreeItem('AVD bulunamadı (Sanal Telefon veya USB cihaz kullan)', vscode.TreeItemCollapsibleState.None);
                none.iconPath = new vscode.ThemeIcon('info');
                return [none];
            }
            return this.avds.map(avd => {
                const item = new vscode.TreeItem(avd, vscode.TreeItemCollapsibleState.None);
                item.description = 'Emülatörü başlat';
                item.contextValue = 'avd';
                item.avdName = avd;
                item.iconPath = new vscode.ThemeIcon('play');
                item.command = { command: 'mobilLab.launchEmulator', title: 'Başlat', arguments: [item] };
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
    const desktopLabDir = path.join(os.homedir(), 'Desktop', 'MobilUygulamalarLab');
    const getSdkSrcDir = () => {
        const bundled = path.join(context.extensionPath, 'bundled', 'android-sdk', 'src');
        if (fs.existsSync(bundled)) return bundled;
        return path.join(desktopLabDir, 'android-sdk', 'src');
    };
    const getExamplesDir = () => {
        const desktopEx = path.join(desktopLabDir, 'ornekler');
        if (fs.existsSync(path.join(desktopEx, 'index.json'))) return desktopEx;
        return path.join(context.extensionPath, 'bundled', 'ornekler');
    };

    const getToolchain = () => {
        const cfg = vscode.workspace.getConfiguration('mobilLab');
        return locateToolchain({
            jdkPath: cfg.get('jdkPath', ''),
            androidSdkPath: cfg.get('androidSdkPath', '')
        });
    };

    const initialCfg = vscode.workspace.getConfiguration('mobilLab');
    const runner = new AndroidRunner(getSdkSrcDir(), initialCfg.get('jdkPath', ''));
    const diagnostics = vscode.languages.createDiagnosticCollection('mobil-lab');
    const outputChannel = vscode.window.createOutputChannel('Android Studio (Build & Logcat)');
    context.subscriptions.push(diagnostics, outputChannel);

    const widgetsByKey = new Map();
    const prefsByProject = new Map();
    let navStack = [];
    let currentExtras = {};
    let activeJavaDoc = null;
    let activeXmlDoc = null;
    let phonePanel = null;
    let liveModeEnabled = false;
    let liveDebounceTimer = null;
    let activeLogcat = null;

    function getActiveProject() {
        const editor = vscode.window.activeTextEditor;
        if (editor && editor.document && editor.document.uri.scheme === 'file') {
            const p = detectAndroidProject(editor.document.uri.fsPath);
            if (p) return p;
        }
        if (activeJavaDoc && activeJavaDoc.uri.scheme === 'file') {
            const p = detectAndroidProject(activeJavaDoc.uri.fsPath);
            if (p) return p;
        }
        for (const folder of (vscode.workspace.workspaceFolders || [])) {
            const p = detectAndroidProject(folder.uri.fsPath);
            if (p) return p;
        }
        return null;
    }

    const examplesProvider = new ExamplesTreeProvider(getExamplesDir);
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
        const proj = getActiveProject();
        if (editor && editor.document.languageId === 'xml') {
            const fp = editor.document.uri.fsPath || '';
            if (fp.toLowerCase().includes(`${path.sep}layout${path.sep}`)) {
                activeXmlDoc = editor.document;
                return { xmlPath: fp, xmlText: editor.document.getText(), project: proj, isXmlEditor: true };
            }
        }
        const javaDoc = getTargetJavaDoc();
        if (javaDoc && proj) {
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
        if (!doc) return [];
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

    vscode.window.registerTreeDataProvider('mobilLab.projectView', projectProvider);
    vscode.window.registerTreeDataProvider('mobilLab.devicesView', devicesProvider);
    vscode.window.registerTreeDataProvider('mobilLab.widgetsView', widgetsProvider);
    vscode.window.registerTreeDataProvider('mobilLab.examplesView', examplesProvider);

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

    function pushStateToPhone() {
        if (!phonePanel) return;
        const cfg = vscode.workspace.getConfiguration('mobilLab');
        const proj = getActiveProject();
        const xmlInfo = getActiveLayoutXmlInfo();
        const projectPayload = proj ? { appName: proj.appName, packageName: proj.packageName, kind: proj.kind } : null;

        if (xmlInfo && xmlInfo.isXmlEditor) {
            const ws = parseLayoutXml(xmlInfo.xmlText, proj ? proj.strings : {});
            phonePanel.webview.postMessage({
                type: 'state',
                fileName: path.basename(xmlInfo.xmlPath),
                title: proj ? proj.appName : path.basename(xmlInfo.xmlPath),
                mode: 'xml',
                widgets: ws,
                rawXml: xmlInfo.xmlText,
                xmlFileName: path.basename(xmlInfo.xmlPath),
                project: projectPayload,
                canGoBack: navStack.length > 0,
                phoneDark: cfg.get('phoneDark', false)
            });
            return;
        }

        const doc = getTargetJavaDoc();
        if (!doc) {
            phonePanel.webview.postMessage({
                type: 'state',
                fileName: proj ? proj.appName : 'Java veya XML dosyası seçilmedi',
                title: proj ? proj.appName : 'Android Studio (VS Code)',
                mode: 'activity',
                widgets: [],
                rawXml: '',
                xmlFileName: '',
                project: projectPayload,
                canGoBack: false,
                phoneDark: cfg.get('phoneDark', false)
            });
            return;
        }
        const code = doc.getText();
        const isSnippet = !/\bclass\s+[A-Za-z_]/.test(code);
        const ws = getCurrentWidgets();
        const matched = examplesProvider.getExamples().find(ex => path.normalize(ex.fullPath).toLowerCase() === path.normalize(doc.uri.fsPath || '').toLowerCase());
        phonePanel.webview.postMessage({
            type: 'state',
            fileName: path.basename(doc.fileName || 'MainActivity.java'),
            title: matched ? matched.title : (proj ? proj.appName : path.basename(doc.fileName || 'MainActivity.java')),
            mode: isSnippet ? 'snippet' : 'activity',
            widgets: ws,
            rawXml: xmlInfo ? xmlInfo.xmlText : '',
            xmlFileName: xmlInfo ? path.basename(xmlInfo.xmlPath) : '',
            project: projectPayload,
            canGoBack: navStack.length > 0,
            phoneDark: cfg.get('phoneDark', false)
        });
    }

    function ensurePhonePanel(preserveFocus = true) {
        if (phonePanel) {
            phonePanel.reveal(vscode.ViewColumn.Beside, preserveFocus);
            pushStateToPhone();
            return phonePanel;
        }
        phonePanel = vscode.window.createWebviewPanel(
            'mobilLabPhone',
            'Sanal Android',
            { viewColumn: vscode.ViewColumn.Beside, preserveFocus },
            { enableScripts: true, retainContextWhenHidden: true }
        );
        const nonce = crypto.randomBytes(12).toString('hex');
        phonePanel.webview.html = getPhoneWebviewHtml(nonce);
        phonePanel.onDidDispose(() => { phonePanel = null; });
        phonePanel.webview.onDidReceiveMessage(async (msg) => {
            if (msg.type === 'ready') {
                pushExamplesToPhone();
                pushStateToPhone();
            } else if (msg.type === 'syncWidgets') {
                const xmlInfo = getActiveLayoutXmlInfo();
                const doc = getTargetJavaDoc();
                const key = xmlInfo ? xmlInfo.xmlPath : (doc ? doc.uri.toString() : '');
                if (key && Array.isArray(msg.widgets)) {
                    widgetsByKey.set(key, msg.widgets);
                    widgetsProvider.refresh();
                }
            } else if (msg.type === 'run') {
                const xmlInfo = getActiveLayoutXmlInfo();
                const doc = getTargetJavaDoc();
                const key = xmlInfo ? xmlInfo.xmlPath : (doc ? doc.uri.toString() : '');
                if (key && Array.isArray(msg.widgets)) {
                    widgetsByKey.set(key, msg.widgets);
                    widgetsProvider.refresh();
                }
                await runActiveJava(msg.action || 'RUN');
            } else if (msg.type === 'navBack') {
                await navigateBackInSimulator();
            } else if (msg.type === 'buildApk') {
                await vscode.commands.executeCommand('mobilLab.buildApk');
            } else if (msg.type === 'buildAndDeploy') {
                await vscode.commands.executeCommand('mobilLab.buildAndDeploy');
            } else if (msg.type === 'setLiveMode') {
                liveModeEnabled = Boolean(msg.enabled);
                if (liveModeEnabled) await runActiveJava('RUN');
            } else if (msg.type === 'applyCode' && typeof msg.code === 'string') {
                const doc = getTargetJavaDoc();
                if (doc) {
                    const edit = new vscode.WorkspaceEdit();
                    const fullRange = new vscode.Range(0, 0, doc.lineCount, 0);
                    edit.replace(doc.uri, fullRange, msg.code);
                    await vscode.workspace.applyEdit(edit);
                    await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
                    vscode.window.showInformationMessage('Önizleme kodu VS Code editörüne uygulandı.');
                } else {
                    const newDoc = await vscode.workspace.openTextDocument({ language: 'java', content: msg.code });
                    activeJavaDoc = newDoc;
                    await vscode.window.showTextDocument(newDoc, vscode.ViewColumn.One);
                }
            } else if (msg.type === 'addWidget') {
                await vscode.commands.executeCommand('mobilLab.addWidget');
            }
        });
        return phonePanel;
    }

    async function navigateBackInSimulator() {
        if (navStack.length === 0) return;
        const prev = navStack.pop();
        currentExtras = prev.extras || {};
        if (prev.filePath && fs.existsSync(prev.filePath)) {
            const doc = await vscode.workspace.openTextDocument(prev.filePath);
            activeJavaDoc = doc;
            await vscode.window.showTextDocument(doc, vscode.ViewColumn.One, true);
            widgetsProvider.refresh();
            pushStateToPhone();
            await runActiveJava('RUN');
        }
    }

    async function runActiveJava(action = 'RUN') {
        const proj = getActiveProject();
        let doc = getTargetJavaDoc();

        // If user is on an XML file inside a project, run the launcher Activity automatically!
        if (!doc && proj && proj.javaFiles.length > 0) {
            const launcherSimple = proj.launcherActivity.split('.').pop() + '.java';
            const launcherFile = proj.javaFiles.find(f => path.basename(f) === launcherSimple) || proj.javaFiles[0];
            doc = await vscode.workspace.openTextDocument(launcherFile);
            activeJavaDoc = doc;
        }

        if (!doc) {
            vscode.window.showWarningMessage('Çalıştırmak için önce bir Java dosyası veya Android projesi aç.');
            return;
        }

        ensurePhonePanel(true);
        const ws = getCurrentWidgets();
        phonePanel.webview.postMessage({ type: 'running', label: 'Derleniyor...' });

        const prefKey = proj ? proj.rootDir : doc.uri.toString();
        const savedPrefs = prefsByProject.get(prefKey) || {};

        const code = doc.getText();
        const res = await runner.run(code, ws, action, {
            project: proj,
            activeFilePath: doc.uri.fsPath || '',
            extras: currentExtras,
            prefs: savedPrefs
        });

        // Update VS Code Diagnostics
        const diagList = [];
        for (const err of (res.compileErrors || [])) {
            const lineIdx = Math.max(0, Math.min(doc.lineCount - 1, (err.line || 1) - 1));
            const lineRange = doc.lineAt(lineIdx).range;
            const text = err.hint ? `${err.message} — İpucu: ${err.hint}` : err.message;
            diagList.push(new vscode.Diagnostic(lineRange, text, vscode.DiagnosticSeverity.Error));
        }
        for (const warn of (res.warnings || [])) {
            diagList.push(new vscode.Diagnostic(new vscode.Range(0, 0, 0, 1), warn, vscode.DiagnosticSeverity.Warning));
        }
        diagnostics.set(doc.uri, diagList);

        // Save SharedPreferences updates in session
        if (res.prefs && typeof res.prefs === 'object' && Object.keys(res.prefs).length > 0) {
            prefsByProject.set(prefKey, res.prefs);
        }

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

        // Multi-Screen Activity Navigation via Intent!
        if (res.ok && res.navigation && res.navigation.targetClass && proj) {
            const simple = res.navigation.targetClass.split('.').pop();
            const targetFile = proj.javaFiles.find(f => path.basename(f, '.java') === simple);
            if (targetFile && fs.existsSync(targetFile)) {
                navStack.push({ filePath: doc.uri.fsPath, extras: { ...currentExtras } });
                currentExtras = res.navigation.extras || {};
                const nextDoc = await vscode.workspace.openTextDocument(targetFile);
                activeJavaDoc = nextDoc;
                await vscode.window.showTextDocument(nextDoc, vscode.ViewColumn.One, true);
                widgetsProvider.refresh();
                pushStateToPhone();
                await runActiveJava('RUN');
                return;
            }
        }

        // Handle finish() -> navigate back on virtual phone
        if (res.ok && res.finished && navStack.length > 0) {
            await navigateBackInSimulator();
        }
    }

    async function runBuildApk(showNotify = true) {
        const proj = getActiveProject();
        if (!proj) {
            const act = await vscode.window.showWarningMessage(
                'Açık bir Android projesi bulunamadı. Yeni bir Android projesi oluşturmak ister misin?',
                'Yeni Android Projesi Oluştur'
            );
            if (act) await vscode.commands.executeCommand('mobilLab.newAndroidProject');
            return null;
        }

        await vscode.workspace.saveAll(false);
        const tc = getToolchain();
        outputChannel.show(true);
        outputChannel.appendLine(`\n=== APK Build: ${proj.appName} (${proj.packageName}) ===`);
        if (phonePanel) phonePanel.webview.postMessage({ type: 'running', label: 'APK Derleniyor...' });

        const result = await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: `APK Derleniyor: ${proj.appName}`,
            cancellable: false
        }, async (progress) => {
            return buildProjectApk(proj, tc, (line) => {
                outputChannel.appendLine(line);
                progress.report({ message: line });
            });
        });

        diagnostics.clear();
        if (!result.ok) {
            // Map javac compile errors to exact project files
            const byFile = new Map();
            for (const err of (result.compileErrors || [])) {
                if (!err.filePath || !fs.existsSync(err.filePath)) continue;
                const uri = vscode.Uri.file(err.filePath);
                const list = byFile.get(uri.toString()) || { uri, items: [] };
                const lineIdx = Math.max(0, (err.line || 1) - 1);
                list.items.push(new vscode.Diagnostic(
                    new vscode.Range(lineIdx, 0, lineIdx, 120),
                    err.message,
                    err.severity === 'warning' ? vscode.DiagnosticSeverity.Warning : vscode.DiagnosticSeverity.Error
                ));
                byFile.set(uri.toString(), list);
            }
            for (const entry of byFile.values()) {
                diagnostics.set(entry.uri, entry.items);
            }
            outputChannel.appendLine(`BUILD FAILED [${result.stage}]:\n${result.error}`);
            if (phonePanel) phonePanel.webview.postMessage({ type: 'status', error: true, text: `APK Hatası (${result.stage})` });
            vscode.window.showErrorMessage(`APK derleme hatası (${result.stage}). Detaylar "Android Studio (Build & Logcat)" panelinde.`);
            return result;
        }

        projectProvider.refresh();
        if (phonePanel) {
            phonePanel.webview.postMessage({
                type: 'status',
                error: false,
                text: `APK Hazır · ${(result.sizeBytes / 1024).toFixed(1)} KB (${result.durationMs} ms)`
            });
        }
        if (showNotify) {
            const pick = await vscode.window.showInformationMessage(
                `APK derlendi: build/app-debug.apk (${(result.sizeBytes / 1024).toFixed(1)} KB · ${result.durationMs} ms)`,
                'Cihaza Kur & Çalıştır',
                'APK Klasörünü Aç'
            );
            if (pick === 'Cihaza Kur & Çalıştır') {
                await runDeployToDevice(null, result);
            } else if (pick === 'APK Klasörünü Aç') {
                vscode.commands.executeCommand('revealFileInOS', vscode.Uri.file(result.apkPath));
            }
        }
        return result;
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
                { placeHolder: 'Uygulamanın kurulacağı Android cihazı seç' }
            );
            return pick ? pick.device : null;
        }
        const avds = await listAvds(tc);
        const choices = [];
        if (avds.length > 0) choices.push(`Emülatörü Başlat (${avds[0]})`);
        choices.push('Wi-Fi ADB Bağlan');
        const sel = await vscode.window.showWarningMessage(
            'Bağlı Android cihaz veya açık emülatör bulunamadı.',
            ...choices
        );
        if (sel && sel.startsWith('Emülatörü Başlat')) {
            launchEmulator(tc, avds[0]);
            vscode.window.showInformationMessage(`${avds[0]} emülatörü başlatılıyor. Açıldığında tekrar "Cihaza Kur"a bas.`);
        } else if (sel === 'Wi-Fi ADB Bağlan') {
            await vscode.commands.executeCommand('mobilLab.adbWirelessConnect');
        }
        return null;
    }

    async function runDeployToDevice(itemArg = null, prebuiltResult = null) {
        const tc = getToolchain();
        if (!tc.canUseAdb) {
            vscode.window.showErrorMessage('ADB bulunamadı. Android SDK platform-tools yolunu kontrol et.');
            return;
        }
        const device = await pickOnlineDevice(tc, itemArg);
        if (!device) return;

        const buildRes = prebuiltResult || await runBuildApk(false);
        if (!buildRes || !buildRes.ok) return;

        outputChannel.show(true);
        const deployRes = await vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: `${device.model} cihazına kuruluyor...`,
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
            vscode.window.showErrorMessage(`Kurulum hatası: ${deployRes.error}`);
            return;
        }
        if (phonePanel) {
            phonePanel.webview.postMessage({ type: 'status', error: false, text: `${device.model} üzerinde çalışıyor` });
        }
        vscode.window.showInformationMessage(`Uygulama ${device.model} cihazında başlatıldı!`);
    }

    // Status Bar Controls
    const statusRunBtn = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 102);
    statusRunBtn.text = '$(play) Sanal Çalıştır';
    statusRunBtn.tooltip = 'Aktif Java dosyasını Sanal Android Telefonda çalıştır (Ctrl+Alt+R)';
    statusRunBtn.command = 'mobilLab.runActiveFile';
    statusRunBtn.show();

    const statusBuildBtn = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 101);
    statusBuildBtn.text = '$(package) APK Derle';
    statusBuildBtn.tooltip = 'Android Studio olmadan imzalı gerçek .apk derle (Ctrl+Alt+B)';
    statusBuildBtn.command = 'mobilLab.buildApk';
    statusBuildBtn.show();

    const statusDeployBtn = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    statusDeployBtn.text = '$(rocket) Cihaza Kur';
    statusDeployBtn.tooltip = 'APK derle ve bağlı Android telefona / emülatöre kur (Ctrl+Alt+D)';
    statusDeployBtn.command = 'mobilLab.buildAndDeploy';
    statusDeployBtn.show();

    context.subscriptions.push(statusRunBtn, statusBuildBtn, statusDeployBtn);

    // Commands
    context.subscriptions.push(
        vscode.commands.registerCommand('mobilLab.newAndroidProject', async () => {
            const appName = await vscode.window.showInputBox({
                prompt: 'Uygulama Adı (App Name)',
                value: 'MyAndroidApp'
            });
            if (!appName) return;

            const safeSlug = appName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'myapp';
            const packageName = await vscode.window.showInputBox({
                prompt: 'Paket Adı (Package ID)',
                value: `com.example.${safeSlug}`
            });
            if (!packageName) return;

            const tplPick = await vscode.window.showQuickPick([
                { label: 'Boş Uygulama (Empty Activity)', description: 'Zero-Gradle · EditText + Button + Toast · ~2 sn APK', id: 'native-empty' },
                { label: 'Çok Ekranlı Uygulama (Multi-Screen)', description: 'MainActivity -> DetailActivity + Intent veri aktarımı', id: 'native-multiscreen' },
                { label: 'Not Defteri / Liste (ListView + SharedPreferences)', description: 'Gerçek kalıcı kayıtlı dinamik liste uygulaması', id: 'native-notes' }
            ], { placeHolder: 'Başlangıç şablonunu seç' });
            if (!tplPick) return;

            const parentPick = await vscode.window.showOpenDialog({
                canSelectFiles: false,
                canSelectFolders: true,
                canSelectMany: false,
                openLabel: 'Projeyi Buraya Oluştur'
            });
            if (!parentPick || !parentPick[0]) return;

            const projectDir = path.join(parentPick[0].fsPath, appName.replace(/[^A-Za-z0-9_-]/g, ''));
            const tc = getToolchain();
            const proj = scaffoldProject(projectDir, {
                appName,
                packageName,
                template: tplPick.id,
                minSdk: 24,
                targetSdk: Math.min(35, tc.sdk.targetApi || 35)
            });

            const openAction = await vscode.window.showInformationMessage(
                `Android projesi oluşturuldu: ${proj.rootDir}`,
                'Bu Pencerede Aç',
                'Yeni Pencerede Aç'
            );
            if (openAction === 'Bu Pencerede Aç') {
                await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.file(proj.rootDir), false);
            } else if (openAction === 'Yeni Pencerede Aç') {
                await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.file(proj.rootDir), true);
            }
        }),

        vscode.commands.registerCommand('mobilLab.addProjectActivity', async () => {
            const proj = getActiveProject();
            if (!proj) {
                vscode.window.showWarningMessage('Önce bir Android projesi aç (veya Yeni Android Projesi Oluştur).');
                return;
            }
            const name = await vscode.window.showInputBox({ prompt: 'Yeni Activity sınıf adı', value: 'SecondActivity' });
            if (!name) return;
            const created = addActivityToProject(proj, name);
            projectProvider.refresh();
            const doc = await vscode.workspace.openTextDocument(created.javaPath);
            activeJavaDoc = doc;
            await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
            vscode.window.showInformationMessage(`${created.className}, ${created.layoutName}.xml ve AndroidManifest kaydı oluşturuldu.`);
        }),

        vscode.commands.registerCommand('mobilLab.addProjectLayout', async () => {
            const proj = getActiveProject();
            if (!proj) {
                vscode.window.showWarningMessage('Önce bir Android projesi aç.');
                return;
            }
            const name = await vscode.window.showInputBox({ prompt: 'Yeni Layout dosya adı (.xml hariç)', value: 'activity_ayarlar' });
            if (!name) return;
            const created = addLayoutToProject(proj, name);
            projectProvider.refresh();
            const doc = await vscode.workspace.openTextDocument(created.fullPath);
            await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
        }),

        vscode.commands.registerCommand('mobilLab.addProjectClass', async () => {
            const proj = getActiveProject();
            if (!proj) {
                vscode.window.showWarningMessage('Önce bir Android projesi aç.');
                return;
            }
            const name = await vscode.window.showInputBox({ prompt: 'Yeni Java sınıf adı', value: 'Ogrenci' });
            if (!name) return;
            const created = addJavaClassToProject(proj, name);
            projectProvider.refresh();
            const doc = await vscode.workspace.openTextDocument(created.fullPath);
            await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
        }),

        vscode.commands.registerCommand('mobilLab.buildApk', () => runBuildApk(true)),
        vscode.commands.registerCommand('mobilLab.buildAndDeploy', (item) => runDeployToDevice(item, null)),

        vscode.commands.registerCommand('mobilLab.launchEmulator', async (item) => {
            const tc = getToolchain();
            if (!tc.canLaunchEmulator) {
                vscode.window.showErrorMessage('Android Emulator bulunamadı.');
                return;
            }
            let avdName = item && item.avdName;
            if (!avdName) {
                const avds = await listAvds(tc);
                if (avds.length === 0) {
                    vscode.window.showWarningMessage('Kurulu AVD emülatör bulunamadı.');
                    return;
                }
                avdName = avds.length === 1 ? avds[0] : await vscode.window.showQuickPick(avds, { placeHolder: 'Başlatılacak emülatörü seç' });
            }
            if (!avdName) return;
            launchEmulator(tc, avdName);
            vscode.window.showInformationMessage(`${avdName} emülatörü başlatılıyor...`);
            setTimeout(() => devicesProvider.refresh(), 5000);
        }),

        vscode.commands.registerCommand('mobilLab.adbWirelessConnect', async () => {
            const tc = getToolchain();
            if (!tc.canUseAdb) {
                vscode.window.showErrorMessage('ADB bulunamadı.');
                return;
            }
            const addr = await vscode.window.showInputBox({
                prompt: 'Telefonun Kablosuz Hata Ayıklama adresi (IP:Port)',
                placeHolder: '192.168.1.42:5555'
            });
            if (!addr) return;
            const res = await connectWirelessAdb(tc, addr);
            devicesProvider.refresh();
            if (res.ok) vscode.window.showInformationMessage(`Bağlandı: ${res.message}`);
            else vscode.window.showErrorMessage(`Bağlantı başarısız: ${res.message}`);
        }),

        vscode.commands.registerCommand('mobilLab.startDeviceLogcat', async (item) => {
            if (activeLogcat) {
                activeLogcat.stop();
                activeLogcat = null;
                outputChannel.appendLine('--- Cihaz Logcat durduruldu ---');
                vscode.window.showInformationMessage('Cihaz Logcat akışı durduruldu.');
                return;
            }
            const tc = getToolchain();
            const device = await pickOnlineDevice(tc, item);
            if (!device) return;
            const proj = getActiveProject();
            outputChannel.show(true);
            outputChannel.appendLine(`--- Canlı Logcat başlatıldı: ${device.model} (${device.serial}) ---`);
            activeLogcat = await startLogcatStream(
                tc,
                device.serial,
                proj ? proj.packageName : '',
                (line) => {
                    outputChannel.appendLine(line);
                    if (phonePanel) {
                        const m = line.match(/^([VDIWEF])\/([^(]+)\(\s*\d+\):\s*(.*)$/);
                        phonePanel.webview.postMessage({
                            type: 'deviceLog',
                            level: m ? m[1] : 'I',
                            tag: m ? m[2].trim() : 'ADB',
                            message: m ? m[3] : line
                        });
                    }
                },
                () => { activeLogcat = null; }
            );
            vscode.window.showInformationMessage(`Canlı Logcat başlatıldı (${device.model}). Durdurmak için komutu tekrar çalıştır.`);
        }),

        vscode.commands.registerCommand('mobilLab.deviceScreenshot', async (item) => {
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
                vscode.window.showErrorMessage(`Ekran görüntüsü alınamadı: ${res.error}`);
            }
        }),

        vscode.commands.registerCommand('mobilLab.uninstallApp', async (item) => {
            const proj = getActiveProject();
            if (!proj) {
                vscode.window.showWarningMessage('Önce bir Android projesi aç.');
                return;
            }
            const tc = getToolchain();
            const device = await pickOnlineDevice(tc, item);
            if (!device) return;
            const res = await uninstallApp(tc, device.serial, proj.packageName);
            vscode.window.showInformationMessage(`${proj.packageName}: ${res.message}`);
        }),

        vscode.commands.registerCommand('mobilLab.checkEnvironment', () => {
            const tc = getToolchain();
            const report = formatDoctorReport(tc);
            outputChannel.show(true);
            outputChannel.appendLine('\n' + report);
            if (tc.canBuildApk) {
                vscode.window.showInformationMessage(`Android SDK & JDK hazır! (Build-Tools ${tc.sdk.buildToolsVersion}, ${tc.sdk.platformName})`);
            } else {
                vscode.window.showWarningMessage('Android SDK veya JDK eksik. Detaylar Output panelinde.');
            }
        }),

        vscode.commands.registerCommand('mobilLab.openApkFolder', () => {
            const proj = getActiveProject();
            if (proj && fs.existsSync(proj.apkPath)) {
                vscode.commands.executeCommand('revealFileInOS', vscode.Uri.file(proj.apkPath));
            } else {
                vscode.window.showInformationMessage('Henüz derlenmiş APK bulunamadı. Önce "APK Derle" çalıştır.');
            }
        }),

        vscode.commands.registerCommand('mobilLab.refreshProject', () => projectProvider.refresh()),
        vscode.commands.registerCommand('mobilLab.refreshDevices', () => devicesProvider.refresh()),

        vscode.commands.registerCommand('mobilLab.openPhone', () => ensurePhonePanel(true)),
        vscode.commands.registerCommand('mobilLab.openCodePreview', () => {
            ensurePhonePanel(true);
            pushExamplesToPhone();
            if (phonePanel) phonePanel.webview.postMessage({ type: 'openPreview' });
        }),
        vscode.commands.registerCommand('mobilLab.previewExample', (item) => {
            const ex = item && item.meta ? item.meta.example : item;
            ensurePhonePanel(true);
            pushExamplesToPhone();
            if (phonePanel) {
                phonePanel.webview.postMessage({ type: 'openPreview', exampleId: ex ? ex.id : undefined });
            }
        }),
        vscode.commands.registerCommand('mobilLab.runActiveFile', () => runActiveJava('RUN')),
        vscode.commands.registerCommand('mobilLab.refreshExamples', () => {
            examplesProvider.refresh();
            pushExamplesToPhone();
        }),
        vscode.commands.registerCommand('mobilLab.openExample', async (example) => {
            if (!example || !fs.existsSync(example.fullPath)) return;
            const doc = await vscode.workspace.openTextDocument(example.fullPath);
            activeJavaDoc = doc;
            navStack = [];
            currentExtras = {};
            widgetsByKey.set(doc.uri.toString(), JSON.parse(JSON.stringify(example.widgets || [])));
            await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
            widgetsProvider.refresh();
            ensurePhonePanel(true);
            pushStateToPhone();
        }),
        vscode.commands.registerCommand('mobilLab.newActivity', async () => {
            const content = `import android.app.Activity;\nimport android.os.Bundle;\nimport android.view.View;\nimport android.widget.EditText;\nimport android.widget.TextView;\nimport android.widget.Toast;\n\npublic class MainActivity extends Activity {\n    EditText editText_1;\n    TextView textView_Sonuc;\n\n    @Override\n    protected void onCreate(Bundle savedInstanceState) {\n        super.onCreate(savedInstanceState);\n        setContentView(R.layout.activity_main);\n        editText_1 = findViewById(R.id.editText_1);\n        textView_Sonuc = findViewById(R.id.textView_Sonuc);\n    }\n\n    public void kontrolEt(View view) {\n        int sayi = Integer.parseInt(editText_1.getText().toString());\n        Toast.makeText(this, "Girilen: " + sayi, Toast.LENGTH_SHORT).show();\n        textView_Sonuc.setText("Sonuç: " + sayi);\n    }\n}\n`;
            const doc = await vscode.workspace.openTextDocument({ language: 'java', content });
            activeJavaDoc = doc;
            await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
            widgetsProvider.refresh();
            ensurePhonePanel(true);
        }),
        vscode.commands.registerCommand('mobilLab.newSnippet', async () => {
            const content = `// HIZLI KOD MODU — Sınıf yazmadan doğrudan Toast / if / for dene!\nint s1 = Integer.parseInt(editText_S1.getText().toString());\nint s2 = Integer.parseInt(editText_S2.getText().toString());\nToast.makeText(this, "Toplam: " + (s1 + s2), Toast.LENGTH_SHORT).show();\ntextView_Sonuc.setText("Sonuç: " + (s1 + s2));\n`;
            const doc = await vscode.workspace.openTextDocument({ language: 'java', content });
            activeJavaDoc = doc;
            await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
            widgetsProvider.refresh();
            ensurePhonePanel(true);
        }),
        vscode.commands.registerCommand('mobilLab.addWidget', async () => {
            const xmlInfo = getActiveLayoutXmlInfo();
            const doc = getTargetJavaDoc();
            if (!xmlInfo && !doc) {
                vscode.window.showInformationMessage('Önce bir Java veya res/layout/*.xml dosyası aç.');
                return;
            }
            const type = await vscode.window.showQuickPick(
                ['EditText', 'Button', 'TextView', 'Switch', 'CheckBox', 'ListView', 'ProgressBar', 'SeekBar', 'ImageView', 'Spinner'],
                { placeHolder: 'Eklenecek Android bileşen tipini seç' }
            );
            if (!type) return;
            const ws = getCurrentWidgets();
            const prefix = type.charAt(0).toLowerCase() + type.slice(1) + '_';
            const id = await vscode.window.showInputBox({ prompt: 'Bileşen android:id adı (R.id.<ad>)', value: prefix + (ws.length + 1) });
            if (!id) return;
            const cleanId = id.replace(/[^A-Za-z0-9_]/g, '');
            const text = await vscode.window.showInputBox({ prompt: type === 'EditText' ? 'Başlangıç değeri' : 'Görünen yazı (android:text)', value: type === 'Button' ? 'Çalıştır' : '' });
            let onClick = '';
            if (type === 'Button') {
                onClick = (await vscode.window.showInputBox({ prompt: 'Button onClick metot adı (isteğe bağlı)', value: 'islemYap' })) || '';
            }
            const newWidget = {
                id: cleanId, type, text: text || '', hint: type === 'EditText' ? cleanId : '',
                checked: false, onClick: onClick.replace(/[^A-Za-z0-9_]/g, ''), visibility: 0, enabled: true, progress: 0, max: 100
            };

            const syncXml = vscode.workspace.getConfiguration('mobilLab').get('syncWidgetsToXml', true);
            if (xmlInfo && syncXml && fs.existsSync(xmlInfo.xmlPath)) {
                const updatedXml = appendWidgetToXml(xmlInfo.xmlText, newWidget);
                fs.writeFileSync(xmlInfo.xmlPath, updatedXml, 'utf8');
                widgetsByKey.delete(xmlInfo.xmlPath);
            } else {
                ws.push(newWidget);
            }
            widgetsProvider.refresh();
            pushStateToPhone();
        }),
        vscode.commands.registerCommand('mobilLab.insertFindViewById', (item) => {
            const editor = vscode.window.activeTextEditor;
            if (!editor || !item || !item.widget) return;
            const w = item.widget;
            editor.insertSnippet(new vscode.SnippetString(`${w.type} ${w.id} = findViewById(R.id.${w.id});\n`));
        }),
        vscode.commands.registerCommand('mobilLab.deleteWidget', (item) => {
            if (!item || typeof item.widgetIndex !== 'number') return;
            const xmlInfo = getActiveLayoutXmlInfo();
            const syncXml = vscode.workspace.getConfiguration('mobilLab').get('syncWidgetsToXml', true);
            if (xmlInfo && syncXml && item.widget && fs.existsSync(xmlInfo.xmlPath)) {
                const updatedXml = removeWidgetFromXml(xmlInfo.xmlText, item.widget.id);
                fs.writeFileSync(xmlInfo.xmlPath, updatedXml, 'utf8');
                widgetsByKey.delete(xmlInfo.xmlPath);
            } else {
                const ws = getCurrentWidgets();
                ws.splice(item.widgetIndex, 1);
            }
            widgetsProvider.refresh();
            pushStateToPhone();
        })
    );

    // Java Android IntelliSense (R.id.*, R.layout.*, R.string.*, Toast.*, Log.*, View.*, Intent.*, AlertDialog.*)
    context.subscriptions.push(
        vscode.languages.registerCompletionItemProvider('java', {
            provideCompletionItems(document, position) {
                const lineText = document.lineAt(position).text.slice(0, position.character);
                const items = [];
                const proj = getActiveProject();

                if (lineText.endsWith('R.id.')) {
                    for (const w of getCurrentWidgets()) {
                        const ci = new vscode.CompletionItem(w.id, vscode.CompletionItemKind.Field);
                        ci.detail = `Android ${w.type}`;
                        items.push(ci);
                    }
                } else if (lineText.endsWith('R.layout.') && proj) {
                    for (const l of proj.layouts) {
                        const ci = new vscode.CompletionItem(l.name, vscode.CompletionItemKind.Field);
                        ci.detail = l.fileName;
                        items.push(ci);
                    }
                } else if (lineText.endsWith('R.string.') && proj) {
                    for (const [k, v] of Object.entries(proj.strings || {})) {
                        const ci = new vscode.CompletionItem(k, vscode.CompletionItemKind.Field);
                        ci.detail = `"${v}"`;
                        items.push(ci);
                    }
                } else if (lineText.endsWith('Toast.')) {
                    const mk = new vscode.CompletionItem('makeText(...).show()', vscode.CompletionItemKind.Method);
                    mk.insertText = new vscode.SnippetString('makeText(${1:this}, "${2:Mesaj}", Toast.LENGTH_SHORT).show();');
                    mk.detail = 'Android Toast mesajı (.show() dahil)';
                    items.push(mk);
                    items.push(new vscode.CompletionItem('LENGTH_SHORT', vscode.CompletionItemKind.Constant));
                    items.push(new vscode.CompletionItem('LENGTH_LONG', vscode.CompletionItemKind.Constant));
                } else if (lineText.endsWith('Log.')) {
                    for (const lvl of ['i', 'd', 'w', 'e']) {
                        const ci = new vscode.CompletionItem(`${lvl}(tag, msg)`, vscode.CompletionItemKind.Method);
                        ci.insertText = new vscode.SnippetString(`${lvl}("\${1:Etiket}", "\${2:Mesaj}");`);
                        items.push(ci);
                    }
                } else if (lineText.endsWith('View.')) {
                    items.push(new vscode.CompletionItem('VISIBLE', vscode.CompletionItemKind.Constant));
                    items.push(new vscode.CompletionItem('GONE', vscode.CompletionItemKind.Constant));
                    items.push(new vscode.CompletionItem('INVISIBLE', vscode.CompletionItemKind.Constant));
                } else if (lineText.endsWith('AlertDialog.')) {
                    const b = new vscode.CompletionItem('Builder(this)...show()', vscode.CompletionItemKind.Snippet);
                    b.insertText = new vscode.SnippetString('Builder(${1:this})\n    .setTitle("${2:Başlık}")\n    .setMessage("${3:Mesaj}")\n    .setPositiveButton("Tamam", null)\n    .show();');
                    items.push(b);
                }
                return items;
            }
        }, '.'),

        // XML Android Layout IntelliSense
        vscode.languages.registerCompletionItemProvider('xml', {
            provideCompletionItems(document, position) {
                const lineText = document.lineAt(position).text.slice(0, position.character);
                const items = [];
                if (lineText.endsWith('android:')) {
                    const attrs = [
                        ['id', 'id="@+id/${1:view_1}"'],
                        ['layout_width', 'layout_width="${1|match_parent,wrap_content|}"'],
                        ['layout_height', 'layout_height="${1|wrap_content,match_parent|}"'],
                        ['text', 'text="${1:Metin}"'],
                        ['hint', 'hint="${1:İpucu}"'],
                        ['onClick', 'onClick="${1:metotAdi}"'],
                        ['orientation', 'orientation="${1|vertical,horizontal|}"'],
                        ['padding', 'padding="${1:16dp}"'],
                        ['layout_marginBottom', 'layout_marginBottom="${1:12dp}"'],
                        ['textSize', 'textSize="${1:16sp}"'],
                        ['visibility', 'visibility="${1|visible,invisible,gone|}"'],
                        ['checked', 'checked="${1|true,false|}"']
                    ];
                    for (const [label, snip] of attrs) {
                        const ci = new vscode.CompletionItem(label, vscode.CompletionItemKind.Property);
                        ci.insertText = new vscode.SnippetString(snip);
                        items.push(ci);
                    }
                } else if (lineText.endsWith('<')) {
                    for (const tag of ['EditText', 'Button', 'TextView', 'Switch', 'CheckBox', 'ListView', 'ProgressBar', 'SeekBar', 'ImageView', 'LinearLayout']) {
                        const ci = new vscode.CompletionItem(tag, vscode.CompletionItemKind.Class);
                        ci.insertText = new vscode.SnippetString(`${tag}\n    android:id="@+id/${tag.charAt(0).toLowerCase() + tag.slice(1)}_\${1:1}"\n    android:layout_width="match_parent"\n    android:layout_height="wrap_content"\n    android:layout_marginBottom="12dp" />`);
                        items.push(ci);
                    }
                }
                return items;
            }
        }, ':', '<')
    );

    // Sync active Java/XML editors, live XML preview, config reload, & run-on-save
    context.subscriptions.push(
        vscode.workspace.onDidChangeConfiguration((ev) => {
            if (ev.affectsConfiguration('mobilLab.jdkPath')) {
                runner.refreshJdk(vscode.workspace.getConfiguration('mobilLab').get('jdkPath', ''));
            }
            if (ev.affectsConfiguration('mobilLab.androidSdkPath') || ev.affectsConfiguration('mobilLab.jdkPath')) {
                devicesProvider.refresh();
                projectProvider.refresh();
            }
        }),
        vscode.window.onDidChangeActiveTextEditor((editor) => {
            if (!editor) return;
            if (editor.document.languageId === 'java') {
                activeJavaDoc = editor.document;
                widgetsProvider.refresh();
                projectProvider.refresh();
                pushStateToPhone();
            } else if (editor.document.languageId === 'xml') {
                activeXmlDoc = editor.document;
                widgetsProvider.refresh();
                pushStateToPhone();
            }
        }),
        vscode.workspace.onDidSaveTextDocument((doc) => {
            if (doc.languageId === 'xml') {
                widgetsProvider.refresh();
                projectProvider.refresh();
                pushStateToPhone();
            } else if (doc.languageId === 'java') {
                projectProvider.refresh();
                if (vscode.workspace.getConfiguration('mobilLab').get('runOnSave', false)) {
                    activeJavaDoc = doc;
                    runActiveJava('RUN');
                }
            }
        }),
        vscode.workspace.onDidChangeTextDocument((ev) => {
            if (ev.document.languageId === 'xml' && phonePanel) {
                const fp = ev.document.uri.fsPath || '';
                if (fp.toLowerCase().includes(`${path.sep}layout${path.sep}`)) {
                    pushStateToPhone();
                    widgetsProvider.refresh();
                }
                return;
            }
            if (!liveModeEnabled || ev.document.languageId !== 'java' || !phonePanel) return;
            activeJavaDoc = ev.document;
            clearTimeout(liveDebounceTimer);
            liveDebounceTimer = setTimeout(() => {
                runActiveJava('RUN');
            }, 700);
        })
    );
}

function deactivate() {}

module.exports = { activate, deactivate };
