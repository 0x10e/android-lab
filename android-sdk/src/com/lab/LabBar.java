package com.lab;

import androidx.appcompat.widget.Toolbar;

/** State of an activity's action bar, shared by both ActionBar classes. */
public final class LabBar {
    public CharSequence title;
    public CharSequence subtitle;
    public String background;
    public boolean hidden;
    public boolean up;
    public boolean hideTitle;
    /** Icon instead of the back arrow, for example the menu icon of a drawer. */
    public String homeIcon;
    /** The Toolbar given to setSupportActionBar(), if any. */
    public Toolbar toolbar;

    public void setTitle(CharSequence t) {
        title = t;
        if (toolbar != null) toolbar.setTitle(t);
    }

    public void setSubtitle(CharSequence t) {
        subtitle = t;
        if (toolbar != null) toolbar.setSubtitle(t);
    }
}
