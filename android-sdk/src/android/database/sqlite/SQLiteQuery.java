package android.database.sqlite;

public final class SQLiteQuery extends SQLiteProgram {
    SQLiteQuery(SQLiteDatabase db, String sql) { super(db, sql); }
    @Override public String toString() { return "SQLiteQuery: " + sql; }
}
