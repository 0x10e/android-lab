'use strict';
// SQLite and private files on the virtual phone, and the Database window's side of the API. Real JVMs, real SQLite.
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { createStudioApi } = require('../api');
const { asciiPath } = require('../asciiPath');
const { findJdk } = require('../../vscode-extension/lib/sdkLocator');
const { compileSdkSync } = require('../../vscode-extension/lib/sdkCompiler');
const { AndroidRunner } = require('../../vscode-extension/lib/androidRunner');

const REPO = path.join(__dirname, '..', '..');
const jdk = findJdk();
const skip = jdk.found ? false : 'no JDK installed';
let root;
let studio;
let call;

const APP = (body, members = '') => `package com.ornek.vt;

import android.app.Activity;
import android.content.*;
import android.database.*;
import android.database.sqlite.*;
import android.os.Bundle;
import android.util.Log;
import android.widget.*;
import java.io.*;
import java.util.*;

public class MainActivity extends Activity {
${members}
    static void log(Object o) { Log.d("T", String.valueOf(o)); }
    static void fails(Runnable r) { try { r.run(); log("no error"); } catch (RuntimeException e) { log(e.getClass().getSimpleName() + ": " + e.getMessage()); } }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        SQLiteDatabase db = openOrCreateDatabase("deneme.db", MODE_PRIVATE, null);
        try {
${body}
        } catch (IOException e) { throw new RuntimeException(e); }
    }
    static void io() throws IOException { }
}
`;
let made = 0;
async function project(code) {
    const { id } = await call('create', { template: 'empty', appName: 'Vt ğüş ' + ++made, packageName: 'com.ornek.vt', minSdk: 24 });
    const { files } = await call('load', { id });
    const main = files.find(f => f.path.endsWith('MainActivity.java'));
    await call('write', { id, path: main.path, text: code, base: main.hash });
    return { id, main: main.path };
}
/** Runs code in onCreate and returns the lines it logged. The same code must be correct for the real android.jar. */
async function logs(body, members) {
    const p = await project(APP(body + '\n            io();', members));
    const { result } = await call('lang', { id: p.id, op: 'check', path: p.main });
    assert.deepEqual(result.diagnostics.filter(d => d.severity === 'error'), []);
    const r = await call('run', { id: p.id });
    assert.equal(r.ok, true, JSON.stringify(r.diagnostics));
    assert.equal(r.screen.crashed, null, r.screen.crashed && r.screen.crashed.stack);
    return { ...p, lines: r.screen.logs.filter(l => l.tag === 'T').map(l => l.message), screen: r.screen };
}
const find = (n, id) => (!n ? null : n.idName === id ? n : [...n.children, ...(n.itemViews || [])].reduce((hit, c) => hit || find(c, id), null));

