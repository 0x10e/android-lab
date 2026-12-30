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

/** The app that the debugger steps work on. */
const DEBUG_APP = `package com.ornek.zaman;

import android.app.Activity;
import android.os.Bundle;
import android.widget.Button;
import android.widget.TextView;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {
    private int toplam = 10;
    private final List<String> adlar = new ArrayList<>();
    private TextView yazi;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Button b = new Button(this);
        yazi = b;
        b.setText("bas");
        b.setOnClickListener(v -> {
            int sayi = 5;
            toplam = topla(toplam, sayi); // DUR
            adlar.add("Ali " + toplam);
            yazi.setText("toplam " + toplam);
        });
        b.setOnLongClickListener(v -> {
            String bos = toplam > 0 ? null : "";
            yazi.setText("" + bos.length()); // COKER
            return true;
        });
        setContentView(b);
    }

    private int topla(int a, int b) {
        int sonuc = a + b; // TOPLA
        return sonuc;
    }
}
`;

exports.run = async () => {
    let bad = 0;
    const step = async (name, fn) => { const t = Date.now(); try { const r = await fn(); log(`ok   ${name} (${Date.now() - t} ms)${r ? ' ' + r : ''}`); } catch (e) { bad++; log(`FAIL ${name}: ${e.stack}`); } };
    const must = (v, m) => { if (!v) throw new Error('expected ' + m); };
    let X; let dir; let java; let xml; let ed;
    const file = (...p) => path.join(dir, ...p);
    const replaceAll = async (doc, text) => { const e = new vscode.WorkspaceEdit(); e.replace(doc.uri, new vscode.Range(0, 0, doc.lineCount, 0), text); await vscode.workspace.applyEdit(e); };
    const type = async (needle, text, delta = needle.length) => { const p = at(ed.document, needle, delta); ed.selection = new vscode.Selection(p, p); await cmd('type', { text }); };

    await step('activate', async () => { X = await vscode.extensions.getExtension('0x10e.android-lab').activate(); must(X.api, 'api'); return vscode.extensions.getExtension('0x10e.android-lab').extensionPath; });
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
        const fix = acts.find(a => /ArrayList/.test(a.title) && /import/i.test(a.title));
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
        await cmd('androidLab.openDesign');
        const p = await until(() => [...X.panels.panels.values()].find(q => q.mode === 'design' && q.ready), 20000, 'ready');
        return p.rel;
    });
    await step('phone panel runs the app', async () => {
        await cmd('androidLab.runActiveFile');
        const p = await until(() => [...X.panels.panels.values()].find(q => q.mode === 'phone' && q.ready), 20000, 'ready');
        const { id } = await X.api.actions.open({ dir });
        const s = await until(async () => (await X.api.actions.load({ id })).running, 30000, 'running');
        return p.id + ' ' + JSON.stringify(s).slice(0, 120);
    });
    await step('database panel', async () => {
        const db = await X.api.actions.create({ appName: 'Okul', packageName: 'com.ornek.okul', template: 'database', minSdk: 24 });
        X.language.forget();
        const p = await X.panels.show('data', db.dir);
        await until(() => p.ready, 20000, 'ready');
        const { id } = await X.api.actions.open({ dir: db.dir });
        const run = await X.api.actions.run({ id });
        must(run.ok && run.screen.alive, 'app started: ' + JSON.stringify(run.diagnostics || run.screen).slice(0, 300));
        const call = (op, data) => X.api.actions.db({ id, op, db: 'okul.db', table: 'ogrenciler', ...data });
        const { databases } = await until(async () => { const r = await call('list'); return r.databases.length && r; }, 10000, 'database');
        await call('insert', { values: { ad: 'Çağrı', puan: '90' } });
        const { rows } = await call('rows');
        must(rows.length === 1 && rows[0].cells[1] === 'sÇağrı' && rows[0].cells[2] === 'i90', 'row, got ' + JSON.stringify(rows));
        await X.api.actions.stop({ id });
        p.panel.dispose();
        const made = X.panels.create(dir, 'sqlite'); // asks for a name
        await sleep(1500);
        await cmd('workbench.action.acceptSelectedQuickOpenItem');
        const file = await made;
        must(file.length === 1 && /SQLiteOpenHelper/.test(fs.readFileSync(path.join(dir, file[0]), 'utf8')), 'class, got ' + file);
        return databases[0].name + ' v' + databases[0].version + ', ' + file[0];
    });
    await step('libraries panel', async () => {
        const { dir: home, id } = await X.api.actions.create({ appName: 'Kitap', packageName: 'com.ornek.kitap', template: 'empty', minSdk: 24 });
        X.language.forget();
        const p = await X.panels.show('libs', home);
        await until(() => p.ready, 20000, 'ready');
        must(p.panel.title === 'Libraries' || p.panel.title === 'Kütüphaneler', 'title ' + p.panel.title);
        const r = await X.api.actions.libraryChange({ id, add: ['com.google.code.gson:gson'] });
        await X.panels.receive(p, { type: 'libraries' });
        must(/"com\.google\.code\.gson:gson:/.test(fs.readFileSync(path.join(home, 'android-project.json'), 'utf8')), 'written');
        p.panel.dispose();
        return r.own.map(o => o.coord).join();
    });
    await step('full studio', async () => {
        await cmd('androidLab.openStudio');
        const p = await until(() => [...X.panels.panels.values()].find(q => q.mode === 'full'), 20000, 'panel');
        return p.id;
    });
    /* ---------- debugger ---------- */
    const seen = []; // messages from the debugger to VS Code
    vscode.debug.registerDebugAdapterTrackerFactory('androidLab', { createDebugAdapterTracker: () => ({ onDidSendMessage: (m) => seen.push(m) }) });
    const event = async (name, what = () => true) => {
        const m = await until(() => { const i = seen.findIndex(x => x.type === 'event' && x.event === name && what(x.body || {})); return i < 0 ? null : seen.splice(0, i + 1).pop(); }, 30000, name + ', got ' + JSON.stringify(seen.slice(-4)).slice(0, 600));
        return m.body;
    };
    const ask = (c, a) => vscode.debug.activeDebugSession.customRequest(c, a);
    const top = async () => (await ask('stackTrace', { threadId: 1 })).stackFrames[0];
    const where = async () => { const f = await top(); return `${f.name}:${f.line}`; };
    const rows = async (n) => { const { scopes } = await ask('scopes', { frameId: (await top()).id }); return (await ask('variables', { variablesReference: scopes[n].variablesReference })).variables; };
    let dbg; let app; let dbgDir; let dbgId;
    const line = (mark) => app.getText().split('\n').findIndex(l => l.includes('// ' + mark)) + 1;
    /** Touches the button like a finger on the phone would; the answer comes when the app goes on. */
    const press = async (type = 'click') => {
        const find = (n) => (n.tag && /Button$/.test(n.tag) ? n : (n.children || []).map(find).find(Boolean));
        const s = await until(async () => { const { running } = await X.api.actions.load({ id: dbgId }); return running && running.tree && find(running.tree); }, 20000, 'button');
        return X.api.actions.dispatch({ id: dbgId, event: { type, key: s.key } });
    };
    await step('debugger: start, breakpoint, stack, variables', async () => {
        ({ dir: dbgDir, id: dbgId } = await X.api.actions.create({ appName: 'Zaman', packageName: 'com.ornek.zaman', template: 'empty', minSdk: 24 }));
        X.language.forget();
        const f = path.join(dbgDir, 'src', 'com', 'ornek', 'zaman', 'MainActivity.java');
        fs.writeFileSync(f, DEBUG_APP);
        app = await vscode.workspace.openTextDocument(f);
        dbg = await vscode.window.showTextDocument(app, vscode.ViewColumn.One);
        vscode.debug.addBreakpoints([new vscode.SourceBreakpoint(new vscode.Location(app.uri, new vscode.Position(line('DUR') - 1, 0)))]);
        must(await X.debug.start(dbgDir), 'debugging started');
        await event('breakpoint', b => b.breakpoint.verified && b.breakpoint.line === line('DUR'));
        await press();
        must((await event('stopped')).reason === 'breakpoint', 'a stop at the breakpoint');
        must(await where() === 'MainActivity.onCreate (lambda):' + line('DUR'), 'the line, got ' + await where());
        const locals = await rows(0);
        must(locals.find(v => v.name === 'sayi').value === '5', 'sayi in ' + JSON.stringify(locals));
        const fields = await rows(1);
        must(fields.find(v => v.name === 'toplam').value === '10', 'toplam in ' + JSON.stringify(fields).slice(0, 400));
        await until(() => vscode.window.activeTextEditor && vscode.window.activeTextEditor.document === app && vscode.window.activeTextEditor.selection.active.line === line('DUR') - 1, 5000, 'the editor on the line');
        return locals.map(v => v.name + '=' + v.value).join(', ');
    });
    await step('debugger: step into, out, over, continue', async () => {
        await cmd('workbench.action.debug.stepInto');
        await event('stopped');
        must(await where() === 'MainActivity.topla:' + line('TOPLA'), 'inside topla, got ' + await where());
        await cmd('workbench.action.debug.stepOver');
        await event('stopped');
        must((await rows(0)).find(v => v.name === 'sonuc').value === '15', 'sonuc 15');
        await cmd('workbench.action.debug.stepOut');
        await event('stopped');
        await cmd('workbench.action.debug.stepOver');
        await event('stopped');
        must(await where() === 'MainActivity.onCreate (lambda):' + (line('DUR') + 1), 'the next line, got ' + await where());
        await cmd('workbench.action.debug.stepOver');
        await event('stopped');
        const list = (await rows(1)).find(v => v.name === 'adlar');
        const items = (await ask('variables', { variablesReference: list.variablesReference })).variables;
        must(items.length === 1 && items[0].value === '"Ali 15"', 'list ' + JSON.stringify(items));
    });
    await step('debugger: watch, hover, set value, errors, inline values', async () => {
        const frameId = (await top()).id;
        const value = async (expression, context = 'watch') => (await ask('evaluate', { expression, frameId, context })).result;
        must(await value('toplam * 2 + sayi') === '35', 'an expression');
        must(await value('adlar.get(0).length()') === '6', 'a call');
        must(await value('sayi', 'hover') === '5', 'a hover value');
        const wrong = await value('yokBoyleBirSey').then(() => '', e => e.message);
        must(/yokBoyleBirSey/.test(wrong), 'an error for an unknown name, got ' + wrong);
        const { scopes } = await ask('scopes', { frameId });
        await ask('setVariable', { variablesReference: scopes[0].variablesReference, name: 'sayi', value: '7' });
        await ask('setVariable', { variablesReference: scopes[1].variablesReference, name: 'toplam', value: '100' });
        await ask('setExpression', { expression: 'this.toplam', value: 'toplam + 1', frameId });
        must(await value('sayi + toplam') === '108', 'the changed values');
        const bad = await ask('setVariable', { variablesReference: scopes[0].variablesReference, name: 'sayi', value: '"x"' }).then(() => '', e => e.message);
        must(bad, 'an error for a wrong type');
        const pos = new vscode.Position((await top()).line - 1, 0);
        const inline = await cmd('vscode.executeInlineValueProvider', app.uri, new vscode.Range(0, 0, app.lineCount, 0), { frameId, stoppedLocation: new vscode.Range(pos, pos) });
        const texts = inline.map(i => (i.range.start.line + 1) + ' ' + i.text);
        must(texts.some(t => t.startsWith(line('DUR') - 1 + ' ') && t.includes('sayi: 7')), 'inline values, got ' + texts);
        return wrong + ' | ' + bad + ' | ' + texts.join(' | ');
    });
    await step('debugger: conditional breakpoint, lines after an edit', async () => {
        // The phone page continues the app without asking VS Code.
        await X.api.actions.debug({ id: dbgId, op: 'resume' });
        await event('continued');
        const points = async (condition) => {
            vscode.debug.removeBreakpoints(vscode.debug.breakpoints);
            vscode.debug.addBreakpoints([new vscode.SourceBreakpoint(new vscode.Location(app.uri, new vscode.Position(line('DUR') - 1, 0)), true, condition)]);
            await sleep(700);
        };
        await points('toplam > 5000');
        must(!(await press()).paused, 'no stop while the condition is false');
        await points('toplam > 50 && sayi == 5');
        await dbg.edit(b => b.insert(new vscode.Position(10, 0), '    // yeni\n    // satirlar\n'));
        must((await press()).paused, 'a stop when the condition is true');
        must((await event('stopped')).reason === 'breakpoint', 'the breakpoint');
        must((await top()).line === line('DUR'), 'the line in the changed text, got ' + await where());
        await cmd('undo');
        must((await top()).line === line('DUR'), 'the line after undo, got ' + await where());
        await points('sayi +');
        await cmd('workbench.action.debug.continue');
        await sleep(500);
        must((await press()).paused, 'a stop at a broken condition');
        await event('stopped');
        vscode.debug.removeBreakpoints(vscode.debug.breakpoints);
        await cmd('workbench.action.debug.continue');
        await sleep(500);
        await cmd('workbench.action.debug.pause');
        must((await event('stopped')).reason === 'pause', 'a pause');
        await cmd('workbench.action.debug.continue');
    });
    await step('debugger: pause on the line that crashes, then the crash', async () => {
        await press('longClick');
        const s = await event('stopped');
        must(s.reason === 'exception' && /NullPointerException/.test(s.text), 'an exception, got ' + JSON.stringify(s));
        must((await top()).line === line('COKER'), 'the line, got ' + await where());
        const info = await ask('exceptionInfo', { threadId: 1 });
        must(/NullPointer/.test(info.exceptionId) && /MainActivity/.test(info.details.stackTrace), 'info ' + JSON.stringify(info));
        await cmd('workbench.action.debug.continue');
        const o = await event('output', b => /FATAL EXCEPTION/.test(b.output));
        must(o.category === 'stderr' && o.line === line('COKER'), 'the crash in the console, got ' + JSON.stringify({ ...o, output: '' }));
        await event('terminated');
        await until(() => !vscode.debug.activeDebugSession, 10000, 'the end of the session');
        return s.text;
    });
    await step('debugger: F5, stop, restart, normal run, compile error', async () => {
        const running = async () => (await X.api.actions.load({ id: dbgId })).running;
        const gone = () => until(() => !vscode.debug.activeDebugSession, 10000, 'the end of the session');
        const pause = async () => { await event('breakpoint', b => b.breakpoint.verified); await press(); await event('stopped'); };
        vscode.debug.addBreakpoints([new vscode.SourceBreakpoint(new vscode.Location(app.uri, new vscode.Position(line('DUR') - 1, 0)))]);
        await vscode.window.showTextDocument(app, vscode.ViewColumn.One);
        const lang = X.debug.lang;
        X.debug.lang = () => 'en';
        await cmd('workbench.action.debug.start'); // F5 without a launch.json
        await pause();
        must((await ask('scopes', { frameId: (await top()).id })).scopes[0].name === 'Local variables', 'English texts');
        X.debug.lang = lang;
        await cmd('workbench.action.debug.restart');
        await pause();
        await cmd('workbench.action.debug.stop');
        await gone();
        must(!(await running()), 'the app has stopped too');

        // The button on the phone, then a normal run: it ends debugging and does not stop at breakpoints.
        const phone = X.panels.get('phone', X.language.rootOf(app.uri.fsPath));
        await X.panels.receive(phone, { type: 'debug' });
        await pause();
        await vscode.window.showTextDocument(app, vscode.ViewColumn.One);
        await cmd('androidLab.runActiveFile');
        await gone();
        must(!(await press()).paused, 'no stop in a normal run');
        must(await running(), 'the normal run goes on');

        const good = app.getText();
        await replaceAll(app, good.replace('int sayi = 5;', 'int sayi = "x";'));
        await cmd('androidLab.debugApp');
        const o = await event('output', b => b.category === 'stderr');
        await gone();
        await replaceAll(app, good);
        await app.save();
        vscode.debug.removeBreakpoints(vscode.debug.breakpoints);
        return o.output.trim();
    });
    await step('generate getters and setters, wrap in try/catch', async () => {
        const f = file('src', 'com', 'ornek', 'giris', 'Ogrenci.java');
        fs.writeFileSync(f, 'package com.ornek.giris;\n\npublic class Ogrenci {\n    private String ad;\n    private int not;\n\n    void yaz() {\n        System.out.println(ad);\n    }\n}\n');
        const d = await vscode.workspace.openTextDocument(f);
        ed = await vscode.window.showTextDocument(d, vscode.ViewColumn.One);
        must((await X.language.at(d)).rel, 'link');
        // Two lists, what and which fields, with the usual answers already ticked. Enter on a list that is still loading picks nothing.
        const done = cmd('androidLab.generateCode');
        for (let i = 0; i < 2; i++) { await sleep(2000); await cmd('workbench.action.acceptSelectedQuickOpenItem'); }
        await done;
        for (const s of ['public String getAd()', 'public void setAd(String ad)', 'public int getNot()', 'public void setNot(int not)']) must(d.getText().includes(s), s + ' in ' + d.getText());
        const p = at(d, 'System.out', 2); ed.selection = new vscode.Selection(p, p);
        await cmd('androidLab.surroundWithTry');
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
        const ex = path.join(process.env.LAB_REPO, 'dersler', 'ornekler');
        if (!fs.existsSync(ex)) return 'no lesson pack';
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
    if (process.env.LAB_KEEP) { // something to look at: an app that is paused
        vscode.debug.addBreakpoints([new vscode.SourceBreakpoint(new vscode.Location(app.uri, new vscode.Position(line('DUR') - 1, 0)))]);
        await X.debug.start(dbgDir);
        await event('breakpoint', b => b.breakpoint.verified);
        await press();
        log('PAUSED');
    }
    if (process.env.LAB_KEEP) await until(() => fs.existsSync(path.join(OUT, 'stop')), 600000, 'stop');
    if (bad) throw new Error(bad + ' steps failed');
};
