package android.widget;

import android.content.Context;
import android.util.AttributeSet;
import android.view.ViewGroup;

public class TableLayout extends LinearLayout {
    public static class LayoutParams extends LinearLayout.LayoutParams {
        public LayoutParams(Context c, AttributeSet attrs) { super(c, attrs); }
        public LayoutParams() { super(MATCH_PARENT, WRAP_CONTENT); }
        public LayoutParams(int w, int h) { super(w, h); }
        public LayoutParams(int w, int h, float initWeight) { super(w, h, initWeight); }
        public LayoutParams(ViewGroup.LayoutParams p) { super(p); }
    }

    public TableLayout() { this(null, null); }
    public TableLayout(Context context) { this(context, null); }

    public TableLayout(Context context, AttributeSet attrs) {
        super(context, attrs);
        setOrientation(VERTICAL);
    }

    public TableLayout(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }
    public TableLayout(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    public void setStretchAllColumns(boolean on) { labAttr("android:stretchColumns", on ? "*" : null); }
    public void setShrinkAllColumns(boolean on) { labAttr("android:shrinkColumns", on ? "*" : null); }
    public void setColumnStretchable(int columnIndex, boolean isStretchable) { if (isStretchable) labAttr("android:stretchColumns", String.valueOf(columnIndex)); }

    @Override public LayoutParams generateLayoutParams(AttributeSet attrs) { return new LayoutParams(getContext(), attrs); }
    @Override protected LinearLayout.LayoutParams generateLayoutParams(ViewGroup.LayoutParams p) { return new LayoutParams(p); }
    @Override protected LinearLayout.LayoutParams generateDefaultLayoutParams() { return new LayoutParams(); }
    @Override protected boolean checkLayoutParams(ViewGroup.LayoutParams p) { return p instanceof LayoutParams; }
}
