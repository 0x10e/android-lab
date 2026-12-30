package android.widget;

import android.content.Context;
import android.database.Cursor;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;

public class SimpleCursorAdapter extends CursorAdapter {
    public interface ViewBinder {
        boolean setViewValue(View view, Cursor cursor, int columnIndex);
    }

    private final int layout;
    private final String[] from;
    private final int[] to;
    private int[] columns;
    private ViewBinder binder;

    @Deprecated
    public SimpleCursorAdapter(Context context, int layout, Cursor c, String[] from, int[] to) { this(context, layout, c, from, to, 0); }

    public SimpleCursorAdapter(Context context, int layout, Cursor c, String[] from, int[] to, int flags) {
        super(context, c, flags);
        this.layout = layout;
        this.from = from;
        this.to = to;
        findColumns();
    }

    private void findColumns() {
        columns = new int[from.length];
        for (int i = 0; mCursor != null && i < from.length; i++) columns[i] = mCursor.getColumnIndexOrThrow(from[i]);
    }

    public ViewBinder getViewBinder() { return binder; }
    public void setViewBinder(ViewBinder viewBinder) { binder = viewBinder; }

    @Override
    public Cursor swapCursor(Cursor c) {
        Cursor old = mCursor;
        mCursor = c;
        findColumns();
        mCursor = old;
        return super.swapCursor(c);
    }

    @Override public View newView(Context context, Cursor cursor, ViewGroup parent) { return LayoutInflater.from(context).inflate(layout, parent, false); }

    @Override
    public void bindView(View view, Context context, Cursor cursor) {
        for (int i = 0; i < to.length; i++) {
            View v = view.findViewById(to[i]);
            if (v == null || (binder != null && binder.setViewValue(v, cursor, columns[i]))) continue;
            String text = cursor.getString(columns[i]);
            if (v instanceof TextView) setViewText((TextView) v, text == null ? "" : text);
            else if (v instanceof ImageView) setViewImage((ImageView) v, text == null ? "" : text);
            else throw new IllegalStateException(v.getClass().getName() + " is not a  view that can be bounds by this SimpleCursorAdapter");
        }
    }

    public void setViewText(TextView v, String text) { v.setText(text); }

    public void setViewImage(ImageView v, String value) {
        try {
            v.setImageResource(Integer.parseInt(value));
        } catch (NumberFormatException e) {
            v.setImageURI(android.net.Uri.parse(value));
        }
    }
}
