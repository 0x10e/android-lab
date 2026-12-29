/* Started by ../run.js in a normal window: LAB_RESTORE=open opens the studio tabs and closes the window, "back" checks that they return. */
const vscode = require('vscode');
const fs = require('fs');
const path = require('path');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

exports.activate = async () => {
    const part = process.env.LAB_RESTORE;
    if (!part) return;
    const log = (s) => fs.appendFileSync(path.join(process.env.LAB_TEST_OUT, 'log.txt'), s + '\n');
    const t = Date.now();
    try {
        const X = await vscode.extensions.getExtension('0x10e.mobil-uygulamalar-lab').activate();
        const root = vscode.workspace.workspaceFolders[0].uri.fsPath;
        const wanted = ['design', 'phone'];
        const ready = async () => {
            for (let i = 0; i < 300; i++) {
                const have = [...X.panels.panels.values()].filter(p => p.ready).map(p => p.mode);
                if (wanted.every(m => have.includes(m))) return true;
                await sleep(100);
            }
            return false;
        };
        if (part === 'open') {
            await vscode.window.showTextDocument(vscode.Uri.file(path.join(root, 'res', 'layout', 'activity_main.xml')), { viewColumn: 1, preview: false });
            await vscode.commands.executeCommand('mobilLab.openDesign');
            await X.panels.show('phone', X.panels.rootOf(path.join(root, 'AndroidManifest.xml')), '', { column: 3 });
        }
        const ok = await ready();
        const tabs = vscode.window.tabGroups.all.flatMap(g => g.tabs.map(x => x.label)).join(', ');
        if (!ok) log(`FAIL tabs after a restart (${part}): ready ${[...X.panels.panels.values()].map(p => p.mode + ':' + p.ready)}; tabs ${tabs}`);
        else if (part === 'back') log(`ok   tabs after a restart (${Date.now() - t} ms) ${tabs}`);
        await sleep(1500); // VS Code writes its state now and then
    } catch (e) { log(`FAIL tabs after a restart (${part}): ${e.stack}`); }
    await vscode.commands.executeCommand('workbench.action.quit');
};
