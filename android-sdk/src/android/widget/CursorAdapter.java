package android.widget;

import android.content.Context;
import android.database.Cursor;
import android.view.View;
import android.view.ViewGroup;

public abstract class CursorAdapter extends BaseAdapter {
    @Deprecated public static final int FLAG_AUTO_REQUERY = 1;
    public static final int FLAG_REGISTER_CONTENT_OBSERVER = 2;

    protected Context mContext;
    protected Cursor mCursor;
    private int idColumn;

    @Deprecated public CursorAdapter(Context context, Cursor c) { this(context, c, FLAG_AUTO_REQUERY); }
    public CursorAdapter(Context context, Cursor c, boolean autoRequery) { this(context, c, 0); }

    public CursorAdapter(Context context, Cursor c, int flags) {
        mContext = context;
        mCursor = c;
        idColumn = c == null ? -1 : c.getColumnIndexOrThrow("_id");
    }

    public abstract View newView(Context context, Cursor cursor, ViewGroup parent);
    public abstract void bindView(View view, Context context, Cursor cursor);
    public View newDropDownView(Context context, Cursor cursor, ViewGroup parent) { return newView(context, cursor, parent); }

    public Cursor getCursor() { return mCursor; }
    @Override public int getCount() { return mCursor == null || mCursor.isClosed() ? 0 : mCursor.getCount(); }
    @Override public Object getItem(int position) { return mCursor != null && mCursor.moveToPosition(position) ? mCursor : null; }
    @Override public long getItemId(int position) { return mCursor != null && mCursor.moveToPosition(position) ? mCursor.getLong(idColumn) : 0; }
    @Override public boolean hasStableIds() { return true; }

    @Override
    public View getView(int position, View convertView, ViewGroup parent) {
        if (!mCursor.moveToPosition(position)) throw new IllegalStateException("couldn't move cursor to position " + position);
        View v = convertView == null ? newView(mContext, mCursor, parent) : convertView;
        bindView(v, mContext, mCursor);
        return v;
    }

    public void changeCursor(Cursor cursor) {
        Cursor old = swapCursor(cursor);
        if (old != null) old.close();
    }

    public Cursor swapCursor(Cursor newCursor) {
        if (newCursor == mCursor) return null;
        Cursor old = mCursor;
        mCursor = newCursor;
        idColumn = newCursor == null ? -1 : newCursor.getColumnIndexOrThrow("_id");
        if (newCursor == null) notifyDataSetInvalidated();
        else notifyDataSetChanged();
        return old;
    }

    public CharSequence convertToString(Cursor cursor) { return cursor == null ? "" : cursor.toString(); }
}
