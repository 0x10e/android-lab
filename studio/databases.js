'use strict';
/*
 * The Database window: reads and changes the SQLite files that an app on the virtual phone made.
 * Every call opens the file for a moment only, so the running app can use it at the same time.
 * Values are text with their type in front, see vscode-extension/lib/sqlite.js.
 */
const fs = require('fs');
const path = require('path');
const { open, execute, decode } = require(path.join(require('./libDir'), 'sqlite'));

const MAX_ROWS = 500;
const quote = (name) => `"${String(name).replace(/"/g, '""')}"`;
const isDatabase = (file) => {
    let fd;
    try {
        fd = fs.openSync(file, 'r');
        const head = Buffer.alloc(16);
        const n = fs.readSync(fd, head, 0, 16, 0);
        return n === 0 || head.toString('latin1') === 'SQLite format 3\0';
    } catch (_) { return false; } finally { if (fd !== undefined) fs.closeSync(fd); }
};
const names = (dir) => { try { return fs.readdirSync(dir).filter(f => !/-(journal|wal|shm)$/.test(f) && isDatabase(path.join(dir, f))).sort(); } catch (_) { return []; } };

function fileOf(dir, name) {
    if (!names(dir).includes(name)) throw new Error('db-not-found');
    return path.join(dir, name);
}
function using(dir, name, job, options) {
    const db = open(fileOf(dir, name), options);
    try { return job(db); } finally { db.close(); }
}
const objects = (db, sql, ...args) => { const r = execute(db, sql, args); return r.rows.map(row => Object.fromEntries(r.cols.map((c, i) => [c, row[i] == null ? null : row[i][0] === 'i' ? Number(row[i].slice(1)) : row[i].slice(1)]))); };

function columnsOf(db, table) {
    return objects(db, `PRAGMA table_xinfo(${quote(table)})`).filter(c => c.hidden !== 1).map(c => ({ name: c.name, type: c.type, pk: c.pk, notNull: Boolean(c.notnull), initial: c.dflt_value, generated: c.hidden > 1 }));
}
/** The name that reaches the row number of a table, or '' when its rows cannot be told apart. */
function rowIdOf(db, table, columns) {
    const t = objects(db, 'SELECT type, wr FROM pragma_table_list WHERE schema = ? AND name = ?', 'main', table)[0];
    if (!t || t.type !== 'table' || t.wr) return '';
    const used = new Set(columns.map(c => c.name.toLowerCase()));
    return ['rowid', '_rowid_', 'oid'].find(n => !used.has(n)) || '';
}
function tableOf(db, name) {
    if (!objects(db, "SELECT name FROM sqlite_master WHERE type IN ('table', 'view') AND name = ?", name).length) throw new Error('table-not-found');
    const columns = columnsOf(db, name);
    return { columns, rowId: rowIdOf(db, name, columns) };
}

/** All databases with their tables. A damaged file is listed with its error. */
function list(dir) {
    return names(dir).map((name) => {
        const size = fs.statSync(path.join(dir, name)).size;
        try {
            return using(dir, name, (db) => ({
                name, size, version: objects(db, 'PRAGMA user_version')[0].user_version,
                tables: objects(db, "SELECT name, type, sql FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name <> 'android_metadata' ORDER BY type, name")
                    .map((t) => { try { return { ...t, columns: columnsOf(db, t.name), rows: objects(db, `SELECT count(*) AS n FROM ${quote(t.name)}`)[0].n }; } catch (e) { return { ...t, columns: [], rows: 0, error: e.message }; } })
            }));
        } catch (e) { return { name, size, version: 0, tables: [], error: e.message }; }
    });
}

