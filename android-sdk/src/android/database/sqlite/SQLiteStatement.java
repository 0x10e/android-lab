package android.database.sqlite;

import com.lab.LabSql;

public final class SQLiteStatement extends SQLiteProgram {
    SQLiteStatement(SQLiteDatabase db, String sql) { super(db, sql); }

    public void execute() { db.labChange(sql, args()); }
    public int executeUpdateDelete() { return db.labChange(sql, args()).changes; }

    public long executeInsert() {
        LabSql.Result r = db.labChange(sql, args());
        return r.changes > 0 ? r.lastId : -1;
    }

    private Object first() {
        LabSql.Result r = db.labRun(sql, args());
        if (r.rows.isEmpty()) throw new SQLiteDoneException("unknown error (code 101 SQLITE_DONE)");
        return r.rows.get(0)[0];
    }

    public long simpleQueryForLong() {
        Object v = first();
        return v instanceof Number ? ((Number) v).longValue() : 0;
    }

    public String simpleQueryForString() {
        Object v = first();
        return v == null ? null : v.toString();
    }

    @Override public String toString() { return "SQLiteProgram: " + sql; }
}
