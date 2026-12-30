package android.widget;

import android.content.Context;
import android.util.AttributeSet;
import android.view.ViewGroup;
import com.lab.LabAttrs;
import com.lab.LabFormat;
import com.lab.LabRuntime;

import java.util.Map;

public class RelativeLayout extends ViewGroup {
    public static final int TRUE = -1;
    public static final int LEFT_OF = 0;
    public static final int RIGHT_OF = 1;
    public static final int ABOVE = 2;
    public static final int BELOW = 3;
    public static final int ALIGN_BASELINE = 4;
    public static final int ALIGN_LEFT = 5;
    public static final int ALIGN_TOP = 6;
    public static final int ALIGN_RIGHT = 7;
    public static final int ALIGN_BOTTOM = 8;
    public static final int ALIGN_PARENT_LEFT = 9;
    public static final int ALIGN_PARENT_TOP = 10;
    public static final int ALIGN_PARENT_RIGHT = 11;
    public static final int ALIGN_PARENT_BOTTOM = 12;
    public static final int CENTER_IN_PARENT = 13;
    public static final int CENTER_HORIZONTAL = 14;
    public static final int CENTER_VERTICAL = 15;
    public static final int START_OF = 16;
    public static final int END_OF = 17;
    public static final int ALIGN_START = 18;
    public static final int ALIGN_END = 19;
    public static final int ALIGN_PARENT_START = 20;
    public static final int ALIGN_PARENT_END = 21;

    private static final String[] NAMES = {"toLeftOf", "toRightOf", "above", "below", "alignBaseline", "alignLeft", "alignTop", "alignRight",
        "alignBottom", "alignParentLeft", "alignParentTop", "alignParentRight", "alignParentBottom", "centerInParent", "centerHorizontal",
        "centerVertical", "toStartOf", "toEndOf", "alignStart", "alignEnd", "alignParentStart", "alignParentEnd"};

    private static boolean parentRule(int verb) {
        return verb >= ALIGN_PARENT_LEFT && verb <= CENTER_VERTICAL || verb >= ALIGN_PARENT_START;
    }

    public static class LayoutParams extends ViewGroup.MarginLayoutParams {
        private final int[] rules = new int[NAMES.length];

        public LayoutParams(Context c, AttributeSet attrs) {
            super(c, attrs);
            LabAttrs a = LabAttrs.of(attrs);
            if (a == null) return;
            for (int i = 0; i < NAMES.length; i++) {
                String v = a.get("android:layout_" + NAMES[i]);
                if (v != null) rules[i] = parentRule(i) ? ("true".equals(v) ? TRUE : 0) : LabRuntime.res.idOf(v, 0);
            }
        }

        public LayoutParams(int w, int h) { super(w, h); }
        public LayoutParams(ViewGroup.LayoutParams source) { super(source); }
        public LayoutParams(ViewGroup.MarginLayoutParams source) { super(source); }

        public LayoutParams(LayoutParams source) {
            super(source);
            System.arraycopy(source.rules, 0, rules, 0, rules.length);
        }

        public void addRule(int verb) { addRule(verb, TRUE); }
        public void addRule(int verb, int subject) { rules[verb] = subject; }
        public void removeRule(int verb) { rules[verb] = 0; }
        public int getRule(int verb) { return rules[verb]; }
        public int[] getRules() { return rules; }

        @Override
        public void labWrite(Map<String, String> out) {
            super.labWrite(out);
            for (int i = 0; i < NAMES.length; i++) {
                if (rules[i] == 0) continue;
                String ref = parentRule(i) ? "true" : LabRuntime.res.ref(rules[i]);
                if (ref != null) out.put("android:layout_" + NAMES[i], ref);
            }
        }
    }

    public RelativeLayout() { super(); }
    public RelativeLayout(Context context) { super(context); }
    public RelativeLayout(Context context, AttributeSet attrs) { super(context, attrs); }
    public RelativeLayout(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }
    public RelativeLayout(Context context, AttributeSet attrs, int defStyleAttr) { super(context, attrs); }

    public void setGravity(int gravity) { labAttr("android:gravity", LabFormat.gravity(gravity)); }
    @Override public LayoutParams generateLayoutParams(AttributeSet attrs) { return new LayoutParams(getContext(), attrs); }
    @Override protected ViewGroup.LayoutParams generateLayoutParams(ViewGroup.LayoutParams p) { return new LayoutParams(p); }
    @Override protected ViewGroup.LayoutParams generateDefaultLayoutParams() { return new LayoutParams(-2, -2); }
    @Override protected boolean checkLayoutParams(ViewGroup.LayoutParams p) { return p instanceof LayoutParams; }
}
