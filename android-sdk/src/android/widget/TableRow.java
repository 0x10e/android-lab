package android.widget;

import android.content.Context;
import android.util.AttributeSet;
import android.view.ViewGroup;
import com.lab.LabAttrs;

import java.util.Map;

public class TableRow extends LinearLayout {
    public static class LayoutParams extends LinearLayout.LayoutParams {
        public int column = -1;
        public int span = 1;

        public LayoutParams(Context c, AttributeSet attrs) {
            super(c, attrs);
            LabAttrs a = LabAttrs.of(attrs);
            if (a == null) return;
            column = a.integer("android:layout_column", -1);
            span = a.integer("android:layout_span", 1);
        }

        public LayoutParams() { super(MATCH_PARENT, WRAP_CONTENT); }
        public LayoutParams(int column) { this(); this.column = column; }
        public LayoutParams(int w, int h) { super(w, h); }
        public LayoutParams(int w, int h, float initWeight) { super(w, h, initWeight); }
        public LayoutParams(ViewGroup.LayoutParams p) { super(p); }

        @Override
        public void labWrite(Map<String, String> out) {
            super.labWrite(out);
            if (column >= 0) out.put("android:layout_column", String.valueOf(column));
            if (span > 1) out.put("android:layout_span", String.valueOf(span));
        }
    }

    public TableRow() { super(); }
    public TableRow(Context context) { super(context); }
    public TableRow(Context context, AttributeSet attrs) { super(context, attrs); }
    public TableRow(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }
    public TableRow(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    @Override public LayoutParams generateLayoutParams(AttributeSet attrs) { return new LayoutParams(getContext(), attrs); }
    @Override protected LinearLayout.LayoutParams generateLayoutParams(ViewGroup.LayoutParams p) { return new LayoutParams(p); }
    @Override protected LinearLayout.LayoutParams generateDefaultLayoutParams() { return new LayoutParams(); }
    @Override protected boolean checkLayoutParams(ViewGroup.LayoutParams p) { return p instanceof LayoutParams; }
}
