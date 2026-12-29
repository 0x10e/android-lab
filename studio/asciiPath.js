'use strict';
/*
 * The Java launcher and aapt2 read their arguments in the ANSI code page of Windows, so a folder
 * called "Öğrenci Işık" breaks them on a PC with another system language. For such folders this
 * returns an ASCII alias: a directory junction, which needs no administrator rights.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const isAscii = (s) => /^[\x20-\x7e]*$/.test(s);
const known = new Map();

function asciiPath(dir) {
    if (process.platform !== 'win32' || isAscii(dir)) return dir;
    const target = path.resolve(dir);
    const base = known.has(target) ? null : [os.tmpdir(), process.env.PUBLIC, process.env.ProgramData].find(d => d && isAscii(d));
    const link = known.get(target) || (base && path.join(base, 'mobil-lab-' + crypto.createHash('sha1').update(target.toLowerCase()).digest('hex').slice(0, 12)));
    if (!link) return dir;
    try {
        const real = fs.realpathSync(target);
        let current = null;
        try { current = fs.realpathSync(link); } catch (_) { /* no alias yet, or it points to a deleted folder */ }
        if (current !== real) {
            // Only ever removes the alias itself; rmdir fails on a real folder that has content.
            try { if (fs.lstatSync(link)) fs.rmdirSync(link); } catch (_) { /* nothing to remove */ }
            fs.symlinkSync(real, link, 'junction');
        }
        known.set(target, link);
        return link;
    } catch (_) {
        return dir;
    }
}

module.exports = { asciiPath };
