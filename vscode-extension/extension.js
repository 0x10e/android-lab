const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { AndroidRunner, inferWidgetsFromCode } = require('./lib/androidRunner');
const { getPhoneWebviewHtml } = require('./lib/phoneHtml');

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

    getTreeItem(el) {
        return el;
    }

    getChildren(el) {
        const all = this.getExamples();
        if (!el) {
            const units = [...new Set(all.map(e => e.unit))];
            return units.map(u => new ExampleItem(`${u} (${all.filter(e => e.unit === u).length})`, vscode.TreeItemCollapsibleState.Expanded, { unit: u }));
        }
        if (el.meta.unit) {
            return all
                .filter(e => e.unit === el.meta.unit)
                .map(ex => new ExampleItem(ex.title, vscode.TreeItemCollapsibleState.None, { example: ex }));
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

    getTreeItem(el) {
        return el;
    }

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
                        : (w.type === 'Switch' || w.type === 'CheckBox' ? 'pass' : 'symbol-string'))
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

    const runner = new AndroidRunner(getSdkSrcDir());
    const diagnostics = vscode.languages.createDiagnosticCollection('mobil-lab');
    const outputChannel = vscode.window.createOutputChannel('Mobil 11 Android Logcat');
    context.subscriptions.push(diagnostics, outputChannel);

    const widgetsByDoc = new Map();
    let activeJavaDoc = null;
    let phonePanel = null;
    let liveModeEnabled = false;
    let liveDebounceTimer = null;

    const examplesProvider = new ExamplesTreeProvider(getExamplesDir);
    const getCurrentWidgets = () => {
        const doc = getTargetJavaDoc();
        if (!doc) return [];
        const key = doc.uri.toString();
        if (!widgetsByDoc.has(key)) {
            const matched = examplesProvider.getExamples().find(ex => path.normalize(ex.fullPath).toLowerCase() === path.normalize(doc.uri.fsPath || '').toLowerCase());
            const initWidgets = matched
                ? JSON.parse(JSON.stringify(matched.widgets || []))
                : inferWidgetsFromCode(doc.getText());
            widgetsByDoc.set(key, initWidgets);
        }
        return widgetsByDoc.get(key);
    };

    const widgetsProvider = new WidgetsTreeProvider(getCurrentWidgets);
    vscode.window.registerTreeDataProvider('mobilLab.examplesView', examplesProvider);
    vscode.window.registerTreeDataProvider('mobilLab.widgetsView', widgetsProvider);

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
        const doc = getTargetJavaDoc();
        const cfg = vscode.workspace.getConfiguration('mobilLab');
        if (!doc) {
            phonePanel.webview.postMessage({
                type: 'state',
                fileName: 'Java dosyası seçilmedi',
                title: 'MobilUygulamalar11',
                mode: 'activity',
                widgets: [],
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
            title: matched ? matched.title : path.basename(doc.fileName || 'MainActivity.java'),
            mode: isSnippet ? 'snippet' : 'activity',
            widgets: ws,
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
                const doc = getTargetJavaDoc();
                if (doc && Array.isArray(msg.widgets)) {
                    widgetsByDoc.set(doc.uri.toString(), msg.widgets);
                    widgetsProvider.refresh();
                }
            } else if (msg.type === 'run') {
                const doc = getTargetJavaDoc();
                if (doc && Array.isArray(msg.widgets)) {
                    widgetsByDoc.set(doc.uri.toString(), msg.widgets);
                    widgetsProvider.refresh();
                }
                await runActiveJava(msg.action || 'RUN');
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

    async function runActiveJava(action = 'RUN') {
        const doc = getTargetJavaDoc();
        if (!doc) {
            vscode.window.showWarningMessage('Çalıştırmak için önce bir Java dosyası aç (veya Mobil 11 Android panelinden bir örnek seç).');
            return;
        }
        ensurePhonePanel(true);
        const ws = getCurrentWidgets();
        phonePanel.webview.postMessage({ type: 'running' });

        const code = doc.getText();
        const res = await runner.run(code, ws, action);

        // Update VS Code Diagnostics (native red/yellow squigglies!)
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

        // Sync updated widget state back to extension memory
        if (Array.isArray(res.views) && res.views.length > 0) {
            const map = new Map(res.views.map(v => [v.id, v]));
            for (const w of ws) {
                const u = map.get(w.id);
                if (u) {
                    if (w.type !== 'Button') w.text = u.text;
                    w.checked = u.checked;
                    w.visibility = u.visibility;
                    w.enabled = u.enabled;
                }
            }
            widgetsProvider.refresh();
        }

        // Write Logcat lines into VS Code Output panel too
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

    // Status bar Run button
    const statusBtn = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    statusBtn.text = '$(play) Android Çalıştır';
    statusBtn.tooltip = 'Aktif Java dosyasını Sanal Android Telefonda çalıştır (Ctrl+Alt+R)';
    statusBtn.command = 'mobilLab.runActiveFile';
    statusBtn.show();
    context.subscriptions.push(statusBtn);

    // Commands
    context.subscriptions.push(
        vscode.commands.registerCommand('mobilLab.openPhone', () => {
            ensurePhonePanel(true);
        }),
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
            widgetsByDoc.set(doc.uri.toString(), JSON.parse(JSON.stringify(example.widgets || [])));
            await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
            widgetsProvider.refresh();
            ensurePhonePanel(true);
            pushStateToPhone();
        }),
        vscode.commands.registerCommand('mobilLab.newActivity', async () => {
            const content = `import android.os.Bundle;\nimport android.view.View;\nimport android.widget.EditText;\nimport android.widget.TextView;\nimport android.widget.Toast;\nimport androidx.appcompat.app.AppCompatActivity;\n\npublic class MainActivity extends AppCompatActivity {\n    EditText editText_1;\n    TextView textView_Sonuc;\n\n    @Override\n    protected void onCreate(Bundle savedInstanceState) {\n        super.onCreate(savedInstanceState);\n        setContentView(R.layout.activity_main);\n        editText_1 = findViewById(R.id.editText_1);\n        textView_Sonuc = findViewById(R.id.textView_Sonuc);\n    }\n\n    public void kontrolEt(View view) {\n        int sayi = Integer.parseInt(editText_1.getText().toString());\n        Toast.makeText(this, "Girilen: " + sayi, Toast.LENGTH_SHORT).show();\n        textView_Sonuc.setText("Sonuç: " + sayi);\n    }\n}\n`;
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
            const doc = getTargetJavaDoc();
            if (!doc) {
                vscode.window.showInformationMessage('Önce bir Java dosyası aç.');
                return;
            }
            const type = await vscode.window.showQuickPick(['EditText', 'Button', 'TextView', 'Switch', 'CheckBox'], { placeHolder: 'Eklenecek Android bileşen tipini seç' });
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
            ws.push({
                id: cleanId, type, text: text || '', hint: type === 'EditText' ? cleanId : '',
                checked: false, onClick: onClick.replace(/[^A-Za-z0-9_]/g, ''), visibility: 0, enabled: true
            });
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
            const ws = getCurrentWidgets();
            ws.splice(item.widgetIndex, 1);
            widgetsProvider.refresh();
            pushStateToPhone();
        })
    );

    // Native VS Code Android Java IntelliSense Provider (R.id.*, Toast.*, Log.*, View.*)
    context.subscriptions.push(
        vscode.languages.registerCompletionItemProvider('java', {
            provideCompletionItems(document, position) {
                const lineText = document.lineAt(position).text.slice(0, position.character);
                const items = [];
                if (lineText.endsWith('R.id.')) {
                    for (const w of getCurrentWidgets()) {
                        const ci = new vscode.CompletionItem(w.id, vscode.CompletionItemKind.Field);
                        ci.detail = `Sanal Android ${w.type}`;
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
                }
                return items;
            }
        }, '.')
    );

    // Sync active Java editor changes & optional run-on-save
    context.subscriptions.push(
        vscode.window.onDidChangeActiveTextEditor((editor) => {
            if (editor && editor.document.languageId === 'java') {
                activeJavaDoc = editor.document;
                widgetsProvider.refresh();
                pushStateToPhone();
            }
        }),
        vscode.workspace.onDidSaveTextDocument((doc) => {
            if (doc.languageId === 'java' && vscode.workspace.getConfiguration('mobilLab').get('runOnSave', false)) {
                activeJavaDoc = doc;
                runActiveJava('RUN');
            }
        }),
        vscode.workspace.onDidChangeTextDocument((ev) => {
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
