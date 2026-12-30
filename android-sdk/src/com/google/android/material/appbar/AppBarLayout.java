package com.google.android.material.appbar;

import android.content.Context;
import android.util.AttributeSet;
import android.view.ViewGroup;
import android.widget.LinearLayout;

public class AppBarLayout extends LinearLayout {
    public interface OnOffsetChangedListener {
        void onOffsetChanged(AppBarLayout appBarLayout, int verticalOffset);
    }

    public AppBarLayout(Context context) { this(context, null); }

    public AppBarLayout(Context context, AttributeSet attrs) {
        super(context, attrs);
        setOrientation(VERTICAL);
    }

    @Override protected LayoutParams generateDefaultLayoutParams() { return new LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT); }
    public void setExpanded(boolean expanded) { }
    public void setExpanded(boolean expanded, boolean animate) { }
    public void addOnOffsetChangedListener(OnOffsetChangedListener listener) { }
    public void removeOnOffsetChangedListener(OnOffsetChangedListener listener) { }
}
