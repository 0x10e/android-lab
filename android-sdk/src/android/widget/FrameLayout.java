package android.widget;

import android.content.Context;
import android.util.AttributeSet;
import android.view.ViewGroup;
import com.lab.LabAttrs;
import com.lab.LabFormat;

import java.util.Map;

public class FrameLayout extends ViewGroup {
    public static class LayoutParams extends MarginLayoutParams {
        public static final int UNSPECIFIED_GRAVITY = -1;
        public int gravity = UNSPECIFIED_GRAVITY;

        public LayoutParams(Context c, AttributeSet attrs) {
            super(c, attrs);
            LabAttrs a = LabAttrs.of(attrs);
            if (a != null) gravity = LabFormat.parseGravity(a.get("android:layout_gravity"), UNSPECIFIED_GRAVITY);
        }

        public LayoutParams(int width, int height) { super(width, height); }
        public LayoutParams(int width, int height, int gravity) { super(width, height); this.gravity = gravity; }
        public LayoutParams(ViewGroup.LayoutParams source) { super(source); }
        public LayoutParams(ViewGroup.MarginLayoutParams source) { super(source); }
        public LayoutParams(LayoutParams source) { super(source); gravity = source.gravity; }

        @Override
        public void labWrite(Map<String, String> out) {
            super.labWrite(out);
            if (gravity > 0) out.put("android:layout_gravity", LabFormat.gravity(gravity));
        }
    }

    public FrameLayout() { super(); }
    public FrameLayout(Context context) { super(context); }
    public FrameLayout(Context context, AttributeSet attrs) { super(context, attrs); }
    public FrameLayout(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }
    public FrameLayout(Context context, AttributeSet attrs, int defStyleAttr) { super(context, attrs); }

    @Override public LayoutParams generateLayoutParams(AttributeSet attrs) { return new LayoutParams(getContext(), attrs); }
    @Override protected ViewGroup.LayoutParams generateLayoutParams(ViewGroup.LayoutParams p) { return new LayoutParams(p); }
    @Override protected LayoutParams generateDefaultLayoutParams() { return new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT); }
    @Override protected boolean checkLayoutParams(ViewGroup.LayoutParams p) { return p instanceof LayoutParams; }
}
