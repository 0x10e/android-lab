package android.view;

import android.animation.LayoutTransition;
import android.content.Context;
import android.util.AttributeSet;
import com.lab.LabAttrs;
import com.lab.LabFormat;
import com.lab.LabTouch;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

public abstract class ViewGroup extends View implements ViewParent {
    private final List<View> children = new ArrayList<>();
    private OnHierarchyChangeListener hierarchyListener;

    public interface OnHierarchyChangeListener {
        void onChildViewAdded(View parent, View child);
        void onChildViewRemoved(View parent, View child);
    }

    public static class LayoutParams {
        public static final int FILL_PARENT = -1;
        public static final int MATCH_PARENT = -1;
        public static final int WRAP_CONTENT = -2;

        public int width;
        public int height;

        public LayoutParams(Context c, AttributeSet attrs) {
            LabAttrs a = LabAttrs.of(attrs);
            width = LabFormat.parseSize(a == null ? null : a.get("android:layout_width"), WRAP_CONTENT);
            height = LabFormat.parseSize(a == null ? null : a.get("android:layout_height"), WRAP_CONTENT);
        }

        public LayoutParams(int width, int height) {
            this.width = width;
            this.height = height;
        }

        public LayoutParams(LayoutParams source) {
            this.width = source.width;
            this.height = source.height;
        }

        /** Writes the parameters as layout_* attributes; defaults are left out. */
        public void labWrite(Map<String, String> out) {
            out.put("android:layout_width", LabFormat.size(width));
            out.put("android:layout_height", LabFormat.size(height));
        }
    }

    public static class MarginLayoutParams extends LayoutParams {
        public int leftMargin;
        public int topMargin;
        public int rightMargin;
        public int bottomMargin;

        public MarginLayoutParams(Context c, AttributeSet attrs) {
            super(c, attrs);
            LabAttrs a = LabAttrs.of(attrs);
            if (a == null) return;
            float all = a.px("android:layout_margin", 0);
            float h = a.px("android:layout_marginHorizontal", all);
            float v = a.px("android:layout_marginVertical", all);
            leftMargin = Math.round(a.px("android:layout_marginStart", a.px("android:layout_marginLeft", h)));
            rightMargin = Math.round(a.px("android:layout_marginEnd", a.px("android:layout_marginRight", h)));
            topMargin = Math.round(a.px("android:layout_marginTop", v));
            bottomMargin = Math.round(a.px("android:layout_marginBottom", v));
        }

        public MarginLayoutParams(int width, int height) {
            super(width, height);
        }

        public MarginLayoutParams(MarginLayoutParams source) {
            super(source);
            setMargins(source.leftMargin, source.topMargin, source.rightMargin, source.bottomMargin);
        }

        public MarginLayoutParams(LayoutParams source) {
            super(source);
            if (source instanceof MarginLayoutParams) {
                MarginLayoutParams m = (MarginLayoutParams) source;
                setMargins(m.leftMargin, m.topMargin, m.rightMargin, m.bottomMargin);
            }
        }

        public void setMargins(int left, int top, int right, int bottom) {
            leftMargin = left;
            topMargin = top;
            rightMargin = right;
            bottomMargin = bottom;
        }

        public void setMarginStart(int start) { leftMargin = start; }
        public void setMarginEnd(int end) { rightMargin = end; }
        public int getMarginStart() { return leftMargin; }
        public int getMarginEnd() { return rightMargin; }

        @Override
        public void labWrite(Map<String, String> out) {
            super.labWrite(out);
            if (leftMargin != 0) out.put("android:layout_marginLeft", LabFormat.dp(leftMargin));
            if (topMargin != 0) out.put("android:layout_marginTop", LabFormat.dp(topMargin));
            if (rightMargin != 0) out.put("android:layout_marginRight", LabFormat.dp(rightMargin));
            if (bottomMargin != 0) out.put("android:layout_marginBottom", LabFormat.dp(bottomMargin));
        }
    }

    public ViewGroup() {
        super();
    }

    public ViewGroup(Context context) {
        super(context);
    }

    public ViewGroup(Context context, AttributeSet attrs) {
        super(context, attrs);
    }

    public ViewGroup(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    public ViewGroup(Context context, AttributeSet attrs, int defStyleAttr) {
        super(context, attrs, defStyleAttr);
    }

    public LayoutParams generateLayoutParams(AttributeSet attrs) {
        return new LayoutParams(getContext(), attrs);
    }

    protected LayoutParams generateLayoutParams(LayoutParams p) {
        return p;
    }

    protected LayoutParams generateDefaultLayoutParams() {
        return new LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT);
    }

    protected boolean checkLayoutParams(LayoutParams p) {
        return p != null;
    }

    public final List<View> labChildren() {
        return children;
    }

    /** Children on screen; pagers keep more than they show. */
    public List<View> labShownChildren() {
        return children;
    }

    public void addView(View child) {
        addView(child, -1);
    }

    public void addView(View child, int index) {
        if (child == null) throw new IllegalArgumentException("Cannot add a null child view to a ViewGroup");
        LayoutParams p = child.getLayoutParams();
        addView(child, index, p == null ? generateDefaultLayoutParams() : p);
    }

    public void addView(View child, int width, int height) {
        LayoutParams p = generateDefaultLayoutParams();
        p.width = width;
        p.height = height;
        addView(child, -1, p);
    }

    public void addView(View child, LayoutParams params) {
        addView(child, -1, params);
    }

