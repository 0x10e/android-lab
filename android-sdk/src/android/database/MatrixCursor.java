package android.database;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** A cursor over rows that the app adds itself. */
public class MatrixCursor extends AbstractCursor {
    private final String[] columns;
    private final List<Object[]> rows = new ArrayList<>();

    public MatrixCursor(String[] columnNames) { columns = columnNames; }
    public MatrixCursor(String[] columnNames, int initialCapacity) { this(columnNames); }

    public class RowBuilder {
        private final Object[] row;
        private int next;

        RowBuilder(Object[] row) { this.row = row; }

        public RowBuilder add(Object columnValue) {
            if (next == row.length) throw new CursorIndexOutOfBoundsException("No more columns left.");
            row[next++] = columnValue;
            return this;
        }

        public RowBuilder add(String columnName, Object value) {
            for (int i = 0; i < columns.length; i++) if (columnName.equals(columns[i])) row[i] = value;
            return this;
        }
    }

    public RowBuilder newRow() {
        Object[] row = new Object[columns.length];
        rows.add(row);
        return new RowBuilder(row);
    }

    public void addRow(Object[] columnValues) {
        if (columnValues.length != columns.length)
            throw new IllegalArgumentException("columnNames.length = " + columns.length + ", columnValues.length = " + columnValues.length);
        rows.add(columnValues.clone());
    }

    public void addRow(Iterable<?> columnValues) {
        List<Object> row = new ArrayList<>();
        for (Object o : columnValues) row.add(o);
        addRow(row.toArray());
    }

    @Override public int getCount() { return rows.size(); }
    @Override public String[] getColumnNames() { return Arrays.copyOf(columns, columns.length); }

    @Override
    protected Object labValue(int row, int column) {
        Object v = rows.get(row)[column];
        return v instanceof Float || v instanceof Double ? (Object) ((Number) v).doubleValue() : v instanceof Number ? (Object) ((Number) v).longValue() : v == null || v instanceof byte[] ? v : v.toString();
    }
}
