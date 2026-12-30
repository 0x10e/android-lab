package com.google.android.material.navigation;

import android.content.Context;
import android.content.res.ColorStateList;
import android.util.AttributeSet;
import android.view.LayoutInflater;
import android.view.Menu;
import android.view.MenuItem;
import android.view.View;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import com.lab.LabAttrs;
import com.lab.LabFormat;
import com.lab.LabMenu;
import com.lab.LabRuntime;

import java.util.Map;

public class NavigationView extends FrameLayout {
    public interface OnNavigationItemSelectedListener {
        boolean onNavigationItemSelected(MenuItem item);
    }

    private final LabMenu menu;
    private final LinearLayout headers;
    private OnNavigationItemSelectedListener listener;

    public NavigationView(Context context) { this(context, null); }

    public NavigationView(Context context, AttributeSet attrs) {
        super(context, attrs);
        menu = new LabMenu(context);
        headers = new LinearLayout(context);
        headers.setOrientation(LinearLayout.VERTICAL);
        addView(headers, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT));
        LabAttrs a = LabAttrs.of(attrs);
        if (a == null) return;
        if (a.has("app:menu")) inflateMenu(LabRuntime.res.idOf(a.get("app:menu"), 0));
        if (a.has("app:headerLayout")) inflateHeaderView(LabRuntime.res.idOf(a.get("app:headerLayout"), 0));
    }

    public NavigationView(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }

    public void inflateMenu(int resId) { menu.inflate(resId); }
    public Menu getMenu() { return menu; }

    public View inflateHeaderView(int res) {
        View v = LayoutInflater.from(getContext()).inflate(res, headers, false);
        headers.addView(v);
        return v;
    }

    public void addHeaderView(View view) { headers.addView(view); }
    public void removeHeaderView(View view) { headers.removeView(view); }
    public int getHeaderCount() { return headers.getChildCount(); }
    public View getHeaderView(int index) { return headers.getChildAt(index); }
    public void setNavigationItemSelectedListener(OnNavigationItemSelectedListener listener) { this.listener = listener; }

    private void check(LabMenu m, MenuItem it) {
        for (int i = 0; i < m.size(); i++) {
            MenuItem x = m.getItem(i);
            x.setChecked(x == it);
            if (x.hasSubMenu()) check((LabMenu) x.getSubMenu(), it);
        }
    }

    public void setCheckedItem(int id) {
        MenuItem it = menu.findItem(id);
        if (it != null) setCheckedItem(it);
    }

    public void setCheckedItem(MenuItem it) { check(menu, it); }

    private static MenuItem checkedIn(LabMenu m) {
        for (int i = 0; i < m.size(); i++) {
            MenuItem x = m.getItem(i);
            MenuItem in = x.hasSubMenu() ? checkedIn((LabMenu) x.getSubMenu()) : null;
            if (x.isChecked()) return x;
            if (in != null) return in;
        }
        return null;
    }

    public MenuItem getCheckedItem() { return checkedIn(menu); }
    public void setItemIconTintList(ColorStateList tint) { labAttr("app:itemIconTint", tint == null ? "" : LabFormat.color(tint.getDefaultColor())); }
    public void setItemTextColor(ColorStateList color) { labAttr("app:itemTextColor", color == null ? null : LabFormat.color(color.getDefaultColor())); }

    @Override public void labExtra(Map<String, Object> out) { out.put("menu", menu.labJson()); }

    @Override
    public boolean labEvent(String type, Map<String, Object> e) {
        if (!type.equals("navItem")) return super.labEvent(type, e);
        MenuItem it = menu.findItem(com.lab.LabJson.integer(e.get("id"), 0));
        if (it == null || !it.isEnabled()) return true;
        // The listener decides whether the entry stays marked.
        if (listener != null && listener.onNavigationItemSelected(it) && it.isCheckable()) check(menu, it);
        return true;
    }

    @Override
    public Object labSaveState() {
        MenuItem it = getCheckedItem();
        return it == null ? null : it.getItemId();
    }

    @Override public void labRestoreState(Object state) { if (state instanceof Integer) setCheckedItem((Integer) state); }
}
