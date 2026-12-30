package android.database.sqlite;

import android.content.ContentValues;
import android.database.Cursor;
import android.database.DatabaseUtils;
import android.database.SQLException;
import android.util.Log;
import com.lab.LabSql;

import java.io.File;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Locale;
import java.util.Map;

public final class SQLiteDatabase extends SQLiteClosable {
    public static final int CONFLICT_NONE = 0;
    public static final int CONFLICT_ROLLBACK = 1;
    public static final int CONFLICT_ABORT = 2;
    public static final int CONFLICT_FAIL = 3;
    public static final int CONFLICT_IGNORE = 4;
    public static final int CONFLICT_REPLACE = 5;
    public static final int OPEN_READWRITE = 0;
    public static final int OPEN_READONLY = 1;
    public static final int NO_LOCALIZED_COLLATORS = 16;
    public static final int CREATE_IF_NECESSARY = 0x10000000;
    public static final int ENABLE_WRITE_AHEAD_LOGGING = 0x20000000;

    private static final String TAG = "SQLiteDatabase";
    private static final String[] CONFLICT = {"", " OR ROLLBACK ", " OR ABORT ", " OR FAIL ", " OR IGNORE ", " OR REPLACE "};

    /** Android has its own cursor class here; apps nearly always pass null. */
    public interface CursorFactory {
        Cursor newCursor(SQLiteDatabase db, Object driver, String editTable, Object query);
    }

    private final File file;
    private final boolean readOnly;
    private int handle;
    /** One entry per beginTransaction(): { marked successful, a nested one failed }. */
    private final Deque<boolean[]> transactions = new ArrayDeque<>();
    private Thread owner;

    private SQLiteDatabase(File file, boolean readOnly) {
        this.file = file;
        this.readOnly = readOnly;
        this.handle = LabSql.open(file, readOnly);
    }

    /* ---------- opening ---------- */

    public static SQLiteDatabase openDatabase(String path, CursorFactory factory, int flags) {
        File f = new File(path);
        if ((flags & CREATE_IF_NECESSARY) == 0 && !f.isFile())
            throw new SQLiteCantOpenDatabaseException("Cannot open database '" + path + "': File " + path + " doesn't exist (code 14 SQLITE_CANTOPEN): Could not open database");
        return new SQLiteDatabase(f, (flags & OPEN_READONLY) != 0);
    }

    public static SQLiteDatabase openOrCreateDatabase(String path, CursorFactory factory) { return openDatabase(path, factory, CREATE_IF_NECESSARY); }
    public static SQLiteDatabase openOrCreateDatabase(File file, CursorFactory factory) { return openOrCreateDatabase(file.getPath(), factory); }
    public static SQLiteDatabase create(CursorFactory factory) { return new SQLiteDatabase(new File(":memory:") { @Override public String getAbsolutePath() { return ":memory:"; } }, false); }

    public static boolean deleteDatabase(File file) {
        for (String end : new String[]{"-journal", "-wal", "-shm"}) new File(file.getPath() + end).delete();
        return file.delete();
    }

    @Override
    public synchronized void close() {
        if (handle == 0) return;
        LabSql.close(handle);
        handle = 0;
    }

    public synchronized boolean isOpen() { return handle != 0; }
    public boolean isReadOnly() { return readOnly; }
    public String getPath() { return file.getPath(); }
    @Override public String toString() { return "SQLiteDatabase: " + getPath(); }

    private int handle() {
        if (handle == 0) throw new IllegalStateException("attempt to re-open an already-closed object: " + this + " (close() çağrıldıktan sonra kullanılamaz)");
        return handle;
    }

    LabSql.Result labRun(String sql, Object... args) { return LabSql.run(handle(), sql, args); }
    void labCheck(String sql) { LabSql.check(handle(), sql); }

    /** Runs something that must not return rows. */
    LabSql.Result labChange(String sql, Object... args) {
        LabSql.Result r = labRun(sql, args);
        if (!r.rows.isEmpty()) throw new SQLiteException("unknown error (code 0 SQLITE_OK): Queries can be performed using SQLiteDatabase query or rawQuery methods only.");
        return r;
    }

