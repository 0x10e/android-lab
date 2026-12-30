package com.google.android.material.bottomnavigation;

import android.content.Context;
import android.util.AttributeSet;
import com.google.android.material.navigation.NavigationBarView;

public class BottomNavigationView extends NavigationBarView {
    /** @deprecated use NavigationBarView.OnItemSelectedListener */
    @Deprecated
    public interface OnNavigationItemSelectedListener extends OnItemSelectedListener {
    }

    /** @deprecated use NavigationBarView.OnItemReselectedListener */
    @Deprecated
    public interface OnNavigationItemReselectedListener extends OnItemReselectedListener {
    }

    public BottomNavigationView(Context context) { this(context, null); }
    public BottomNavigationView(Context context, AttributeSet attrs) { super(context, attrs); }
    public BottomNavigationView(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }

    @Override public int getMaxItemCount() { return 5; }
    @Deprecated public void setOnNavigationItemSelectedListener(OnNavigationItemSelectedListener listener) { setOnItemSelectedListener(listener); }
    @Deprecated public void setOnNavigationItemReselectedListener(OnNavigationItemReselectedListener listener) { setOnItemReselectedListener(listener); }
    public void setItemHorizontalTranslationEnabled(boolean enabled) { }
}
