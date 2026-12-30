package android.database.sqlite;

import java.util.Arrays;

public abstract class SQLiteProgram extends SQLiteClosable {
    final SQLiteDatabase db;
    final String sql;
    private Object[] args = new Object[0];

    SQLiteProgram(SQLiteDatabase db, String sql) {
        this.db = db;
        this.sql = sql;
        db.labCheck(sql);
    }

    Object[] args() { return args; }

    private void bind(int index, Object value) {
        if (index < 1) throw new IllegalArgumentException("Cannot bind argument at index " + index + " because the index is out of range. (? sayısı 1'den başlar)");
        if (args.length < index) args = Arrays.copyOf(args, index);
        args[index - 1] = value;
    }

    private static Object needed(int index, Object value) {
        if (value == null) throw new IllegalArgumentException("the bind value at index " + index + " is null");
        return value;
    }

    public void bindNull(int index) { bind(index, null); }
    public void bindLong(int index, long value) { bind(index, value); }
    public void bindDouble(int index, double value) { bind(index, value); }
    public void bindString(int index, String value) { bind(index, needed(index, value)); }
    public void bindBlob(int index, byte[] value) { bind(index, needed(index, value)); }
    public void clearBindings() { args = new Object[0]; }

    public void bindAllArgsAsStrings(String[] bindArgs) {
        clearBindings();
        if (bindArgs != null) for (int i = 0; i < bindArgs.length; i++) bindString(i + 1, bindArgs[i]);
    }
}
