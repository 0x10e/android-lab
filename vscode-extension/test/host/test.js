/* Runs inside VS Code, started by ../run.js. Every step uses the installed extension like a person would. */
const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const OUT = process.env.LAB_TEST_OUT;
const log = (s) => fs.appendFileSync(path.join(OUT, 'log.txt'), s + '\n');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 30000, what = 'condition') => { const t = Date.now(); while (Date.now() - t < ms) { const v = await fn(); if (v) return v; await sleep(100); } throw new Error('timeout: ' + what); };
const cmd = (...a) => vscode.commands.executeCommand(...a);
const at = (doc, needle, delta = 0) => { const i = doc.getText().indexOf(needle); if (i < 0) throw new Error('no ' + needle); return doc.positionAt(i + delta); };
const labels = (l) => l.items.map(i => (typeof i.label === 'string' ? i.label : i.label.label));
const errs = (uri) => vscode.languages.getDiagnostics(uri).filter(d => d.severity === 0);

exports.run = async () => {
    let bad = 0;
    const step = async (name, fn) => { const t = Date.now(); try { const r = await fn(); log(`ok   ${name} (${Date.now() - t} ms)${r ? ' ' + r : ''}`); } catch (e) { bad++; log(`FAIL ${name}: ${e.stack}`); } };
    const must = (v, m) => { if (!v) throw new Error('expected ' + m); };
    let X; let dir; let java; let xml; let ed;
    const file = (...p) => path.join(dir, ...p);
    const replaceAll = async (doc, text) => { const e = new vscode.WorkspaceEdit(); e.replace(doc.uri, new vscode.Range(0, 0, doc.lineCount, 0), text); await vscode.workspace.applyEdit(e); };
    const type = async (needle, text, delta = needle.length) => { const p = at(ed.document, needle, delta); ed.selection = new vscode.Selection(p, p); await cmd('type', { text }); };

    await step('activate', async () => { X = await vscode.extensions.getExtension('0x10e.mobil-uygulamalar-lab').activate(); must(X.api, 'api'); return vscode.extensions.getExtension('0x10e.mobil-uygulamalar-lab').extensionPath; });
    await step('create project', async () => { ({ dir } = await X.api.actions.create({ appName: 'Öğrenci Giriş', packageName: 'com.ornek.giris', template: 'login', minSdk: 24 })); X.language.forget(); return dir; });
    const javaFile = () => file('src', 'com', 'ornek', 'giris', 'MainActivity.java');
    await step('open java', async () => {
        java = await vscode.workspace.openTextDocument(javaFile());
        ed = await vscode.window.showTextDocument(java, vscode.ViewColumn.One);
        must((await X.language.at(java)).rel, 'link');
        await sleep(3000);
        must(!errs(java.uri).length, 'no errors, got ' + errs(java.uri).map(d => d.message));
    });
    const original = () => fs.readFileSync(javaFile(), 'utf8');
    let text0;
    await step('completion from android.jar', async () => {
        text0 = original();
        const v = /(\w+) = findViewById/.exec(text0)[1];
        await replaceAll(java, text0.replace(/(setContentView\([^;]*;)/, `$1\n        ${v}.setText\n`));
        const l = await cmd('vscode.executeCompletionItemProvider', java.uri, at(java, v + '.setText\n', v.length + 8));
        const a = labels(l).filter(s => s.startsWith('setText'));
        must(a.length > 3, 'setText*: ' + labels(l).slice(0, 10));
        return a.slice(0, 6).join(', ');
    });
    await step('completion with auto import', async () => {
        await replaceAll(java, text0.replace(/(setContentView\([^;]*;)/, '$1\n        BiometricMan\n'));
        const l = await cmd('vscode.executeCompletionItemProvider', java.uri, at(java, 'BiometricMan\n', 12));
        const i = l.items.find(x => (x.label.label || x.label) === 'BiometricManager');
        must(i && i.additionalTextEdits.length, 'import edit; ' + labels(l).slice(0, 5));
        return i.additionalTextEdits[0].newText.trim();
    });
    await step('live diagnostics and quick fix import', async () => {
        await replaceAll(java, text0.replace(/(setContentView\([^;]*;)/, '$1\n        Snake s = null;\n        ArrayList<String> l = new ArrayList<>();\n'));
        const e = await until(() => errs(java.uri).length >= 2 && errs(java.uri), 15000, 'errors');
        const p = at(java, 'ArrayList<String> l', 2);
        const acts = await cmd('vscode.executeCodeActionProvider', java.uri, new vscode.Range(p, p));
        const fix = acts.find(a => /ArrayList. için import/.test(a.title));
        must(fix, 'import fix in ' + acts.map(a => a.title));
        await cmd(fix.command.command, ...fix.command.arguments);
        must(java.getText().includes('import java.util.ArrayList;'), 'import added');
        await until(() => errs(java.uri).every(d => !/ArrayList/.test(d.message)), 15000, 'fixed');
        return e.map(d => d.message.replace(/\n/g, ' / ')).join(' | ');
    });
    await step('typing and accepting a suggestion', async () => {
        await replaceAll(java, text0.replace(/(setContentView\([^;]*;)/, '$1\n        \n'));
        await type(/setContentView\([^;]*;/.exec(text0)[0] + '\n        ', 'Toa');
        await cmd('editor.action.triggerSuggest');
        await sleep(2500);
        await cmd('acceptSelectedSuggestion');
        await sleep(300);
        const got = java.lineAt(ed.selection.active.line).text.trim(); must(/^Toast/.test(got), 'Toast, got ' + got); return got;
    });
    await step('hover, signature, definition, symbols', async () => {
        await replaceAll(java, text0);
        const h = await cmd('vscode.executeHoverProvider', java.uri, at(java, 'setContentView', 3));
        must(h.length, 'hover');
        const s = await cmd('vscode.executeSignatureHelpProvider', java.uri, at(java, 'setContentView(', 15), '(');
        must(s && s.signatures.length === 3, 'three overloads');
        const d = await cmd('vscode.executeDefinitionProvider', java.uri, at(java, 'R.layout.', 10));
        must(d.length && /layout/.test(d[0].uri.fsPath), 'layout definition');
        const y = await cmd('vscode.executeDocumentSymbolProvider', java.uri);
        must(y[0].children.length > 2, 'members');
        return h[0].contents.map(c => c.value).join(' ').replace(/\n/g, ' ').slice(0, 160);
    });
    await step('CRLF document', async () => {
        await ed.edit(b => b.setEndOfLine(vscode.EndOfLine.CRLF));
        await replaceAll(java, text0.replace(/(setContentView\([^;]*;)/, '$1\n        int sayi = "x";\n        getPack\n').replace(/\n/g, '\r\n'));
        const e = await until(() => errs(java.uri).find(d => /String/.test(d.message)), 15000, 'error');
        must(java.getText(e.range) === '"x"', 'range on the text, got ' + java.getText(e.range));
        const l = await cmd('vscode.executeCompletionItemProvider', java.uri, at(java, 'getPack', 7));
        must(labels(l)[0].startsWith('getPackage'), 'getPackage*, got ' + labels(l).slice(0, 3));
        const loc = await cmd('vscode.executeDefinitionProvider', java.uri, at(java, 'R.layout.', 10));
        must(loc.length, 'definition');
        await ed.edit(b => b.setEndOfLine(vscode.EndOfLine.LF));
        await replaceAll(java, text0);
        await until(() => !errs(java.uri).length, 15000, 'clean again');
    });
    await step('rename id in Java changes the layout', async () => {
        const m = /R\.id\.(\w+)/.exec(java.getText());
        const e = await cmd('vscode.executeDocumentRenameProvider', java.uri, at(java, m[0], 6), 'yeniAd');
        const files = e.entries().map(([u]) => path.basename(u.fsPath));
        must(files.some(f => f.endsWith('.xml')) && files.some(f => f.endsWith('.java')), 'both files: ' + files);
        await vscode.workspace.applyEdit(e);
        await sleep(1500);
        const l = path.basename(e.entries().find(([u]) => u.fsPath.endsWith('.xml'))[0].fsPath);
        must((await vscode.workspace.openTextDocument(file('res', 'layout', l))).getText().includes('@+id/yeniAd'), 'xml id');
        must(!errs(java.uri).length, 'no errors ' + errs(java.uri).map(x => x.message));
        await vscode.workspace.saveAll(false);
        return files.join(', ');
    });
    await step('format', async () => {
        const good = java.getText();
        await replaceAll(java, good.replace(/\n {4,}/g, '\n '));
        const e = await cmd('vscode.executeFormatDocumentProvider', java.uri, { tabSize: 4, insertSpaces: true });
        const w = new vscode.WorkspaceEdit(); w.set(java.uri, e); await vscode.workspace.applyEdit(w);
        must(java.getText() === good, 'the original layout');
    });
    await step('xml: completion, closing tag, colours', async () => {
        xml = await vscode.workspace.openTextDocument(fs.readdirSync(file('res', 'layout')).map(f => file('res', 'layout', f)).find(f => /activity_main/.test(f)) || file('res', 'layout', fs.readdirSync(file('res', 'layout'))[0]));
        ed = await vscode.window.showTextDocument(xml, vscode.ViewColumn.One);
        const i = xml.getText().lastIndexOf('</');
        ed.selection = new vscode.Selection(xml.positionAt(i), xml.positionAt(i));
        await cmd('type', { text: '<' });
        const l = await cmd('vscode.executeCompletionItemProvider', xml.uri, ed.selection.active, '<');
        must(labels(l).includes('Button') || labels(l).includes('<Button'), 'Button in ' + labels(l).slice(0, 8));
        await cmd('type', { text: 'FrameLayout>' });
        await sleep(300);
        const line = xml.lineAt(ed.selection.active.line).text;
        must(/<FrameLayout><\/FrameLayout>/.test(line), 'closing tag: ' + line);
        await cmd('undo'); await cmd('undo'); await cmd('undo');
        const a = await cmd('vscode.executeCompletionItemProvider', xml.uri, at(xml, 'android:layout_width="', 22), '"');
        must(labels(a).includes('match_parent'), 'match_parent in ' + labels(a).slice(0, 6));
        return labels(l).slice(0, 6).join(', ');
    });
    await step('settle', async () => { await cmd('workbench.action.files.revert'); await sleep(1500); const e = [...vscode.languages.getDiagnostics()].filter(([u]) => u.fsPath.startsWith(dir)).flatMap(([u, l]) => l.filter(d => !d.severity).map(d => path.basename(u.fsPath) + ': ' + d.message)); must(!e.length, 'clean project, got ' + e); });
    await step('new activity', async () => {
        const l = await X.language.link(dir);
        const files = await l.create('activity', 'IkinciActivity');
        must(files.length >= 2, 'files ' + files);
        const w = await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(files.find(f => f.endsWith('.xml')) ? path.join(dir, ...files.find(f => /layout/.test(f)).split('/')) : javaFile()), vscode.ViewColumn.One);
        ed = w;
        return files.join(', ');
    });
    await step('designer panel', async () => {
        await cmd('mobilLab.openDesign');
        const p = await until(() => [...X.panels.panels.values()].find(q => q.mode === 'design' && q.ready), 20000, 'ready');
        return p.rel;
    });
    await step('phone panel runs the app', async () => {
        await cmd('mobilLab.runActiveFile');
        const p = await until(() => [...X.panels.panels.values()].find(q => q.mode === 'phone' && q.ready), 20000, 'ready');
        const { id } = await X.api.actions.open({ dir });
        const s = await until(async () => (await X.api.actions.load({ id })).running, 30000, 'running');
        return p.id + ' ' + JSON.stringify(s).slice(0, 120);
    });
    await step('full studio', async () => {
        await cmd('mobilLab.openStudio');
        const p = await until(() => [...X.panels.panels.values()].find(q => q.mode === 'full'), 20000, 'panel');
        return p.id;
    });
    await step('generate getters and setters, wrap in try/catch', async () => {
        const f = file('src', 'com', 'ornek', 'giris', 'Ogrenci.java');
        fs.writeFileSync(f, 'package com.ornek.giris;\n\npublic class Ogrenci {\n    private String ad;\n    private int not;\n\n    void yaz() {\n        System.out.println(ad);\n    }\n}\n');
        const d = await vscode.workspace.openTextDocument(f);
        ed = await vscode.window.showTextDocument(d, vscode.ViewColumn.One);
        must((await X.language.at(d)).rel, 'link');
        // Two lists, what and which fields, with the usual answers already ticked. Enter on a list that is still loading picks nothing.
        const done = cmd('mobilLab.generateCode');
        for (let i = 0; i < 2; i++) { await sleep(2000); await cmd('workbench.action.acceptSelectedQuickOpenItem'); }
        await done;
        for (const s of ['public String getAd()', 'public void setAd(String ad)', 'public int getNot()', 'public void setNot(int not)']) must(d.getText().includes(s), s + ' in ' + d.getText());
        const p = at(d, 'System.out', 2); ed.selection = new vscode.Selection(p, p);
        await cmd('mobilLab.surroundWithTry');
        must(/        try \{\n            System\.out\.println\(ad\);\n        \} catch \(Exception e\) \{/.test(d.getText()), 'try block in ' + d.getText());
        await sleep(1500);
        must(!errs(d.uri).length, 'no errors, got ' + errs(d.uri).map(x => x.message));
        await d.save();
    });
    await step('build APK', async () => { const { id } = await X.api.actions.open({ dir }); const r = await X.api.actions.build({ id }); must(r.ok, 'ok: ' + r.error); return r.size + ' bytes ' + r.ms + ' ms'; });
    await step('save APK, ZIP and picture to a folder', async () => {
        const p = [...X.panels.panels.values()].find(q => q.mode === 'full');
        const { id } = await X.api.actions.open({ dir });
        await X.api.actions.zip({ id });
        const downloads = path.join(process.env.USERPROFILE, 'Downloads');
        const sizes = [];
        for (const m of [{ type: 'download', kind: 'apk', project: id }, { type: 'download', kind: 'zip', project: id }, { type: 'saveAs', name: 'ekran.png', content: 'data:image/png;base64,iVBORw0KGgo=' }, { type: 'saveAs', name: 'ayar.json', content: '{"ş":1}' }]) {
            const before = fs.readdirSync(downloads).length;
            const done = X.panels.receive(p, m);
            await until(async () => { await cmd('workbench.action.acceptSelectedQuickOpenItem'); await sleep(200); return fs.readdirSync(downloads).length > before; }, 15000, 'file of ' + (m.kind || m.name));
            await done;
        }
        for (const f of fs.readdirSync(downloads)) { const b = fs.readFileSync(path.join(downloads, f)); sizes.push(f + ' ' + b.length); if (/apk|zip/.test(f)) must(b.slice(0, 2).toString() === 'PK', 'zip data in ' + f); if (/png/.test(f)) must(b[0] === 0x89 && b.length === 8, 'png bytes'); if (/json/.test(f)) must(b.toString() === '{"ş":1}', 'text'); }
        return sizes.join(', ');
    });
    await step('lessons: no false errors', async () => {
        const list = await X.api.actions.examples();
        const ex = path.join(process.env.LAB_REPO, 'ornekler');
        const wrong = [];
        for (const it of JSON.parse(fs.readFileSync(path.join(ex, 'index.json'), 'utf8'))) {
            const d = await vscode.workspace.openTextDocument(path.join(ex, it.file));
            const r = await X.language.javaOp('check', d);
            if (!r) { wrong.push(it.file + ': not checked'); continue; }
            const e = r.r.diagnostics.filter(q => q.severity === 'error');
            if (e.length) wrong.push(it.file + ': ' + e[0].message.split('\n')[0]);
        }
        must(!wrong.length, wrong.join('\n'));
        return list.examples.length + ' lessons';
    });
    await step('lesson snippet completion', async () => {
        const d = await vscode.workspace.openTextDocument({ language: 'java', content: 'int s1 = 5;\nString ad = "x";\nad.sub\n' });
        const l = await cmd('vscode.executeCompletionItemProvider', d.uri, new vscode.Position(2, 6));
        must(labels(l).some(s => s.startsWith('substring')), 'substring in ' + labels(l).slice(0, 5));
        await until(() => errs(d.uri).length, 10000, 'error in snippet');
        return errs(d.uri).map(e => e.range.start.line + ' ' + e.message).join(' | ');
    });
    log(bad ? `DONE ${bad} failed` : 'DONE all ok');
    if (process.env.LAB_KEEP) await until(() => fs.existsSync(path.join(OUT, 'stop')), 600000, 'stop');
    if (bad) throw new Error(bad + ' steps failed');
};
