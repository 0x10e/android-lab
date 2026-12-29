package androidx.constraintlayout.widget;

import android.content.Context;
import android.util.AttributeSet;
import android.view.ViewGroup;
import com.lab.LabAttrs;
import com.lab.LabFormat;
import com.lab.LabRuntime;

import java.util.Map;

public class ConstraintLayout extends ViewGroup {
    public static class LayoutParams extends ViewGroup.MarginLayoutParams {
        public static final int PARENT_ID = 0;
        public static final int UNSET = -1;
        public static final int MATCH_CONSTRAINT = 0;

        public int leftToLeft = UNSET, leftToRight = UNSET, rightToLeft = UNSET, rightToRight = UNSET;
        public int startToStart = UNSET, startToEnd = UNSET, endToStart = UNSET, endToEnd = UNSET;
        public int topToTop = UNSET, topToBottom = UNSET, bottomToTop = UNSET, bottomToBottom = UNSET;
        public int baselineToBaseline = UNSET;
        public float horizontalBias = 0.5f, verticalBias = 0.5f;
        public float horizontalWeight = UNSET, verticalWeight = UNSET;
        public String dimensionRatio;

        public LayoutParams(Context c, AttributeSet attrs) {
            super(c, attrs);
            LabAttrs a = LabAttrs.of(attrs);
            if (a == null) return;
            leftToLeft = side(a, "Left_toLeftOf");
            leftToRight = side(a, "Left_toRightOf");
            rightToLeft = side(a, "Right_toLeftOf");
            rightToRight = side(a, "Right_toRightOf");
            startToStart = side(a, "Start_toStartOf");
            startToEnd = side(a, "Start_toEndOf");
            endToStart = side(a, "End_toStartOf");
            endToEnd = side(a, "End_toEndOf");
            topToTop = side(a, "Top_toTopOf");
            topToBottom = side(a, "Top_toBottomOf");
            bottomToTop = side(a, "Bottom_toTopOf");
            bottomToBottom = side(a, "Bottom_toBottomOf");
            baselineToBaseline = side(a, "Baseline_toBaselineOf");
            horizontalBias = a.number("app:layout_constraintHorizontal_bias", 0.5f);
            verticalBias = a.number("app:layout_constraintVertical_bias", 0.5f);
            horizontalWeight = a.number("app:layout_constraintHorizontal_weight", UNSET);
            verticalWeight = a.number("app:layout_constraintVertical_weight", UNSET);
            dimensionRatio = a.get("app:layout_constraintDimensionRatio");
        }

        public LayoutParams(int width, int height) { super(width, height); }
        public LayoutParams(ViewGroup.LayoutParams source) { super(source); }

        private static int side(LabAttrs a, String name) {
            String v = a.get("app:layout_constraint" + name);
            return v == null ? UNSET : v.equals("parent") ? PARENT_ID : LabRuntime.res.idOf(v, UNSET);
        }

        private static void put(Map<String, String> out, String name, int id) {
            if (id == UNSET) return;
            String ref = id == PARENT_ID ? "parent" : LabRuntime.res.ref(id);
            if (ref != null) out.put("app:layout_constraint" + name, ref);
        }

        @Override
        public void labWrite(Map<String, String> out) {
            super.labWrite(out);
            put(out, "Left_toLeftOf", leftToLeft);
            put(out, "Left_toRightOf", leftToRight);
            put(out, "Right_toLeftOf", rightToLeft);
            put(out, "Right_toRightOf", rightToRight);
            put(out, "Start_toStartOf", startToStart);
            put(out, "Start_toEndOf", startToEnd);
            put(out, "End_toStartOf", endToStart);
            put(out, "End_toEndOf", endToEnd);
            put(out, "Top_toTopOf", topToTop);
            put(out, "Top_toBottomOf", topToBottom);
            put(out, "Bottom_toTopOf", bottomToTop);
            put(out, "Bottom_toBottomOf", bottomToBottom);
            put(out, "Baseline_toBaselineOf", baselineToBaseline);
            if (horizontalBias != 0.5f) out.put("app:layout_constraintHorizontal_bias", LabFormat.number(horizontalBias));
            if (verticalBias != 0.5f) out.put("app:layout_constraintVertical_bias", LabFormat.number(verticalBias));
            if (horizontalWeight >= 0) out.put("app:layout_constraintHorizontal_weight", LabFormat.number(horizontalWeight));
            if (verticalWeight >= 0) out.put("app:layout_constraintVertical_weight", LabFormat.number(verticalWeight));
            if (dimensionRatio != null) out.put("app:layout_constraintDimensionRatio", dimensionRatio);
        }
    }

    public ConstraintLayout() { super(); }
    public ConstraintLayout(Context context) { super(context); }
    public ConstraintLayout(Context context, AttributeSet attrs) { super(context, attrs); }
    public ConstraintLayout(Context context, AttributeSet attrs, int defStyleAttr) { super(context, attrs); }

    @Override public LayoutParams generateLayoutParams(AttributeSet attrs) { return new LayoutParams(getContext(), attrs); }
    @Override protected ViewGroup.LayoutParams generateLayoutParams(ViewGroup.LayoutParams p) { return new LayoutParams(p); }
    @Override protected LayoutParams generateDefaultLayoutParams() { return new LayoutParams(-2, -2); }
    @Override protected boolean checkLayoutParams(ViewGroup.LayoutParams p) { return p instanceof LayoutParams; }
}
