/* Which JDK is used. */
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { findJdk } = require('../../vscode-extension/lib/sdkLocator');

test('a JDK older than 17 is passed over', (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-jdk-'));
    const saved = process.env.JAVA_HOME;
    t.after(() => { if (saved === undefined) delete process.env.JAVA_HOME; else process.env.JAVA_HOME = saved; fs.rmSync(root, { recursive: true, force: true }); });
    const fake = (name, version) => {
        const home = path.join(root, name);
        fs.mkdirSync(path.join(home, 'bin'), { recursive: true });
        const end = process.platform === 'win32' ? '.exe' : '';
        for (const f of ['java', 'javac']) fs.writeFileSync(path.join(home, 'bin', f + end), '');
        if (version) fs.writeFileSync(path.join(home, 'release'), `IMPLEMENTOR="x"\nJAVA_VERSION="${version}"\n`);
        return home;
    };
    for (const [version, used] of [['1.8.0_202', false], ['11.0.2', false], ['17', true], ['21.0.4', true], ['', true]]) {
        const home = fake('jdk ' + (version || 'unknown'), version);
        assert.equal(findJdk(home).binDir === path.join(home, 'bin'), used, 'setting: ' + version);
        process.env.JAVA_HOME = home;
        assert.equal(findJdk().binDir === path.join(home, 'bin'), used, 'JAVA_HOME: ' + version);
    }
});