    /* ---------- version and settings ---------- */

    private long number(String sql) { return (Long) labRun(sql).rows.get(0)[0]; }
    public int getVersion() { return (int) number("PRAGMA user_version"); }
    public void setVersion(int version) { labRun("PRAGMA user_version = " + version); }
    public long getPageSize() { return number("PRAGMA page_size"); }
    public long getMaximumSize() { return number("PRAGMA max_page_count") * getPageSize(); }
    public boolean needUpgrade(int newVersion) { return newVersion > getVersion(); }
    public void setLocale(Locale locale) { }
    public boolean enableWriteAheadLogging() { return false; }
    public void disableWriteAheadLogging() { }
    public boolean isWriteAheadLoggingEnabled() { return false; }

    public void setForeignKeyConstraintsEnabled(boolean enable) {
        if (inTransaction()) throw new IllegalStateException("Foreign Key Constraints cannot be enabled or disabled while there are transactions in progress.  Finish all transactions and release all active database connections first.");
        labRun("PRAGMA foreign_keys = " + (enable ? "ON" : "OFF"));
    }

    public boolean isDatabaseIntegrityOk() { return "ok".equals(labRun("PRAGMA integrity_check").rows.get(0)[0]); }

    /* ---------- transactions ---------- */

    public void beginTransaction() { begin("EXCLUSIVE"); }
    public void beginTransactionNonExclusive() { begin("IMMEDIATE"); }

    private void begin(String mode) {
        if (!transactions.isEmpty() && transactions.peek()[0]) throw new IllegalStateException("Cannot perform this operation because the transaction has already been marked successful.  The only thing you can do now is call endTransaction().");
        if (transactions.isEmpty()) {
            labRun("BEGIN " + mode);
            owner = Thread.currentThread();
        }
        transactions.push(new boolean[2]);
    }

    private boolean[] current() {
        if (transactions.isEmpty()) throw new IllegalStateException("Cannot perform this operation because there is no current transaction.");
        return transactions.peek();
    }

    public void setTransactionSuccessful() {
        if (current()[0]) throw new IllegalStateException("Cannot perform this operation because the transaction has already been marked successful.  The only thing you can do now is call endTransaction().");
        current()[0] = true;
    }

    public void endTransaction() {
        boolean[] t = current();
        transactions.pop();
        boolean good = t[0] && !t[1];
        if (!transactions.isEmpty()) {
            if (!good) transactions.peek()[1] = true;
            return;
        }
        owner = null;
        labRun(good ? "COMMIT" : "ROLLBACK");
    }

    public boolean inTransaction() { return !transactions.isEmpty(); }
    public boolean isDbLockedByCurrentThread() { return owner == Thread.currentThread(); }
    public boolean yieldIfContendedSafely() { return false; }

    /* ---------- SQL ---------- */

    public void execSQL(String sql) throws SQLException { labChange(sql); }

    public void execSQL(String sql, Object[] bindArgs) throws SQLException {
        if (bindArgs == null) throw new IllegalArgumentException("Empty bindArgs");
        labChange(sql, bindArgs);
    }

    public SQLiteStatement compileStatement(String sql) throws SQLException { return new SQLiteStatement(this, sql); }

    public Cursor rawQuery(String sql, String[] selectionArgs) {
        Object[] args = selectionArgs == null ? new Object[0] : selectionArgs;
        for (int i = 0; i < args.length; i++) if (args[i] == null) throw new IllegalArgumentException("the bind value at index " + (i + 1) + " is null");
        return new SQLiteCursor(this, sql, args);
    }

    public Cursor query(String table, String[] columns, String selection, String[] selectionArgs, String groupBy, String having, String orderBy) {
        return query(table, columns, selection, selectionArgs, groupBy, having, orderBy, null);
    }

    public Cursor query(String table, String[] columns, String selection, String[] selectionArgs, String groupBy, String having, String orderBy, String limit) {
        return query(false, table, columns, selection, selectionArgs, groupBy, having, orderBy, limit);
    }

