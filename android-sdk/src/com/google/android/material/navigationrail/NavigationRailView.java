package com.google.android.material.navigationrail;

import android.content.Context;
import android.util.AttributeSet;
import com.google.android.material.navigation.NavigationBarView;

public class NavigationRailView extends NavigationBarView {
    public NavigationRailView(Context context) { this(context, null); }
    public NavigationRailView(Context context, AttributeSet attrs) { super(context, attrs); }

    @Override public int getMaxItemCount() { return 7; }
}
