/*
 * Language help for the single Java file of the lesson page. The file is wrapped by the same rules as a real run
 * (generated R class, class body around quick code) and the answers are moved back to the text the user sees.
 */
'use strict';

const MAIN = 'lesson.java'; // the name of the lesson file in requests and answers
const TAIL = '\n    }\n}\n'; // what prepareSources puts after quick code
const OFFSETS = new Set(['start', 'end', 'from', 'to']);

function createLessonLang({ getLang, prepareSources }) {
    function wrap(body) {
        const text = String(body.code || '');
        // The runner drops the package line; blanks of the same length keep every offset valid.
        const code = text.replace(/^([ \t]*)(package\s+[\w.]+\s*;)/m, (_, a, b) => a + ' '.repeat(b.length));
        const prep = prepareSources(code, body.mode === 'snippet' ? 'snippet' : 'activity', Array.isArray(body.widgets) ? body.widgets : []);
        const main = prep.finalJavaSource;
        return {
            text, prep,
            shift: prep.isSnippet ? main.length - TAIL.length - code.length : 0,
            files: [{ path: 'R.java', text: prep.rSource }, { path: prep.mainFileName, text: main }]
        };
    }

    /** Copies an answer with offsets of the user's text; parts that lie in the wrapper code are left out. */
    function unwrap(x, w) {
        if (Array.isArray(x)) return x.map(v => unwrap(v, w)).filter(v => v !== undefined);
        if (!x || typeof x !== 'object') return x;
        if (x.path !== undefined && x.path !== w.prep.mainFileName) return undefined;
        const at = x.start !== undefined ? x.start : x.from;
        if (at !== undefined && x.external !== true && (at < w.shift || at > w.shift + w.text.length)) return undefined;
        const out = {};
        for (const [k, v] of Object.entries(x)) {
            if (OFFSETS.has(k) && typeof v === 'number') out[k] = Math.max(0, Math.min(w.text.length, v - w.shift));
            else if (k === 'path') out[k] = MAIN;
            else out[k] = v && typeof v === 'object' ? unwrap(v, w) : v;
        }
        return out;
    }

    /** Quick code cannot have import lines, so classes from other packages are written with their full name. */
    const qualified = (it) => {
        const { import: fq, imports, ...rest } = it;
        return fq && !imports ? { ...rest, detail: fq.replace(/\.[^.]+$/, ''), insert: fq.replace(/[^.]+$/, '') + it.insert } : rest;
    };

    return async function lessonLang(op, body) {
        const engine = await getLang();
        if (op === 'format') return engine.format({ text: String(body.text || '') });
        const w = wrap(body);
        const offset = Math.max(0, Math.min(w.text.length, Number(body.offset) || 0)) + w.shift;
        const req = { files: w.files, path: w.prep.mainFileName, offset, key: 'lesson:' + String(body.client || '') };
        if (op === 'check') {
            const r = await engine.check(req);
            return { superseded: Boolean(r.superseded), diagnostics: unwrap(r.diagnostics, w).map(d => ({ ...d, line: d.line - w.prep.lineOffset, endLine: d.endLine - w.prep.lineOffset })) };
        }
        if (op === 'imports' && w.prep.isSnippet) return { edits: [], unresolved: [] };
        if (!['complete', 'hover', 'signature', 'definition', 'references', 'outline', 'imports'].includes(op)) throw new Error('unknown-op');
        const raw = await engine[op](req);
        if (op === 'definition' && raw && raw.path === 'R.java') return { resource: { type: /\bR\.(\w+)\.\w*$/.test(w.text.slice(0, offset - w.shift)) ? RegExp.$1 : 'id', name: w.prep.rSource.slice(raw.start, raw.end) } };
        const r = unwrap(raw, w);
        if (op === 'complete' && r && w.prep.isSnippet) r.items = r.items.map(qualified);
        return r === undefined ? null : r;
    };
}

module.exports = { createLessonLang, MAIN };
