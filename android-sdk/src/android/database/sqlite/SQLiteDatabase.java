package android.database.sqlite;

import android.content.ContentValues;
import android.database.Cursor;
import android.database.DatabaseErrorHandler;
import android.database.DatabaseUtils;
import android.database.SQLException;
import android.os.CancellationSignal;
import android.util.Log;
import android.util.Pair;
import com.lab.LabSql;

import java.io.File;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.locks.ReentrantLock;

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

    public interface CursorFactory {
        Cursor newCursor(SQLiteDatabase db, SQLiteCursorDriver masterQuery, String editTable, SQLiteQuery query);
    }

    /** Makes the cursors of a CursorFactory. */
    private final class Driver implements SQLiteCursorDriver {
        private final String sql;
        private final String editTable;

        Driver(String sql, String editTable) { this.sql = sql; this.editTable = editTable; }

        @Override
        public Cursor query(CursorFactory factory, String[] bindArgs) {
            SQLiteQuery q = new SQLiteQuery(SQLiteDatabase.this, sql);
            q.bindAllArgsAsStrings(bindArgs);
            return factory == null ? new SQLiteCursor(this, editTable, q) : factory.newCursor(SQLiteDatabase.this, this, editTable, q);
        }

        @Override public void cursorDeactivated() { }
        @Override public void cursorRequeried(Cursor cursor) { }
        @Override public void cursorClosed() { }
        @Override public void setBindArguments(String[] bindArgs) { }
    }

    private final File file;
    private final boolean readOnly;
    private int handle;
    /** One entry per beginTransaction(): { marked successful, a nested one failed }. */
    private final Deque<boolean[]> transactions = new ArrayDeque<>();
    /** The listener of each open transaction. */
    private final Deque<SQLiteTransactionListener[]> listeners = new ArrayDeque<>();
    /** Held for one statement, or for a whole transaction: other threads wait, as on a phone without write-ahead logging. */
    private final ReentrantLock lock = new ReentrantLock();
    private CursorFactory factory;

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
        SQLiteDatabase db = new SQLiteDatabase(f, (flags & OPEN_READONLY) != 0);
        db.factory = factory;
        return db;
    }

    public static SQLiteDatabase openDatabase(String path, CursorFactory factory, int flags, DatabaseErrorHandler errorHandler) { return openDatabase(path, factory, flags); }
    public static SQLiteDatabase openOrCreateDatabase(String path, CursorFactory factory, DatabaseErrorHandler errorHandler) { return openOrCreateDatabase(path, factory); }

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

    LabSql.Result labRun(String sql, Object... args) {
        lock.lock();
        try { return LabSql.run(handle(), sql, args); } finally { lock.unlock(); }
    }

    void labCheck(String sql) {
        lock.lock();
        try { LabSql.check(handle(), sql); } finally { lock.unlock(); }
    }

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
    public long setMaximumSize(long numBytes) {
        long page = getPageSize();
        return (Long) labRun("PRAGMA max_page_count = " + (numBytes + page - 1) / page).rows.get(0)[0] * page;
    }

    public void setPageSize(long numBytes) { labRun("PRAGMA page_size = " + numBytes); }
    public void setMaxSqlCacheSize(int cacheSize) { }
    public void validateSql(String sql, CancellationSignal cancellationSignal) { labCheck(sql); }
    public List<Pair<String, String>> getAttachedDbs() { return isOpen() ? new ArrayList<>(List.of(new Pair<>("main", getPath()))) : null; }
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

    public void beginTransaction() { begin("EXCLUSIVE", null); }
    public void beginTransactionNonExclusive() { begin("IMMEDIATE", null); }
    public void beginTransactionWithListener(SQLiteTransactionListener transactionListener) { begin("EXCLUSIVE", transactionListener); }
    public void beginTransactionWithListenerNonExclusive(SQLiteTransactionListener transactionListener) { begin("IMMEDIATE", transactionListener); }

    private void begin(String mode, SQLiteTransactionListener listener) {
        lock.lock();
        boolean begun = false;
        try {
            start(mode);
            listeners.push(new SQLiteTransactionListener[]{listener});
            begun = true;
        } finally {
            if (!begun) lock.unlock();
        }
        if (listener == null) return;
        try {
            listener.onBegin();
        } catch (RuntimeException e) {
            endTransaction();
            throw e;
        }
    }

    private void start(String mode) {
        if (!transactions.isEmpty() && transactions.peek()[0]) throw new IllegalStateException("Cannot perform this operation because the transaction has already been marked successful.  The only thing you can do now is call endTransaction().");
        if (transactions.isEmpty()) labRun("BEGIN " + mode);
        transactions.push(new boolean[2]);
    }

    private boolean[] current() {
        if (!inTransaction()) throw new IllegalStateException("Cannot perform this operation because there is no current transaction.");
        return transactions.peek();
    }

    public void setTransactionSuccessful() {
        if (current()[0]) throw new IllegalStateException("Cannot perform this operation because the transaction has already been marked successful.  The only thing you can do now is call endTransaction().");
        current()[0] = true;
    }

    public void endTransaction() {
        boolean[] t = current();
        transactions.pop();
        SQLiteTransactionListener listener = listeners.pop()[0];
        boolean good = t[0] && !t[1];
        RuntimeException failed = null;
        try {
            if (listener != null) {
                try {
                    if (good) listener.onCommit();
                    else listener.onRollback();
                } catch (RuntimeException e) {
                    good = false;
                    failed = e;
                }
            }
            if (transactions.isEmpty()) labRun(good ? "COMMIT" : "ROLLBACK");
            else if (!good) transactions.peek()[1] = true;
        } finally {
            lock.unlock();
        }
        if (failed != null) throw failed;
    }

    public boolean inTransaction() { return lock.isHeldByCurrentThread() && !transactions.isEmpty(); }
    public boolean isDbLockedByCurrentThread() { return lock.isHeldByCurrentThread(); }
    public boolean yieldIfContendedSafely() { return yieldIfContendedSafely(-1); }

    public boolean yieldIfContendedSafely(long sleepAfterYieldDelay) {
        if (!inTransaction() || transactions.size() > 1 || !lock.hasQueuedThreads()) return false;
        SQLiteTransactionListener listener = listeners.peek()[0];
        setTransactionSuccessful();
        endTransaction();
        if (sleepAfterYieldDelay > 0) android.os.SystemClock.sleep(sleepAfterYieldDelay);
        else Thread.yield();
        begin("EXCLUSIVE", listener);
        return true;
    }

    /* ---------- SQL ---------- */

    public void execSQL(String sql) throws SQLException { labChange(sql); }

    public void execSQL(String sql, Object[] bindArgs) throws SQLException {
        if (bindArgs == null) throw new IllegalArgumentException("Empty bindArgs");
        labChange(sql, bindArgs);
    }

    public void execPerConnectionSQL(String sql, Object[] bindArgs) throws SQLException { labRun(sql, bindArgs == null ? new Object[0] : bindArgs); }

    public SQLiteStatement compileStatement(String sql) throws SQLException { return new SQLiteStatement(this, sql); }

    public Cursor rawQueryWithFactory(CursorFactory cursorFactory, String sql, String[] selectionArgs, String editTable) {
        return new Driver(sql, editTable).query(cursorFactory != null ? cursorFactory : factory, selectionArgs);
    }

    public Cursor rawQueryWithFactory(CursorFactory cursorFactory, String sql, String[] selectionArgs, String editTable, CancellationSignal cancellationSignal) {
        if (cancellationSignal != null) cancellationSignal.throwIfCanceled();
        return rawQueryWithFactory(cursorFactory, sql, selectionArgs, editTable);
    }

    public Cursor rawQuery(String sql, String[] selectionArgs, CancellationSignal cancellationSignal) {
        if (cancellationSignal != null) cancellationSignal.throwIfCanceled();
        return rawQuery(sql, selectionArgs);
    }

    public Cursor rawQuery(String sql, String[] selectionArgs) {
        if (factory != null) return rawQueryWithFactory(factory, sql, selectionArgs, null);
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