describe('SQLite', { skip, concurrency: false }, () => {
    before(() => {
        root = fs.mkdtempSync(path.join(os.tmpdir(), 'lab vt ığş '));
        const sdkBuildDir = path.join(asciiPath(root), 'sdk');
        compileSdkSync(jdk.javac, path.join(REPO, 'android-sdk', 'src'), sdkBuildDir);
        studio = createStudioApi({ root, sdkBuildDir, loadExamples: () => [] });
        call = (name, body = {}) => studio.actions[name](body);
    });
    after(async () => {
        studio.dispose();
        if (asciiPath(root) !== root) fs.rmdirSync(asciiPath(root));
        await fs.promises.rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    });

    test('values, cursors and queries behave like on Android', async () => {
        const { lines, screen } = await logs(`
            db.execSQL("CREATE TABLE t (_id INTEGER PRIMARY KEY, ad TEXT UNIQUE, puan REAL, sayi INTEGER, veri BLOB)");
            ContentValues v = new ContentValues();
            v.put("ad", "Çağrı \\"Işık\\" 😀\\nikinci"); v.put("puan", 5.0); v.put("sayi", 9007199254740993L); v.put("veri", new byte[]{0, 1, -1});
            log(db.insert("t", null, v));
            db.execSQL("INSERT INTO t (ad, puan, sayi) VALUES (?, ?, ?)", new Object[]{"Ali", 1234567.5, true});
            db.execSQL("INSERT INTO t (ad) VALUES (\\"Veli\\")");
            Cursor c = db.query("t", null, null, null, null, null, "_id");
            log(c.getCount() + " " + Arrays.toString(c.getColumnNames()) + " " + c.getPosition() + c.isBeforeFirst());
            c.moveToFirst();
            log(c.getString(1) + "|" + c.getString(2) + "|" + c.getLong(3) + "|" + Arrays.toString(c.getBlob(4)) + "|" + c.getType(2) + c.getType(4));
            c.moveToNext();
            log(c.getString(2) + "|" + c.getDouble(2) + "|" + c.getInt(3) + "|" + c.isNull(4) + "|" + c.getInt(c.getColumnIndex("AD")));
            c.moveToNext();
            log(c.isLast() + " " + c.getString(2) + " " + c.getInt(2) + " " + c.moveToNext() + c.isAfterLast());
            fails(() -> c.getString(0));
            c.moveToFirst();
            fails(() -> c.getString(c.getColumnIndex("yok")));
            fails(() -> c.getColumnIndexOrThrow("yok"));
            c.close();
            fails(() -> c.getInt(0));
            log(DatabaseUtils.queryNumEntries(db, "t") + " " + DatabaseUtils.stringForQuery(db, "SELECT ad FROM t WHERE _id = ?", new String[]{"2"}));
            Cursor k = db.query(true, "t", new String[]{"length(ad) AS uzun"}, "_id > ?", new String[]{"1"}, "uzun", "uzun > 1", "uzun DESC", "1");
            while (k.moveToNext()) log(k.getColumnName(0) + "=" + k.getInt(0));
            ContentValues u = new ContentValues(); u.put("puan", "85"); u.putNull("sayi");
            log(db.update("t", u, "ad = ?", new String[]{"Ali"}) + " " + db.delete("t", "_id = 3", null) + " " + db.delete("t", null, null));
            Cursor m = db.rawQuery("SELECT 1 WHERE 0", null); log(m.moveToFirst() + " " + m.getColumnCount());
            MatrixCursor x = new MatrixCursor(new String[]{"_id", "ad"}); x.addRow(new Object[]{1, "bir"}); x.newRow().add(2).add("iki"); x.moveToLast(); log(x.getInt(0) + x.getString(1));
            db.rawQuery("SELECT 'COLLATE LOCALIZED' ORDER BY 1 COLLATE LOCALIZED", null);`);
        assert.deepEqual(lines, [
            '1', '3 [_id, ad, puan, sayi, veri] -1true',
            'Çağrı "Işık" 😀\nikinci|5|9007199254740993|[0, 1, -1]|24',
            '1.23457e+06|1234567.5|1|true|0', 'true null 0 falsetrue',
            'CursorIndexOutOfBoundsException: Index 3 requested, with a size of 3',
            "IllegalStateException: Couldn't read row 0, col -1 from CursorWindow.  Make sure the Cursor is initialized correctly before accessing data from it. (getColumnIndex -1 verdi: sütun adı yanlış veya sorguda yok)",
            "IllegalArgumentException: column 'yok' does not exist. Available columns: [_id, ad, puan, sayi, veri]",
            "IllegalStateException: attempt to re-open an already-closed object: SQLiteCursor (close() çağrıldıktan sonra kullanılamaz)",
            '3 Ali', 'uzun=4', '1 1 2', 'false 1', '2iki'
        ]);
        assert.ok(screen.warnings.some(w => w.includes('COLLATE LOCALIZED')));
    });

    test('mistakes give the messages of Android', async () => {
        const { lines, screen } = await logs(`
            db.execSQL("CREATE TABLE t (_id INTEGER PRIMARY KEY, ad TEXT NOT NULL UNIQUE)");
            fails(() -> db.execSQL("CREATE TABEL x (a)"));
            fails(() -> db.rawQuery("SELECT * FROM yok", null));
            fails(() -> db.execSQL("INSERT INTO t (ad) VALUES (NULL)"));
            db.execSQL("INSERT INTO t (ad) VALUES ('a')");
            ContentValues v = new ContentValues(); v.put("ad", "a");
            log(db.insert("t", null, v) + " " + db.insertWithOnConflict("t", null, v, SQLiteDatabase.CONFLICT_IGNORE) + " " + db.replace("t", null, v));
            fails(() -> db.insertOrThrow("t", null, v));
            fails(() -> db.execSQL("SELECT * FROM t"));
            fails(() -> db.rawQuery("SELECT ?", new String[]{null}));
            fails(() -> db.rawQuery("SELECT ?", new String[]{"a", "b"}));
            db.execSQL("DELETE FROM t; DELETE FROM sqlite_master;");
            db.close();
            fails(() -> db.getVersion());`);
        assert.deepEqual(lines, [
            'SQLiteException: near "TABEL": syntax error (code 1 SQLITE_ERROR): , while compiling: CREATE TABEL x (a)',
            'SQLiteException: no such table: yok (code 1 SQLITE_ERROR): , while compiling: SELECT * FROM yok',
            'SQLiteConstraintException: NOT NULL constraint failed: t.ad (code 1299 SQLITE_CONSTRAINT_NOTNULL)',
            '-1 -1 2',
            'SQLiteConstraintException: UNIQUE constraint failed: t.ad (code 2067 SQLITE_CONSTRAINT_UNIQUE)',
            'SQLiteException: unknown error (code 0 SQLITE_OK): Queries can be performed using SQLiteDatabase query or rawQuery methods only.',
            'IllegalArgumentException: the bind value at index 1 is null',
            'IllegalArgumentException: Too many bind arguments. SQL içindeki ? sayısından fazla değer verildi.',
            lines[8]
        ]);
        assert.match(lines[8], /^IllegalStateException: attempt to re-open an already-closed object: SQLiteDatabase: .*deneme\.db/);
        assert.ok(screen.warnings.some(w => w.includes('DELETE FROM sqlite_master')));
        assert.ok(screen.logs.some(l => l.tag === 'SQLiteDatabase' && l.message.startsWith('Error inserting ad=a')));
    });

    test('transactions, statements and SQLiteOpenHelper versions', async () => {
        const members = `
    static class H extends SQLiteOpenHelper {
        H(Context c, int surum) { super(c, "h.db", null, surum); }
        @Override public void onConfigure(SQLiteDatabase db) { db.setForeignKeyConstraintsEnabled(true); }
        @Override public void onCreate(SQLiteDatabase db) { log("create"); db.execSQL("CREATE TABLE a (_id INTEGER PRIMARY KEY)"); db.execSQL("CREATE TABLE b (a_id INTEGER REFERENCES a(_id))"); }
        @Override public void onUpgrade(SQLiteDatabase db, int o, int n) { log("upgrade " + o + " " + n); db.execSQL("ALTER TABLE a ADD COLUMN x TEXT"); }
        @Override public void onOpen(SQLiteDatabase db) { log("open " + db.getVersion()); }
    }
    static int count(SQLiteDatabase db) { return (int) DatabaseUtils.queryNumEntries(db, "t"); }`;
        const { lines } = await logs(`
            db.execSQL("CREATE TABLE t (a)");
            db.beginTransaction();
            try { db.execSQL("INSERT INTO t VALUES (1)"); } finally { db.endTransaction(); }
            log(count(db));
            db.beginTransaction();
            SQLiteStatement s = db.compileStatement("INSERT INTO t VALUES (?)");
            for (int i = 0; i < 100; i++) { s.bindLong(1, i); s.executeInsert(); }
            db.setTransactionSuccessful(); db.endTransaction();
            log(count(db) + " " + db.inTransaction());
            db.beginTransaction(); db.beginTransaction(); db.delete("t", null, null); db.endTransaction(); db.setTransactionSuccessful(); db.endTransaction();
            log(count(db));
            fails(db::endTransaction);
            log(db.compileStatement("SELECT max(a) FROM t").simpleQueryForLong());
            H h1 = new H(this, 1); h1.getWritableDatabase(); h1.getReadableDatabase(); h1.close();
            H h3 = new H(this, 3); SQLiteDatabase d = h3.getWritableDatabase(); log(d.rawQuery("SELECT * FROM a", null).getColumnCount());
            fails(() -> d.execSQL("INSERT INTO b VALUES (7)"));
            h3.close();
            fails(() -> new H(this, 2).getWritableDatabase());
            log(Arrays.toString(databaseList()) + deleteDatabase("h.db") + databaseList().length);
            log(getDatabasePath("deneme.db").exists());`, members);
        assert.deepEqual(lines, ['0', '100 false', '100', 'IllegalStateException: Cannot perform this operation because there is no current transaction.', '99', 'create', 'open 1', 'upgrade 1 3', 'open 3', '2',
            'SQLiteConstraintException: FOREIGN KEY constraint failed (code 787 SQLITE_CONSTRAINT_FOREIGNKEY)', "SQLiteException: Can't downgrade database from version 3 to 2", '[deneme.db, h.db]true1', 'true']);
    });

    test('private files, and data that stays until it is cleared', async () => {
        const { id, lines } = await logs(`
            FileOutputStream o = openFileOutput("notlar.txt", MODE_APPEND); o.write("ğüş\\n".getBytes("UTF-8")); o.close();
            BufferedReader r = new BufferedReader(new InputStreamReader(openFileInput("notlar.txt"), "UTF-8")); int n = 0; String last = ""; for (String s; (s = r.readLine()) != null; n++) last = s; r.close();
            log(n + last + Arrays.toString(fileList()) + getCacheDir().isDirectory() + getFilesDir().getName());
            fails(() -> { try { openFileInput("../x"); } catch (FileNotFoundException e) { log(e); } });
            db.execSQL("CREATE TABLE IF NOT EXISTS t (a)"); db.execSQL("INSERT INTO t VALUES (1)"); log(DatabaseUtils.queryNumEntries(db, "t"));`);
        assert.deepEqual(lines, ['1ğüş[notlar.txt]truefiles', 'IllegalArgumentException: File ../x contains a path separator', '1']);
        const again = async () => (await call('run', { id })).screen.logs.filter(l => l.tag === 'T').map(l => l.message);
        assert.equal((await again())[2], '2');
        await call('clearData', { id });
        assert.deepEqual((await call('db', { id, op: 'list' })).databases, []);
        assert.equal((await again())[2], '1');
    });

    test('SimpleCursorAdapter fills a list', async () => {
        const { screen } = await logs(`
            db.execSQL("CREATE TABLE t (_id INTEGER PRIMARY KEY, ad TEXT)"); db.execSQL("INSERT INTO t (ad) VALUES ('Ayşe'), ('Can')");
            ListView l = new ListView(this); setContentView(l);
            SimpleCursorAdapter a = new SimpleCursorAdapter(this, android.R.layout.simple_list_item_1, db.rawQuery("SELECT * FROM t", null), new String[]{"ad"}, new int[]{android.R.id.text1}, 0);
            l.setAdapter(a);
            log(a.getItemId(1) + ((Cursor) l.getItemAtPosition(1)).getString(1));
            db.execSQL("INSERT INTO t (ad) VALUES ('Ece')"); a.changeCursor(db.rawQuery("SELECT * FROM t", null));
            fails(() -> new SimpleCursorAdapter(this, android.R.layout.simple_list_item_1, db.rawQuery("SELECT ad FROM t", null), new String[]{"ad"}, new int[]{android.R.id.text1}, 0));`);
        const text = JSON.stringify(screen.tree);
        for (const n of ['Ayşe', 'Can', 'Ece']) assert.ok(text.includes(n), n);
        assert.deepEqual(screen.logs.filter(l => l.tag === 'T').map(l => l.message), ['2Can', "IllegalArgumentException: column '_id' does not exist. Available columns: [ad]"]);
    });

    test('the student records template and the Database window', async () => {
        const { id } = await call('create', { template: 'database', appName: 'Okul', packageName: 'com.ornek.okul', minSdk: 24 });
        const { files } = await call('load', { id });
        assert.deepEqual((await call('lang', { id, op: 'check', path: files.find(f => f.path.endsWith('Veritabani.java')).path })).result.diagnostics, []);
        const seen = [];
        const leave = studio.subscribe(id, m => seen.push(m.type));
        const db = (op, more = {}) => call('db', { id, op, db: 'okul.db', table: 'ogrenciler', ...more });
        assert.deepEqual((await call('db', { id, op: 'list' })).databases, []);
        let { screen } = await call('run', { id });
        const send = async (type, idName, more = {}) => { ({ screen } = await call('dispatch', { id, event: { type, key: find(screen.tree, idName).key, ...more } })); assert.equal(screen.crashed, null, screen.crashed && screen.crashed.stack); };
        for (const [ad, puan] of [['Ayşe', '90'], ['Çınar', '70']]) { await send('text', 'editText_Ad', { value: ad }); await send('text', 'editText_Puan', { value: puan }); await send('click', 'button_Kaydet'); }
        assert.match(find(screen.tree, 'textView_Durum').attrs['android:text'], /^2 öğrenci, ortalama 80[.,]0/);
        assert.ok(seen.includes('data'));

        const [d] = (await call('db', { id, op: 'list' })).databases;
        assert.deepEqual([d.name, d.version, d.tables.map(t => [t.name, t.type, t.rows, t.columns.map(c => c.name + ' ' + c.type)])], ['okul.db', 1, [['ogrenciler', 'table', 2, ['_id INTEGER', 'ad TEXT', 'puan INTEGER']]]]);
        let r = await db('rows', { order: 'ad', desc: true });
        assert.deepEqual([r.total, r.editable, r.rows], [2, true, [{ id: '2', cells: ['i2', 'sÇınar', 'i70'] }, { id: '1', cells: ['i1', 'sAyşe', 'i90'] }]]);
        assert.deepEqual((await db('rows', { search: '70' })).rows.map(x => x.id), ['2']);

        // Changes made in the window while the app runs are there at its next query.
        await db('update', { row: '2', column: 'puan', value: '100' });
        assert.equal((await db('insert', { values: { ad: 'Zeki', puan: '10' } })).row, '3');
        await send('click', 'button_Kaydet'); // empty fields: only a message
        assert.deepEqual(screen.toasts.map(t => t.text), ['Ad ve not boş bırakılamaz']);
        await send('text', 'editText_Ad', { value: 'Ela' }); await send('text', 'editText_Puan', { value: '40' }); await send('click', 'button_Kaydet');
        assert.match(find(screen.tree, 'textView_Durum').attrs['android:text'], /^4 öğrenci, ortalama 60[.,]0/);
        assert.equal((await db('remove', { ids: ['3', '4'] })).changes, 2);
        r = await db('run', { sql: "UPDATE ogrenciler SET puan = puan - 1; -- not\nSELECT ad, puan FROM ogrenciler ORDER BY puan" });
        assert.deepEqual(r, { count: 2, changes: 2, columns: ['ad', 'puan'], rows: [['sAyşe', 'i89'], ['sÇınar', 'i99']], more: false });

        const refused = (promise, code, detail) => assert.rejects(promise, (e) => { assert.equal(e.message, code); if (detail) assert.match(e.extra.detail, detail); return true; });
        await refused(db('update', { row: '1', column: 'ad', value: null }), 'sql', /NOT NULL constraint failed/);
        await refused(db('update', { row: '9', column: 'ad', value: 'x' }), 'row-gone');
        await refused(db('update', { row: '1', column: 'ad" = 1 --', value: 'x' }), 'not-editable');
        await refused(db('rows', { table: 'yok' }), 'table-not-found');
        await refused(db('rows', { db: '../okul.db' }), 'db-not-found');
        await refused(db('run', { sql: 'SELEC 1' }), 'sql', /syntax error/);
        await refused(db('fileOf'), 'bad-op');
        assert.equal(fs.readFileSync(studio.artifact('db', id, 'okul.db').file).toString('latin1', 0, 15), 'SQLite format 3');

        // Tables whose rows have no number, names with quotes, views and a file that is no database.
        await db('run', { sql: 'CREATE TABLE "a ""b" (k TEXT PRIMARY KEY, "x y" INT DEFAULT 4) WITHOUT ROWID; INSERT INTO "a ""b" (k) VALUES (1); CREATE VIEW v AS SELECT ad FROM ogrenciler' });
        r = await db('rows', { table: 'a "b', order: 'x y' });
        assert.deepEqual([r.editable, r.rows], [false, [{ id: null, cells: ['s1', 'i4'] }]]);
        assert.equal((await db('rows', { table: 'v' })).editable, false);
        fs.writeFileSync(path.join(path.dirname(studio.artifact('db', id, 'okul.db').file), 'resim.png'), 'not a database at all');
        assert.deepEqual((await call('db', { id, op: 'list' })).databases.map(x => x.name), ['okul.db']);
        await db('run', { sql: "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 1200) INSERT INTO ogrenciler (ad, puan) SELECT 'Öğrenci ' || i, i % 100 FROM n" });
        r = await db('rows', { offset: 5000, limit: 100 });
        assert.deepEqual([r.total, r.offset, r.rows.length], [1202, 1200, 2]);
        assert.equal((await db('run', { sql: 'SELECT * FROM ogrenciler' })).more, true);
        leave();
    });

    test('a new SQLite helper class, and a lesson file with a database', async () => {
        const { id, main } = await project(APP(''));
        const { files: [file] } = await call('newItem', { id, kind: 'sqlite', name: 'Kayitlar' });
        assert.deepEqual((await call('lang', { id, op: 'check', path: file })).result.diagnostics.filter(d => d.path !== main), []);

        const runner = new AndroidRunner(path.join(REPO, 'android-sdk', 'src'));
        const code = `import android.app.Activity; import android.database.*; import android.database.sqlite.*; import android.os.Bundle; import android.view.View; import android.widget.*;
public class MainActivity extends Activity {
    SQLiteDatabase db;
    protected void onCreate(Bundle b) { super.onCreate(b); setContentView(R.layout.activity_main); db = openOrCreateDatabase("a.db", MODE_PRIVATE, null); db.execSQL("CREATE TABLE IF NOT EXISTS t (a)"); }
    public void ekle(View v) { db.execSQL("INSERT INTO t VALUES (1)"); Toast.makeText(this, "" + DatabaseUtils.queryNumEntries(db, "t"), Toast.LENGTH_SHORT).show(); }
}`;
        const widgets = [{ type: 'Button', id: 'b', text: 'x', onClick: 'ekle' }];
        const count = async (action) => { const r = await runner.run(code, widgets, action); assert.equal(r.ok, true, JSON.stringify(r)); return r.toasts.map(t => t.text || t).join(); };
        assert.deepEqual([await count('RUN'), await count('CLICK:b'), await count('CLICK:b'), await count('RUN')], ['1', '2', '3', '1']);
    });
});
