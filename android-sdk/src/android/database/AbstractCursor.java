package android.database;

import android.content.ContentResolver;
import android.net.Uri;
import android.os.Bundle;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public abstract class AbstractCursor implements Cursor {
    protected int mPos = -1;
    @Deprecated protected boolean mClosed;
    private final List<DataSetObserver> observers = new ArrayList<>();
    private final List<ContentObserver> watchers = new java.util.concurrent.CopyOnWriteArrayList<>();
    private ContentResolver resolver;
    private ContentObserver self;
    private Uri notificationUri;
    private Bundle extras = new Bundle();

    @Override public abstract int getCount();
    @Override public abstract String[] getColumnNames();
    /** Long, Double, String, byte[] or null at the current row. */
    protected abstract Object labValue(int row, int column);

    private Object value(int column) {
        checkPosition();
        if (column < 0 || column >= getColumnCount())
            throw new IllegalStateException("Couldn't read row " + mPos + ", col " + column + " from CursorWindow.  Make sure the Cursor is initialized correctly before accessing data from it."
                + (column == -1 ? " (getColumnIndex -1 verdi: sütun adı yanlış veya sorguda yok)" : ""));
        return labValue(mPos, column);
    }

    protected void checkPosition() {
        if (mClosed) throw new IllegalStateException("attempt to re-open an already-closed object: " + getClass().getSimpleName() + " (close() çağrıldıktan sonra kullanılamaz)");
        if (mPos == -1 || mPos >= getCount()) throw new CursorIndexOutOfBoundsException(mPos, getCount());
    }

    @Override public final int getPosition() { return mPos; }

    @Override
    public final boolean moveToPosition(int position) {
        if (mClosed) checkPosition();
        int count = getCount();
        if (position >= count) { mPos = count; return false; }
        if (position < 0) { mPos = -1; return false; }
        mPos = position;
        return true;
    }

    @Override public final boolean move(int offset) { return moveToPosition(mPos + offset); }
    @Override public final boolean moveToFirst() { return moveToPosition(0); }
    @Override public final boolean moveToLast() { return moveToPosition(getCount() - 1); }
    @Override public final boolean moveToNext() { return moveToPosition(mPos + 1); }
    @Override public final boolean moveToPrevious() { return moveToPosition(mPos - 1); }
    @Override public final boolean isFirst() { return mPos == 0 && getCount() != 0; }
    @Override public final boolean isLast() { return mPos == getCount() - 1 && getCount() != 0; }
    @Override public final boolean isBeforeFirst() { return getCount() == 0 || mPos == -1; }
    @Override public final boolean isAfterLast() { return getCount() == 0 || mPos == getCount(); }

    @Override
    public int getColumnIndex(String columnName) {
        String name = columnName.substring(columnName.lastIndexOf('.') + 1);
        String[] names = getColumnNames();
        for (int i = 0; i < names.length; i++) if (names[i].equalsIgnoreCase(name)) return i;
        return -1;
    }

    @Override
    public int getColumnIndexOrThrow(String columnName) {
        int i = getColumnIndex(columnName);
        if (i < 0) throw new IllegalArgumentException("column '" + columnName + "' does not exist. Available columns: " + Arrays.toString(getColumnNames()));
        return i;
    }

    @Override public String getColumnName(int columnIndex) { return getColumnNames()[columnIndex]; }
    @Override public int getColumnCount() { return getColumnNames().length; }

    @Override
    public String getString(int column) {
        Object v = value(column);
        if (v instanceof byte[]) throw new android.database.sqlite.SQLiteException("Unable to convert BLOB to string");
        return v == null ? null : v instanceof Double ? shortNumber((Double) v) : v.toString();
    }

    @Override
    public byte[] getBlob(int column) {
        Object v = value(column);
        if (v instanceof Long) throw new android.database.sqlite.SQLiteException("INTEGER data in nativeGetBlob");
        if (v instanceof Double) throw new android.database.sqlite.SQLiteException("FLOAT data in nativeGetBlob");
        return v == null ? null : v instanceof byte[] ? (byte[]) v : v.toString().getBytes(StandardCharsets.UTF_8);
    }

    @Override
    public long getLong(int column) {
        Object v = value(column);
        if (v instanceof byte[]) throw new android.database.sqlite.SQLiteException("Unable to convert BLOB to long");
        return v instanceof Number ? ((Number) v).longValue() : v == null ? 0 : wholeStart(v.toString());
    }

    @Override
    public double getDouble(int column) {
        Object v = value(column);
        if (v instanceof byte[]) throw new android.database.sqlite.SQLiteException("Unable to convert BLOB to double");
        return v instanceof Number ? ((Number) v).doubleValue() : v == null ? 0 : numberStart(v.toString());
    }

    @Override public int getInt(int column) { return (int) getLong(column); }
    @Override public short getShort(int column) { return (short) getLong(column); }
    @Override public float getFloat(int column) { return (float) getDouble(column); }

    @Override
    public int getType(int column) {
        Object v = value(column);
        return v == null ? FIELD_TYPE_NULL : v instanceof Long ? FIELD_TYPE_INTEGER : v instanceof Double ? FIELD_TYPE_FLOAT : v instanceof byte[] ? FIELD_TYPE_BLOB : FIELD_TYPE_STRING;
    }

    @Override public boolean isNull(int column) { return value(column) == null; }

    /** Android writes a REAL with the "%g" format of C: six digits, without trailing zeros. */
    private static String shortNumber(double d) {
        if (d == 0) return 1 / d < 0 ? "-0" : "0";
        if (Double.isNaN(d) || Double.isInfinite(d)) return d > 0 ? "inf" : d < 0 ? "-inf" : "nan";
        java.math.BigDecimal b = new java.math.BigDecimal(d).round(new java.math.MathContext(6, java.math.RoundingMode.HALF_EVEN)).stripTrailingZeros();
        int e = b.precision() - b.scale() - 1;
        if (e >= -4 && e < 6) return b.toPlainString();
        return b.scaleByPowerOfTen(-e).toPlainString() + "e" + (e < 0 ? '-' : '+') + (Math.abs(e) < 10 ? "0" : "") + Math.abs(e);
    }

    /** "12 elma" is 12 and "elma" is 0, like in C. */
    private static double numberStart(String s) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("^\\s*[+-]?(\\d+\\.?\\d*|\\.\\d+)([eE][+-]?\\d+)?").matcher(s);
        return m.find() ? Double.parseDouble(m.group().trim()) : 0;
    }

    private static long wholeStart(String s) {
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("^\\s*[+-]?\\d+").matcher(s);
        if (!m.find()) return 0;
        java.math.BigInteger v = new java.math.BigInteger(m.group().trim());
        return v.bitLength() > 63 ? (v.signum() < 0 ? Long.MIN_VALUE : Long.MAX_VALUE) : v.longValue();
    }

    @Override @Deprecated public void deactivate() { }
    @Override @Deprecated public boolean requery() { mPos = -1; return !mClosed; }
    @Override public void close() { mClosed = true; stopWatching(); }
    @Override public boolean isClosed() { return mClosed; }
    @Override public void registerContentObserver(ContentObserver observer) { watchers.add(observer); }
    @Override public void unregisterContentObserver(ContentObserver observer) { watchers.remove(observer); }

    /** Tells the observers of this cursor when its provider calls notifyChange(). */
    @Override
    public void setNotificationUri(ContentResolver cr, Uri uri) {
        stopWatching();
        resolver = cr;
        notificationUri = uri;
        self = new ContentObserver(null) {
            @Override public void onChange(boolean selfChange, Uri changed) { for (ContentObserver o : new ArrayList<>(watchers)) o.dispatchChange(selfChange, changed); }
        };
        cr.registerContentObserver(uri, true, self);
    }

    @Override public Uri getNotificationUri() { return notificationUri; }

    private void stopWatching() {
        if (self != null) resolver.unregisterContentObserver(self);
        self = null;
    }

    @Override public void registerDataSetObserver(DataSetObserver observer) { observers.add(observer); }
    @Override public void unregisterDataSetObserver(DataSetObserver observer) { observers.remove(observer); }
    @Override public boolean getWantsAllOnMoveCalls() { return false; }
    @Override public Bundle getExtras() { return extras; }
    @Override public void setExtras(Bundle extras) { this.extras = extras == null ? new Bundle() : extras; }
    @Override public Bundle respond(Bundle extras) { return new Bundle(); }
}
