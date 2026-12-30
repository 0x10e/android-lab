package com.google.android.material.tabs;

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;
import com.lab.LabAttrs;

/** Only a description inside a layout file; the TabLayout turns it into a tab. */
public class TabItem extends View {
    final CharSequence text;
    final String icon;

    public TabItem(Context context) { this(context, null); }

    public TabItem(Context context, AttributeSet attrs) {
        super(context, attrs);
        LabAttrs a = LabAttrs.of(attrs);
        text = a == null ? null : a.get("android:text");
        icon = a == null ? null : a.get("android:icon");
    }
}
