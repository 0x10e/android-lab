package android.database.sqlite;

import android.database.AbstractWindowedCursor;
import com.lab.LabSql;

public class SQLiteCursor extends AbstractWindowedCursor {
    private final SQLiteDatabase db;
    private final String sql;
    private final Object[] args;
    private LabSql.Result result;

    SQLiteCursor(SQLiteDatabase db, String sql, Object[] args) {
        this.db = db;
        this.sql = sql;
        this.args = args;
        result = db.labRun(sql, args);
    }

    public SQLiteCursor(SQLiteCursorDriver driver, String editTable, SQLiteQuery query) { this(query.db, query.sql, query.args()); }

    public SQLiteDatabase getDatabase() { return db; }
    @Override public int getCount() { return result.rows.size(); }
    @Override public String[] getColumnNames() { return result.columns.clone(); }
    @Override protected Object labValue(int row, int column) { return result.rows.get(row)[column]; }

    @Override
    @Deprecated
    public boolean requery() {
        if (isClosed() || !db.isOpen()) return false;
        result = db.labRun(sql, args);
        return super.requery();
    }

    @Override public String toString() { return "SQLiteCursor: " + sql; }
}
