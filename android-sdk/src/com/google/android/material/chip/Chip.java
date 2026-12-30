package com.google.android.material.chip;

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;
import android.widget.CheckBox;
import com.lab.LabAttrs;

public class Chip extends CheckBox {
    private boolean checkable;
    private View.OnClickListener close;

    public Chip(Context context) { this(context, null); }

    public Chip(Context context, AttributeSet attrs) {
        super(context, attrs);
        LabAttrs a = LabAttrs.of(attrs);
        checkable = a != null && (a.bool("android:checkable", false) || a.has("style") && a.get("style").matches(".*(Choice|Filter|Entry).*"));
    }

    public void setCheckable(boolean checkable) { this.checkable = checkable; labAttr("android:checkable", String.valueOf(checkable)); }
    public boolean isCheckable() { return checkable; }
    @Override public void toggle() { if (checkable) super.toggle(); }
    public void setOnCloseIconClickListener(View.OnClickListener listener) { close = listener; }
    public void setCloseIconVisible(boolean visible) { labAttr("app:closeIconEnabled", String.valueOf(visible)); }
    public void setChipIconResource(int id) { labAttr("app:chipIcon", com.lab.LabRuntime.res.ref(id)); }
    public void setChipIcon(android.graphics.drawable.Drawable icon) { labAttr("app:chipIcon", icon == null ? null : icon.labXml()); }
    public boolean performCloseIconClick() { if (close == null) return false; close.onClick(this); return true; }

    @Override
    public boolean labEvent(String type, java.util.Map<String, Object> e) {
        if (!type.equals("chipClose")) return super.labEvent(type, e);
        performCloseIconClick();
        return true;
    }
}