    public void addView(View child, int index, LayoutParams params) {
        if (child == null) throw new IllegalArgumentException("Cannot add a null child view to a ViewGroup");
        if (child.getParent() != null) throw new IllegalStateException("The specified child already has a parent. You must call removeView() on the child's parent first.");
        labCheckThread();
        LayoutParams p = checkLayoutParams(params) ? params : generateLayoutParams(params);
        if (p != child.getLayoutParams()) child.setLayoutParams(p);
        children.add(index < 0 ? children.size() : index, child);
        child.labSetParent(this);
        labChildAdded(child);
        if (hierarchyListener != null) hierarchyListener.onChildViewAdded(this, child);
    }

    protected void labChildAdded(View child) {
    }

    protected void labChildRemoved(View child) {
    }

    public void removeView(View view) {
        int i = children.indexOf(view);
        if (i >= 0) removeViewAt(i);
    }

    public void removeViewAt(int index) {
        labCheckThread();
        View v = children.remove(index);
        v.labSetParent(null);
        labChildRemoved(v);
        v.labWindow(false, false);
        if (hierarchyListener != null) hierarchyListener.onChildViewRemoved(this, v);
    }

    public void removeViews(int start, int count) {
        for (int i = 0; i < count; i++) removeViewAt(start);
    }

    public void removeAllViews() {
        while (!children.isEmpty()) removeViewAt(children.size() - 1);
    }

    public int getChildCount() {
        return children.size();
    }

    public View getChildAt(int index) {
        return index < 0 || index >= children.size() ? null : children.get(index);
    }

    public int indexOfChild(View child) {
        return children.indexOf(child);
    }

    public void bringChildToFront(View child) {
        if (children.remove(child)) children.add(child);
    }

    public void setOnHierarchyChangeListener(OnHierarchyChangeListener listener) {
        hierarchyListener = listener;
    }

    public boolean onInterceptTouchEvent(MotionEvent ev) { return false; }
    @Override public void requestDisallowInterceptTouchEvent(boolean disallowIntercept) { LabTouch.keepChildren(disallowIntercept); }

    protected void measureChildren(int widthMeasureSpec, int heightMeasureSpec) {
        for (View c : children) if (c.getVisibility() != GONE) measureChild(c, widthMeasureSpec, heightMeasureSpec);
    }

    protected void measureChild(View child, int parentWidthMeasureSpec, int parentHeightMeasureSpec) {
        LayoutParams p = child.getLayoutParams();
        child.measure(getChildMeasureSpec(parentWidthMeasureSpec, labPadding(true), p.width), getChildMeasureSpec(parentHeightMeasureSpec, labPadding(false), p.height));
    }

    protected void measureChildWithMargins(View child, int parentWidthMeasureSpec, int widthUsed, int parentHeightMeasureSpec, int heightUsed) {
        MarginLayoutParams p = (MarginLayoutParams) child.getLayoutParams();
        child.measure(getChildMeasureSpec(parentWidthMeasureSpec, labPadding(true) + p.leftMargin + p.rightMargin + widthUsed, p.width),
            getChildMeasureSpec(parentHeightMeasureSpec, labPadding(false) + p.topMargin + p.bottomMargin + heightUsed, p.height));
    }

    public static int getChildMeasureSpec(int spec, int padding, int childDimension) {
        int mode = MeasureSpec.getMode(spec), size = Math.max(0, MeasureSpec.getSize(spec) - padding);
        if (childDimension >= 0) return MeasureSpec.makeMeasureSpec(childDimension, MeasureSpec.EXACTLY);
        if (mode == MeasureSpec.UNSPECIFIED) return MeasureSpec.makeMeasureSpec(size, MeasureSpec.UNSPECIFIED);
        return MeasureSpec.makeMeasureSpec(size, childDimension == LayoutParams.MATCH_PARENT ? mode : MeasureSpec.AT_MOST);
    }

    @Override
    public boolean labWindow(boolean on, boolean visible) {
        boolean ran = super.labWindow(on, visible);
        for (View c : new ArrayList<>(children)) ran |= c.labWindow(on, visible && getVisibility() == VISIBLE);
        return ran;
    }

    public void setClipChildren(boolean clipChildren) { }
    public boolean getClipChildren() { return true; }
    public boolean getClipToPadding() { return true; }
    public void setClipToPadding(boolean clipToPadding) { }
    public void setDescendantFocusability(int focusability) { }
    public void setLayoutTransition(LayoutTransition transition) { }

    @Override
    protected View labFind(int id) {
        if (getId() == id) return this;
        for (View c : children) {
            View v = c.labFind(id);
            if (v != null) return v;
        }
        return null;
    }

    @Override
    protected View labFindTag(Object t) {
        View self = super.labFindTag(t);
        if (self != null) return self;
        for (View c : children) {
            View v = c.labFindTag(t);
            if (v != null) return v;
        }
        return null;
    }

    @Override
    public boolean labLayout() {
        boolean changed = false;
        for (View c : new ArrayList<>(children)) changed |= c.labLayout();
        return changed;
    }

    /** Containers that place children one after another return true for that axis. */
    protected boolean labStacks(boolean horizontal) {
        return false;
    }

    @Override
    protected int labWrap(boolean horizontal) {
        int size = 0;
        for (View c : children) {
            if (c.getVisibility() == GONE) continue;
            LayoutParams p = c.getLayoutParams();
            int fixed = p == null ? -2 : horizontal ? p.width : p.height;
            int s = fixed > 0 ? fixed : c.labWrap(horizontal);
            if (p instanceof MarginLayoutParams) {
                MarginLayoutParams m = (MarginLayoutParams) p;
                s += horizontal ? m.leftMargin + m.rightMargin : m.topMargin + m.bottomMargin;
            }
            size = labStacks(horizontal) ? size + s : Math.max(size, s);
        }
        return Math.max(super.labWrap(horizontal), size + labPadding(horizontal));
    }
}
