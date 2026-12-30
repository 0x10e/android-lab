package android.widget;

import android.content.Context;
import android.util.AttributeSet;
import android.view.Gravity;
import android.view.ViewGroup;
import com.lab.LabAttrs;
import com.lab.LabFormat;

import java.util.Map;

public class LinearLayout extends ViewGroup {
    public static final int HORIZONTAL = 0;
    public static final int VERTICAL = 1;

    private int orientation;
    private int gravity = Gravity.START | Gravity.TOP;

    public static class LayoutParams extends ViewGroup.MarginLayoutParams {
        public float weight;
        public int gravity = -1;

        public LayoutParams(Context c, AttributeSet attrs) {
            super(c, attrs);
            LabAttrs a = LabAttrs.of(attrs);
            if (a == null) return;
            weight = a.number("android:layout_weight", 0);
            gravity = LabFormat.parseGravity(a.get("android:layout_gravity"), -1);
        }

        public LayoutParams(int width, int height) { super(width, height); }
        public LayoutParams(int width, int height, float weight) { super(width, height); this.weight = weight; }
        public LayoutParams(ViewGroup.LayoutParams p) { super(p); }
        public LayoutParams(ViewGroup.MarginLayoutParams source) { super(source); }
        public LayoutParams(LayoutParams source) { super(source); weight = source.weight; gravity = source.gravity; }

        @Override
        public void labWrite(Map<String, String> out) {
            super.labWrite(out);
            if (weight != 0) out.put("android:layout_weight", LabFormat.number(weight));
            if (gravity > 0) out.put("android:layout_gravity", LabFormat.gravity(gravity));
        }
    }

    public LinearLayout() {
        this(null, null);
    }

    public LinearLayout(Context context) {
        this(context, null);
    }

    public LinearLayout(Context context, AttributeSet attrs) {
        super(context, attrs);
        LabAttrs a = LabAttrs.of(attrs);
        if (a == null) return;
        orientation = "vertical".equals(a.get("android:orientation")) ? VERTICAL : HORIZONTAL;
        gravity = LabFormat.parseGravity(a.get("android:gravity"), gravity);
    }

    public LinearLayout(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    public LinearLayout(Context context, AttributeSet attrs, int defStyleAttr) {
        this(context, attrs);
    }

    public int getOrientation() { return orientation; }

    public void setOrientation(int orientation) {
        this.orientation = orientation;
        labAttr("android:orientation", orientation == VERTICAL ? "vertical" : "horizontal");
    }

    public int getGravity() { return gravity; }
    public void setGravity(int gravity) { this.gravity = gravity; labAttr("android:gravity", LabFormat.gravity(gravity)); }
    public void setWeightSum(float weightSum) { labAttr("android:weightSum", LabFormat.number(weightSum)); }
    public void setHorizontalGravity(int g) { setGravity(gravity & ~Gravity.RELATIVE_HORIZONTAL_GRAVITY_MASK | g); }
    public void setVerticalGravity(int g) { setGravity(gravity & ~Gravity.VERTICAL_GRAVITY_MASK | g); }
    public void setBaselineAligned(boolean baselineAligned) { }

    @Override protected boolean labStacks(boolean horizontal) { return horizontal == (orientation == HORIZONTAL); }
    @Override public LayoutParams generateLayoutParams(AttributeSet attrs) { return new LayoutParams(getContext(), attrs); }
    @Override protected LayoutParams generateLayoutParams(ViewGroup.LayoutParams p) { return p instanceof ViewGroup.MarginLayoutParams ? new LayoutParams((ViewGroup.MarginLayoutParams) p) : new LayoutParams(p); }
    @Override protected LayoutParams generateDefaultLayoutParams() { return new LayoutParams(orientation == VERTICAL ? -1 : -2, -2); }
    @Override protected boolean checkLayoutParams(ViewGroup.LayoutParams p) { return p instanceof LinearLayout.LayoutParams; }
}
