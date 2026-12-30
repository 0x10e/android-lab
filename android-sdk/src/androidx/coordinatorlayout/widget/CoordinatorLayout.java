package androidx.coordinatorlayout.widget;

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;

public class CoordinatorLayout extends FrameLayout {
    public abstract static class Behavior<V extends View> {
        public Behavior() { }
        public Behavior(Context context, AttributeSet attrs) { }
    }

    public static class LayoutParams extends FrameLayout.LayoutParams {
        private Behavior<?> behavior;

        public LayoutParams(Context c, AttributeSet attrs) { super(c, attrs); }
        public LayoutParams(int width, int height) { super(width, height); }
        public LayoutParams(ViewGroup.LayoutParams source) { super(source); }
        public void setBehavior(Behavior<?> behavior) { this.behavior = behavior; }
        public Behavior<?> getBehavior() { return behavior; }
    }

    public CoordinatorLayout(Context context) { super(context); }
    public CoordinatorLayout(Context context, AttributeSet attrs) { super(context, attrs); }
    public CoordinatorLayout(Context context, AttributeSet attrs, int defStyleAttr) { super(context, attrs); }

    @Override public LayoutParams generateLayoutParams(AttributeSet attrs) { return new LayoutParams(getContext(), attrs); }
    @Override protected ViewGroup.LayoutParams generateLayoutParams(ViewGroup.LayoutParams p) { return new LayoutParams(p); }
    @Override protected LayoutParams generateDefaultLayoutParams() { return new LayoutParams(-2, -2); }
    @Override protected boolean checkLayoutParams(ViewGroup.LayoutParams p) { return p instanceof LayoutParams; }
}