/** One page of a table. search looks in every column; order is a column name. */
function rows(dir, { db: name, table, offset = 0, limit = 100, order = '', desc = false, search = '' }) {
    return using(dir, name, (db) => {
        const { columns, rowId } = tableOf(db, table);
        const where = search ? ' WHERE ' + (columns.map(c => `instr(lower(CAST(${quote(c.name)} AS TEXT)), lower(?1)) > 0`).join(' OR ') || '0') : '';
        const args = search ? [String(search)] : [];
        const sort = columns.some(c => c.name === order) ? ` ORDER BY ${quote(order)}${desc ? ' DESC' : ''}${rowId ? ', ' + rowId : ''}` : rowId ? ' ORDER BY ' + rowId : '';
        const total = Number(execute(db, `SELECT count(*) FROM ${quote(table)}${where}`, args).rows[0][0].slice(1));
        const size = Math.min(MAX_ROWS, Math.max(1, Number(limit) || 100));
        const from = Math.max(0, Math.min(Number(offset) || 0, Math.max(0, Math.ceil(total / size) - 1) * size));
        const r = execute(db, `SELECT ${rowId || 'NULL'}, ${columns.map(c => quote(c.name)).join(', ') || 'NULL'} FROM ${quote(table)}${where}${sort} LIMIT ${size} OFFSET ${from}`, args);
        return { columns, total, offset: from, limit: size, editable: Boolean(rowId), rows: r.rows.map(([id, ...cells]) => ({ id: id && id.slice(1), cells })) };
    });
}

/** value: text as typed (SQLite turns it into the type of the column), or null. */
function update(dir, { db: name, table, row, column, value }) {
    return using(dir, name, (db) => {
        const { columns, rowId } = tableOf(db, table);
        if (!rowId || !columns.some(c => c.name === column)) throw new Error('not-editable');
        const r = execute(db, `UPDATE ${quote(table)} SET ${quote(column)} = ? WHERE ${rowId} = ?`, [value == null ? null : String(value), BigInt(row)]);
        if (!r.changes) throw new Error('row-gone');
        return {};
    });
}
/** values: { column: text or null }. Columns that are left out get their default. */
function insert(dir, { db: name, table, values = {} }) {
    return using(dir, name, (db) => {
        const { columns } = tableOf(db, table);
        const used = columns.filter(c => Object.prototype.hasOwnProperty.call(values, c.name));
        const r = execute(db, used.length ? `INSERT INTO ${quote(table)} (${used.map(c => quote(c.name)).join(', ')}) VALUES (${used.map(() => '?').join(', ')})` : `INSERT INTO ${quote(table)} DEFAULT VALUES`,
            used.map(c => (values[c.name] == null ? null : String(values[c.name]))));
        return { row: r.last };
    });
}
function remove(dir, { db: name, table, ids = [] }) {
    return using(dir, name, (db) => {
        const { rowId } = tableOf(db, table);
        if (!rowId) throw new Error('not-editable');
        execute(db, 'BEGIN IMMEDIATE');
        try {
            let n = 0;
            for (const id of ids) n += execute(db, `DELETE FROM ${quote(table)} WHERE ${rowId} = ?`, [BigInt(id)]).changes;
            execute(db, 'COMMIT');
            return { changes: n };
        } catch (e) { execute(db, 'ROLLBACK'); throw e; }
    });
}
/** Runs everything in the SQL box, one statement after the other, and returns what the last one gave. */
function run(dir, { db: name, sql }) {
    return using(dir, name, (db) => {
        let text = String(sql).trim();
        let changes = 0;
        let count = 0;
        let last = null;
        while (text) {
            const r = execute(db, text, [], { limit: MAX_ROWS });
            count++;
            changes += r.changes;
            last = { columns: r.cols, rows: r.rows, more: Boolean(r.more) };
            text = r.rest;
        }
        if (db.isTransaction) execute(db, 'ROLLBACK');
        return { count, changes, ...(last || { columns: [], rows: [], more: false }) };
    });
}

/** Changes whenever one of the files was written. SQLite counts its writes in the header; file times come too late on Windows. */
function stamp(dir) {
    return names(dir).map((name) => {
        const file = path.join(dir, name);
        try {
            const fd = fs.openSync(file, 'r');
            try { const b = Buffer.alloc(28); fs.readSync(fd, b, 0, 28, 0); return `${name}:${fs.fstatSync(fd).size}:${b.readUInt32BE(24)}`; } finally { fs.closeSync(fd); }
        } catch (_) { return name; }
    }).join('|');
}

module.exports = { list, rows, update, insert, remove, run, stamp, fileOf, decode };
