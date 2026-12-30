package android.widget;

import android.content.Context;
import android.util.AttributeSet;
import android.view.Gravity;
import android.view.ViewGroup;
import com.lab.LabAttrs;
import com.lab.LabFormat;

import java.util.Map;

public class GridLayout extends ViewGroup {
    public static final int HORIZONTAL = 0;
    public static final int VERTICAL = 1;
    public static final int UNDEFINED = Integer.MIN_VALUE;

    public abstract static class Alignment {
        final int gravity;

        Alignment(int gravity) {
            this.gravity = gravity;
        }
    }

    private static Alignment align(int gravity) {
        return new Alignment(gravity) { };
    }

    public static final Alignment TOP = align(Gravity.TOP);
    public static final Alignment BOTTOM = align(Gravity.BOTTOM);
    public static final Alignment START = align(Gravity.START);
    public static final Alignment END = align(Gravity.END);
    public static final Alignment LEFT = align(Gravity.LEFT);
    public static final Alignment RIGHT = align(Gravity.RIGHT);
    public static final Alignment CENTER = align(Gravity.CENTER);
    public static final Alignment FILL = align(Gravity.FILL);

    public static class Spec {
        final int start;
        final int size;
        final float weight;
        final Alignment alignment;

        Spec(int start, int size, Alignment alignment, float weight) {
            this.start = start;
            this.size = size;
            this.alignment = alignment;
            this.weight = weight;
        }
    }

    public static Spec spec(int start) { return new Spec(start, 1, null, 0); }
    public static Spec spec(int start, float weight) { return new Spec(start, 1, null, weight); }
    public static Spec spec(int start, int size) { return new Spec(start, size, null, 0); }
    public static Spec spec(int start, int size, float weight) { return new Spec(start, size, null, weight); }
    public static Spec spec(int start, Alignment alignment) { return new Spec(start, 1, alignment, 0); }
    public static Spec spec(int start, Alignment alignment, float weight) { return new Spec(start, 1, alignment, weight); }
    public static Spec spec(int start, int size, Alignment alignment) { return new Spec(start, size, alignment, 0); }
    public static Spec spec(int start, int size, Alignment alignment, float weight) { return new Spec(start, size, alignment, weight); }

    public static class LayoutParams extends ViewGroup.MarginLayoutParams {
        public Spec rowSpec = spec(UNDEFINED);
        public Spec columnSpec = spec(UNDEFINED);
        private int gravity;

        public LayoutParams() { super(WRAP_CONTENT, WRAP_CONTENT); }

        public LayoutParams(Spec rowSpec, Spec columnSpec) {
            this();
            this.rowSpec = rowSpec;
            this.columnSpec = columnSpec;
        }

        public LayoutParams(ViewGroup.LayoutParams params) { super(params); }

        public LayoutParams(Context context, AttributeSet attrs) {
            super(context, attrs);
            LabAttrs a = LabAttrs.of(attrs);
            if (a == null) return;
            rowSpec = new Spec(a.integer("android:layout_row", UNDEFINED), a.integer("android:layout_rowSpan", 1), null, a.number("android:layout_rowWeight", 0));
            columnSpec = new Spec(a.integer("android:layout_column", UNDEFINED), a.integer("android:layout_columnSpan", 1), null, a.number("android:layout_columnWeight", 0));
            gravity = LabFormat.parseGravity(a.get("android:layout_gravity"), 0);
        }

        public void setGravity(int gravity) { this.gravity = gravity; }

        private static void write(Map<String, String> out, String name, Spec s) {
            if (s.start != UNDEFINED) out.put("android:layout_" + name, String.valueOf(s.start));
            if (s.size != 1) out.put("android:layout_" + name + "Span", String.valueOf(s.size));
            if (s.weight != 0) out.put("android:layout_" + name + "Weight", LabFormat.number(s.weight));
        }

        @Override
        public void labWrite(Map<String, String> out) {
            super.labWrite(out);
            write(out, "row", rowSpec);
            write(out, "column", columnSpec);
            int g = gravity;
            if (g == 0 && rowSpec.alignment != null) g |= rowSpec.alignment.gravity & Gravity.VERTICAL_GRAVITY_MASK;
            if (gravity == 0 && columnSpec.alignment != null) g |= columnSpec.alignment.gravity & Gravity.RELATIVE_HORIZONTAL_GRAVITY_MASK;
            if (g != 0) out.put("android:layout_gravity", LabFormat.gravity(g));
        }
    }

    private int rows = UNDEFINED;
    private int columns = UNDEFINED;
    private int orientation = HORIZONTAL;

    public GridLayout() {
        this(null, null);
    }

    public GridLayout(Context context) {
        this(context, null);
    }

    public GridLayout(Context context, AttributeSet attrs) {
        super(context, attrs);
        LabAttrs a = LabAttrs.of(attrs);
        if (a == null) return;
        rows = a.integer("android:rowCount", UNDEFINED);
        columns = a.integer("android:columnCount", UNDEFINED);
        if ("vertical".equals(a.get("android:orientation"))) orientation = VERTICAL;
    }

    public GridLayout(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }
    public GridLayout(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    public int getRowCount() { return rows != UNDEFINED ? rows : columns > 0 ? (getChildCount() + columns - 1) / columns : 1; }
    public void setRowCount(int rowCount) { rows = rowCount; labAttr("android:rowCount", String.valueOf(rowCount)); }
    public int getColumnCount() { return columns != UNDEFINED ? columns : getChildCount(); }
    public void setColumnCount(int columnCount) { columns = columnCount; labAttr("android:columnCount", String.valueOf(columnCount)); }
    public int getOrientation() { return orientation; }
    public void setOrientation(int orientation) { this.orientation = orientation; labAttr("android:orientation", orientation == VERTICAL ? "vertical" : "horizontal"); }
    public void setUseDefaultMargins(boolean on) { labAttr("android:useDefaultMargins", String.valueOf(on)); }
    public void setAlignmentMode(int alignmentMode) { }

    @Override public LayoutParams generateLayoutParams(AttributeSet attrs) { return new LayoutParams(getContext(), attrs); }
    @Override protected LayoutParams generateLayoutParams(ViewGroup.LayoutParams p) { return new LayoutParams(p); }
    @Override protected LayoutParams generateDefaultLayoutParams() { return new LayoutParams(); }
    @Override protected boolean checkLayoutParams(ViewGroup.LayoutParams p) { return p instanceof LayoutParams; }
}
