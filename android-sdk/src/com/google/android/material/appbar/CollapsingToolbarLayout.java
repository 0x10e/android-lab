package com.google.android.material.appbar;

import android.content.Context;
import android.util.AttributeSet;
import android.widget.FrameLayout;

/** Drawn expanded; it does not collapse on the virtual phone. */
public class CollapsingToolbarLayout extends FrameLayout {
    public CollapsingToolbarLayout(Context context) { super(context); }
    public CollapsingToolbarLayout(Context context, AttributeSet attrs) { super(context, attrs); }

    public void setTitle(CharSequence title) { labAttr("app:title", title == null ? null : title.toString()); }
    public void setTitleEnabled(boolean enabled) { }
    public void setExpandedTitleColor(int color) { }
    public void setCollapsedTitleTextColor(int color) { }
}
