'use strict';
/*
 * SQLite for the virtual phone, with the copy that is built into Node.js (22.16 or newer).
 *
 * The app runs in a Java process without SQLite, so android.database.sqlite (com/lab/LabSql.java) starts
 * this file as a helper process and sends it one JSON request per line. The Database window of the studio
 * uses the same functions directly.
 *
 * Values travel as text with their type in front: "i42", "d1.5", "sAli", "b<base64>", or null.
 */
const fs = require('fs');
const path = require('path');

const NEEDS = 'SQLite needs Node.js 22.16 or newer (this is ' + process.versions.node + ') / SQLite için Node.js 22.16 veya üstü gerekli';
let sqlite = null;
function engine() {
    if (!sqlite) {
        try { sqlite = require('node:sqlite'); } catch (_) { throw new Error(NEEDS); }
        if (!sqlite.StatementSync.prototype.setReturnArrays || !sqlite.StatementSync.prototype.columns) { sqlite = null; throw new Error(NEEDS); }
    }
    return sqlite;
}

/** Android accepts "text" in double quotes and does not check foreign keys unless the app asks for it. */
const open = (file, { readOnly = false } = {}) => new (engine().DatabaseSync)(file, { readOnly, enableForeignKeyConstraints: false, enableDoubleQuotedStringLiterals: true, timeout: 2500 });

const encode = (v) => (v == null ? null : typeof v === 'bigint' ? 'i' + v : typeof v === 'number' ? 'd' + v : typeof v === 'string' ? 's' + v : 'b' + Buffer.from(v).toString('base64'));
function decode(s) {
    if (s == null) return null;
    const v = s.slice(1);
    return s[0] === 'i' ? BigInt(v) : s[0] === 'd' ? Number(v) : s[0] === 'b' ? Buffer.from(v, 'base64') : v;
}

const NAMES = {
    1: 'SQLITE_ERROR', 5: 'SQLITE_BUSY', 6: 'SQLITE_LOCKED', 8: 'SQLITE_READONLY', 11: 'SQLITE_CORRUPT', 13: 'SQLITE_FULL', 14: 'SQLITE_CANTOPEN', 19: 'SQLITE_CONSTRAINT', 20: 'SQLITE_MISMATCH', 21: 'SQLITE_MISUSE', 25: 'SQLITE_RANGE', 26: 'SQLITE_NOTADB',
    275: 'SQLITE_CONSTRAINT_CHECK', 787: 'SQLITE_CONSTRAINT_FOREIGNKEY', 1299: 'SQLITE_CONSTRAINT_NOTNULL', 1555: 'SQLITE_CONSTRAINT_PRIMARYKEY', 1811: 'SQLITE_CONSTRAINT_TRIGGER', 2067: 'SQLITE_CONSTRAINT_UNIQUE'
};
/** The error text of Android: "no such table: x (code 1 SQLITE_ERROR): , while compiling: SELECT ..." */
function describe(e, compiling) {
    if (e.errcode == null) return e.message;
    return `${e.message} (code ${e.errcode} ${NAMES[e.errcode] || NAMES[e.errcode & 255] || 'SQLITE_ERROR'})${compiling ? `: , while compiling: ${compiling}` : ''}`;
}

function prepare(db, sql) {
    let s;
    try { s = db.prepare(sql); } catch (e) { throw Object.assign(new Error(describe(e, sql)), { errcode: e.errcode }); }
    s.setReadBigInts(true);
    s.setReturnArrays(true);
    return s;
}
/** What follows the first statement of a text. SQLite compiles one statement at a time. */
const rest = (sql, statement) => sql.slice(statement.sourceSQL.length).replace(/^(\s|;|--.*(\n|$)|\/\*[\s\S]*?\*\/)+/, '');

/** Runs one statement: { cols, rows, changes, last, rest }. limit: most rows to read; more is true when there were others. */
function execute(db, sql, args = [], { limit = Infinity } = {}) {
    const s = prepare(db, sql);
    const cols = s.columns().map(c => c.name);
    try {
        if (!cols.length) {
            const r = s.run(...args);
            return { cols, rows: [], changes: Number(r.changes), last: String(r.lastInsertRowid), rest: rest(sql, s) };
        }
        const rows = [];
        let more = false;
        for (const row of s.iterate(...args)) {
            if (rows.length >= limit) { more = true; break; }
            rows.push(row.map(encode));
        }
        return { cols, rows, changes: 0, last: '0', more, rest: rest(sql, s) };
    } catch (e) { throw Object.assign(new Error(describe(e)), { errcode: e.errcode }); }
}

/** Environment of a Java process that runs an app. dataDir: private storage of the app. */
const appEnv = (dataDir) => ({ ...process.env, LAB_DATA: dataDir, LAB_NODE: process.execPath, LAB_SQLITE: __filename });
/** The same for a lesson file. Its clicks are separate processes that share the storage; a new run starts empty. */
function lessonEnv(buildDir, action) {
    const dir = path.join(buildDir, 'data');
    if (action === 'RUN') try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 15, retryDelay: 20 }); } catch (_) { /* another run still uses it */ }
    return appEnv(dir);
}

function serve() {
    const dbs = new Map();
    let next = 1;
    const actions = {
        open: ({ file, readOnly }) => {
            if (!readOnly) fs.mkdirSync(path.dirname(file), { recursive: true });
            const db = open(file, { readOnly });
            // Opening alone does not read the file; a damaged one must fail here like on Android.
            try { execute(db, 'PRAGMA user_version'); } catch (e) { db.close(); throw e; }
            dbs.set(next, db);
            return { db: next++ };
        },
        run: ({ db, sql, args }) => execute(dbs.get(db), sql, (args || []).map(decode)),
        check: ({ db, sql }) => ({ cols: prepare(dbs.get(db), sql).columns().map(c => c.name) }),
        close: ({ db }) => { if (dbs.has(db)) dbs.get(db).close(); dbs.delete(db); return {}; }
    };
    const send = (o) => process.stdout.write(JSON.stringify(o) + '\n');
    try { engine(); send({}); } catch (e) { send({ error: e.message }); return; }
    require('readline').createInterface({ input: process.stdin, crlfDelay: Infinity })
        .on('line', (line) => {
            try { const m = JSON.parse(line); send(actions[m.op](m)); } catch (e) { send({ error: e.errcode == null || / \(code \d/.test(e.message) ? e.message : describe(e), code: e.errcode || 0 }); }
        })
        .on('close', () => process.exit(0));
}

if (require.main === module) serve();

module.exports = { open, execute, decode, appEnv, lessonEnv };
