package android.database;

import android.content.ContentValues;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteStatement;

public class DatabaseUtils {
    public DatabaseUtils() {
    }

    public static String sqlEscapeString(String value) { return "'" + value.replace("'", "''") + "'"; }
    public static void appendEscapedSQLString(StringBuilder sb, String sqlString) { sb.append(sqlEscapeString(sqlString)); }

    public static long queryNumEntries(SQLiteDatabase db, String table) { return queryNumEntries(db, table, null, null); }
    public static long queryNumEntries(SQLiteDatabase db, String table, String selection) { return queryNumEntries(db, table, selection, null); }

    public static long queryNumEntries(SQLiteDatabase db, String table, String selection, String[] selectionArgs) {
        return longForQuery(db, "select count(*) from " + table + (selection == null || selection.isEmpty() ? "" : " where " + selection), selectionArgs);
    }

    public static long longForQuery(SQLiteDatabase db, String query, String[] selectionArgs) {
        SQLiteStatement s = db.compileStatement(query);
        s.bindAllArgsAsStrings(selectionArgs);
        return s.simpleQueryForLong();
    }

    public static String stringForQuery(SQLiteDatabase db, String query, String[] selectionArgs) {
        SQLiteStatement s = db.compileStatement(query);
        s.bindAllArgsAsStrings(selectionArgs);
        return s.simpleQueryForString();
    }

    public static void cursorRowToContentValues(Cursor cursor, ContentValues values) {
        for (int i = 0; i < cursor.getColumnCount(); i++) {
            if (cursor.getType(i) == Cursor.FIELD_TYPE_BLOB) values.put(cursor.getColumnName(i), cursor.getBlob(i));
            else values.put(cursor.getColumnName(i), cursor.getString(i));
        }
    }

    public static void dumpCursor(Cursor cursor) { System.out.println(dumpCursorToString(cursor)); }

    public static String dumpCursorToString(Cursor cursor) {
        StringBuilder sb = new StringBuilder(">>>>> Dumping cursor " + cursor + "\n");
        if (cursor != null) {
            int start = cursor.getPosition();
            cursor.moveToPosition(-1);
            while (cursor.moveToNext()) sb.append(dumpCurrentRowToString(cursor));
            cursor.moveToPosition(start);
        }
        return sb.append("<<<<<\n").toString();
    }

    public static String dumpCurrentRowToString(Cursor cursor) {
        StringBuilder sb = new StringBuilder(cursor.getPosition() + " {\n");
        for (int i = 0; i < cursor.getColumnCount(); i++)
            sb.append("   ").append(cursor.getColumnName(i)).append('=').append(cursor.getType(i) == Cursor.FIELD_TYPE_BLOB ? "<unprintable>" : cursor.getString(i)).append('\n');
        return sb.append("}\n").toString();
    }
}
