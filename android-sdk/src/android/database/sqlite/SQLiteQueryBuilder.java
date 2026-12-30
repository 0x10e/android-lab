package android.database.sqlite;

import android.database.Cursor;

import java.util.Map;

public class SQLiteQueryBuilder {
    private String tables = "";
    private Map<String, String> projection;
    private final StringBuilder where = new StringBuilder();
    private boolean distinct;

    public void setTables(String inTables) { tables = inTables; }
    public String getTables() { return tables; }
    public void setDistinct(boolean distinct) { this.distinct = distinct; }
    public void setProjectionMap(Map<String, String> columnMap) { projection = columnMap; }
    public void appendWhere(CharSequence inWhere) { where.append(inWhere); }
    public void appendWhereEscapeString(String inWhere) { where.append(SQLiteDatabase.escape(inWhere)); }

    public Cursor query(SQLiteDatabase db, String[] projectionIn, String selection, String[] selectionArgs, String groupBy, String having, String sortOrder) {
        return query(db, projectionIn, selection, selectionArgs, groupBy, having, sortOrder, null);
    }

    public Cursor query(SQLiteDatabase db, String[] projectionIn, String selection, String[] selectionArgs, String groupBy, String having, String sortOrder, String limit) {
        return db.rawQuery(buildQuery(projectionIn, selection, groupBy, having, sortOrder, limit), selectionArgs);
    }

    public String buildQuery(String[] projectionIn, String selection, String groupBy, String having, String sortOrder, String limit) {
        String[] columns = projectionIn == null ? null : projectionIn.clone();
        if (columns != null && projection != null) for (int i = 0; i < columns.length; i++) columns[i] = projection.getOrDefault(columns[i], columns[i]);
        boolean own = where.length() > 0;
        boolean more = selection != null && !selection.isEmpty();
        return buildQueryString(distinct, tables, columns, own && more ? "(" + where + ") AND (" + selection + ")" : own ? where.toString() : selection, groupBy, having, sortOrder, limit);
    }

    public static String buildQueryString(boolean distinct, String tables, String[] columns, String where, String groupBy, String having, String orderBy, String limit) {
        if ((groupBy == null || groupBy.isEmpty()) && having != null && !having.isEmpty()) throw new IllegalArgumentException("HAVING clauses are only permitted when using a groupBy clause");
        if (limit != null && !limit.isEmpty() && !limit.matches("\\s*\\d+\\s*(,\\s*\\d+\\s*)?")) throw new IllegalArgumentException("invalid LIMIT clauses:" + limit);
        StringBuilder sb = new StringBuilder("SELECT ").append(distinct ? "DISTINCT " : "").append(columns == null || columns.length == 0 ? "*" : String.join(", ", columns)).append(" FROM ").append(tables);
        clause(sb, " WHERE ", where);
        clause(sb, " GROUP BY ", groupBy);
        clause(sb, " HAVING ", having);
        clause(sb, " ORDER BY ", orderBy);
        clause(sb, " LIMIT ", limit);
        return sb.toString();
    }

    private static void clause(StringBuilder sb, String name, String text) {
        if (text != null && !text.isEmpty()) sb.append(name).append(text);
    }
}
