package android.widget;

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;
import android.view.ViewGroup;

public class ScrollView extends FrameLayout {
    public ScrollView() { super(); }
    public ScrollView(Context context) { super(context); }
    public ScrollView(Context context, AttributeSet attrs) { super(context, attrs); }
    public ScrollView(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }
    public ScrollView(Context context, AttributeSet attrs, int defStyleAttr) { super(context, attrs); }

    @Override
    public void addView(View child, int index, ViewGroup.LayoutParams params) {
        if (getChildCount() > 0) throw new IllegalStateException("ScrollView can host only one direct child");
        super.addView(child, index, params);
    }

    public void setFillViewport(boolean fillViewport) { labAttr("android:fillViewport", String.valueOf(fillViewport)); }
    public boolean fullScroll(int direction) { return true; }
    public final void smoothScrollTo(int x, int y) { scrollTo(x, y); }
}
