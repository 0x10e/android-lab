package com.google.android.material.navigation;

import android.content.Context;
import android.content.res.ColorStateList;
import android.os.Bundle;
import android.util.AttributeSet;
import android.view.Menu;
import android.view.MenuItem;
import android.widget.FrameLayout;
import com.google.android.material.badge.BadgeDrawable;
import com.lab.LabAttrs;
import com.lab.LabFormat;
import com.lab.LabMenu;
import com.lab.LabRuntime;

import java.util.HashMap;
import java.util.Map;

public abstract class NavigationBarView extends FrameLayout {
    public static final int LABEL_VISIBILITY_AUTO = -1;
    public static final int LABEL_VISIBILITY_SELECTED = 0;
    public static final int LABEL_VISIBILITY_LABELED = 1;
    public static final int LABEL_VISIBILITY_UNLABELED = 2;

    public interface OnItemSelectedListener {
        boolean onNavigationItemSelected(MenuItem item);
    }

    public interface OnItemReselectedListener {
        void onNavigationItemReselected(MenuItem item);
    }

    private final LabMenu menu;
    private final Map<Integer, BadgeDrawable> badges = new HashMap<>();
    private OnItemSelectedListener selected;
    private OnItemReselectedListener reselected;
    private int current;

    public NavigationBarView(Context context, AttributeSet attrs) {
        super(context, attrs);
        menu = new LabMenu(context);
        LabAttrs a = LabAttrs.of(attrs);
        if (a != null && a.has("app:menu")) inflateMenu(LabRuntime.res.idOf(a.get("app:menu"), 0));
    }

    public void inflateMenu(int resId) {
        menu.inflate(resId);
        if (menu.size() > getMaxItemCount()) throw new IllegalArgumentException("Maximum number of items supported by " + getClass().getSimpleName() + " is " + getMaxItemCount() + ". Limit can be checked with " + getClass().getSimpleName() + "#getMaxItemCount()");
    }

    public abstract int getMaxItemCount();
    public Menu getMenu() { return menu; }

    /** The first visible item is selected until the app or the user picks one. */
    public int getSelectedItemId() {
        if (menu.findItem(current) != null) return current;
        for (int i = 0; i < menu.size(); i++) if (menu.getItem(i).isVisible()) return menu.getItem(i).getItemId();
        return 0;
    }

    public void setSelectedItemId(int itemId) {
        MenuItem it = menu.findItem(itemId);
        if (it != null) pick(it);
    }

    private void pick(MenuItem it) {
        if (reselected != null && it.getItemId() == getSelectedItemId()) {
            reselected.onNavigationItemReselected(it);
            return;
        }
        if (selected != null && !selected.onNavigationItemSelected(it)) return;
        check(it);
    }

    private void check(MenuItem it) {
        current = it.getItemId();
        for (int i = 0; i < menu.size(); i++) menu.getItem(i).setChecked(menu.getItem(i) == it);
    }

    public void setOnItemSelectedListener(OnItemSelectedListener listener) { selected = listener; }
    public void setOnItemReselectedListener(OnItemReselectedListener listener) { reselected = listener; }

    public BadgeDrawable getOrCreateBadge(int menuItemId) { return badges.computeIfAbsent(menuItemId, k -> BadgeDrawable.create(getContext())); }
    public BadgeDrawable getBadge(int menuItemId) { return badges.get(menuItemId); }
    public void removeBadge(int menuItemId) { badges.remove(menuItemId); }

    public void setLabelVisibilityMode(int mode) { labAttr("app:labelVisibilityMode", mode == 0 ? "selected" : mode == 1 ? "labeled" : mode == 2 ? "unlabeled" : "auto"); }
    public void setItemIconTintList(ColorStateList tint) { labAttr("app:itemIconTint", tint == null ? null : LabFormat.color(tint.getDefaultColor())); }
    public void setItemTextColor(ColorStateList color) { labAttr("app:itemTextColor", color == null ? null : LabFormat.color(color.getDefaultColor())); }

    @Override
    public void labExtra(Map<String, Object> out) {
        java.util.List<Object> items = menu.labJson();
        for (Object o : items) {
            @SuppressWarnings("unchecked") Map<String, Object> m = (Map<String, Object>) o;
            BadgeDrawable b = badges.get(m.get("id"));
            if (b == null || b.labText() == null) continue;
            m.put("badge", b.labText());
            if (b.labColor() != null) m.put("badgeColor", b.labColor());
        }
        out.put("menu", items);
        out.put("selected", getSelectedItemId());
    }

    @Override
    public boolean labEvent(String type, Map<String, Object> e) {
        if (!type.equals("navItem")) return super.labEvent(type, e);
        MenuItem it = menu.findItem(com.lab.LabJson.integer(e.get("id"), 0));
        if (it != null && it.isEnabled() && it.isVisible()) pick(it);
        return true;
    }

    @Override protected int labWrap(boolean horizontal) { return horizontal ? super.labWrap(true) : Math.round(56 * LabFormat.DENSITY); }
    @Override public Object labSaveState() { return getSelectedItemId(); }

    @Override
    public void labRestoreState(Object state) {
        // Without a call to the listener, like the real view.
        MenuItem it = state instanceof Integer ? menu.findItem((Integer) state) : null;
        if (it != null) check(it);
    }
}