    public Cursor query(boolean distinct, String table, String[] columns, String selection, String[] selectionArgs, String groupBy, String having, String orderBy, String limit) {
        return rawQuery(SQLiteQueryBuilder.buildQueryString(distinct, table, columns, selection, groupBy, having, orderBy, limit), selectionArgs);
    }

    /* ---------- rows ---------- */

    public long insert(String table, String nullColumnHack, ContentValues values) {
        try {
            return insertWithOnConflict(table, nullColumnHack, values, CONFLICT_NONE);
        } catch (SQLException e) {
            Log.e(TAG, "Error inserting " + values, e);
            return -1;
        }
    }

    public long insertOrThrow(String table, String nullColumnHack, ContentValues values) throws SQLException {
        return insertWithOnConflict(table, nullColumnHack, values, CONFLICT_NONE);
    }

    public long replace(String table, String nullColumnHack, ContentValues initialValues) {
        try {
            return insertWithOnConflict(table, nullColumnHack, initialValues, CONFLICT_REPLACE);
        } catch (SQLException e) {
            Log.e(TAG, "Error inserting " + initialValues, e);
            return -1;
        }
    }

    public long replaceOrThrow(String table, String nullColumnHack, ContentValues initialValues) throws SQLException {
        return insertWithOnConflict(table, nullColumnHack, initialValues, CONFLICT_REPLACE);
    }

    public long insertWithOnConflict(String table, String nullColumnHack, ContentValues initialValues, int conflictAlgorithm) {
        StringBuilder sql = new StringBuilder("INSERT").append(CONFLICT[conflictAlgorithm]).append(" INTO ").append(table).append('(');
        List<Object> args = new ArrayList<>();
        if (initialValues == null || initialValues.isEmpty()) {
            sql.append(nullColumnHack).append(") VALUES (NULL");
        } else {
            StringBuilder marks = new StringBuilder();
            for (Map.Entry<String, Object> e : initialValues.valueSet()) {
                sql.append(args.isEmpty() ? "" : ",").append(e.getKey());
                marks.append(args.isEmpty() ? "?" : ",?");
                args.add(e.getValue());
            }
            sql.append(") VALUES (").append(marks);
        }
        LabSql.Result r = labRun(sql.append(')').toString(), args.toArray());
        return r.changes > 0 ? r.lastId : -1;
    }

    public int update(String table, ContentValues values, String whereClause, String[] whereArgs) {
        return updateWithOnConflict(table, values, whereClause, whereArgs, CONFLICT_NONE);
    }

    public int updateWithOnConflict(String table, ContentValues values, String whereClause, String[] whereArgs, int conflictAlgorithm) {
        if (values == null || values.isEmpty()) throw new IllegalArgumentException("Empty values");
        StringBuilder sql = new StringBuilder("UPDATE ").append(CONFLICT[conflictAlgorithm]).append(table).append(" SET ");
        List<Object> args = new ArrayList<>();
        for (Map.Entry<String, Object> e : values.valueSet()) {
            sql.append(args.isEmpty() ? "" : ",").append(e.getKey()).append("=?");
            args.add(e.getValue());
        }
        return change(sql, whereClause, whereArgs, args);
    }

    public int delete(String table, String whereClause, String[] whereArgs) {
        return change(new StringBuilder("DELETE FROM ").append(table), whereClause, whereArgs, new ArrayList<>());
    }

    private int change(StringBuilder sql, String where, String[] whereArgs, List<Object> args) {
        if (where != null && !where.isEmpty()) sql.append(" WHERE ").append(where);
        if (whereArgs != null) {
            for (String a : whereArgs) {
                if (a == null) throw new IllegalArgumentException("the bind value at index " + (args.size() + 1) + " is null");
                args.add(a);
            }
        }
        return labRun(sql.toString(), args.toArray()).changes;
    }

    public static String findEditTable(String tables) {
        if (tables == null || tables.isEmpty()) throw new IllegalStateException("Invalid tables");
        return tables.split("[ ,]", 2)[0];
    }

    static String escape(String s) { return DatabaseUtils.sqlEscapeString(s); }
}
