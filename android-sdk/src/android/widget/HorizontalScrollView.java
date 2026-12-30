package android.widget;

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;
import android.view.ViewGroup;

public class HorizontalScrollView extends FrameLayout {
    public HorizontalScrollView() { super(); }
    public HorizontalScrollView(Context context) { super(context); }
    public HorizontalScrollView(Context context, AttributeSet attrs) { super(context, attrs); }
    public HorizontalScrollView(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }
    public HorizontalScrollView(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    @Override
    public void addView(View child, int index, ViewGroup.LayoutParams params) {
        if (getChildCount() > 0) throw new IllegalStateException("HorizontalScrollView can host only one direct child");
        super.addView(child, index, params);
    }

    public void setFillViewport(boolean fillViewport) { labAttr("android:fillViewport", String.valueOf(fillViewport)); }
    public boolean fullScroll(int direction) { return true; }
    public final void smoothScrollTo(int x, int y) { scrollTo(x, y); }
}
