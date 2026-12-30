package com.lab;

import android.app.Dialog;
import android.content.Context;
import android.content.Intent;
import android.graphics.drawable.Drawable;
import android.view.ContextMenu;
import android.view.MenuItem;
import android.view.SubMenu;
import android.view.View;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** Options, popup and context menus. */
public final class LabMenu implements SubMenu, ContextMenu {
    private final Context context;
    final List<Item> items = new ArrayList<>();
    CharSequence header;
    private Item owner;
    private ContextMenu.ContextMenuInfo info;
    private static int serials;

    public LabMenu(Context context) {
        this.context = context;
    }

    public final class Item implements MenuItem {
        private final int id;
        private final int group;
        private final int order;
        private final int serial = ++serials;
        private CharSequence title;
        private boolean visible = true;
        private boolean enabled = true;
        private boolean checkable;
        private boolean checked;
        private boolean exclusive;
        private Intent intent;
        private OnMenuItemClickListener listener;
        private View actionView;
        String icon;
        String showAsAction = "never";
        LabMenu sub;

        Item(int group, int id, int order, CharSequence title) {
            this.group = group;
            this.id = id;
            this.order = order;
            this.title = title;
        }

        /** menu.add("...") leaves the id 0; the screen needs one that tells the items apart. */
        int screenId() {
            return id != 0 ? id : -serial;
        }

        /** Listener first, then the intent; false leaves the click to the activity. */
        public boolean labClick() {
            if (listener != null && listener.onMenuItemClick(this)) return true;
            if (intent != null) {
                context.startActivity(intent);
                return true;
            }
            return false;
        }

        @Override public int getItemId() { return id; }
        @Override public int getGroupId() { return group; }
        @Override public int getOrder() { return order; }
        @Override public MenuItem setTitle(CharSequence t) { title = t; return this; }
        @Override public MenuItem setTitle(int resId) { return setTitle(context.getString(resId)); }
        @Override public CharSequence getTitle() { return title; }
        @Override public MenuItem setTitleCondensed(CharSequence t) { return this; }
        @Override public CharSequence getTitleCondensed() { return title; }
        @Override public MenuItem setIcon(int resId) { icon = resId == 0 ? null : LabRuntime.res.ref(resId); return this; }
        @Override public MenuItem setIcon(Drawable d) { icon = d == null ? null : d.labXml(); return this; }
        @Override public Drawable getIcon() { return icon == null ? null : new Drawable.Named(icon); }
        @Override public MenuItem setIntent(Intent i) { intent = i; return this; }
        @Override public Intent getIntent() { return intent; }
        @Override public MenuItem setCheckable(boolean on) { checkable = on; return this; }
        @Override public boolean isCheckable() { return checkable; }
        @Override public MenuItem setChecked(boolean on) {
            if (on && exclusive) for (Item i : items) if (i.group == group) i.checked = false;
            checked = on;
            return this;
        }
        @Override public boolean isChecked() { return checked; }
        @Override public MenuItem setVisible(boolean on) { visible = on; return this; }
        @Override public boolean isVisible() { return visible; }
        @Override public MenuItem setEnabled(boolean on) { enabled = on; return this; }
        @Override public boolean isEnabled() { return enabled; }
        @Override public boolean hasSubMenu() { return sub != null; }
        @Override public SubMenu getSubMenu() { return sub; }
        @Override public MenuItem setOnMenuItemClickListener(OnMenuItemClickListener l) { listener = l; return this; }
        @Override public void setShowAsAction(int f) {
            showAsAction = (f & 2) != 0 ? "always" : (f & 1) != 0 ? "ifRoom" : "never";
            if ((f & 4) != 0) showAsAction += "|withText";
        }
        @Override public MenuItem setShowAsActionFlags(int f) { setShowAsAction(f); return this; }
        @Override public MenuItem setActionView(View v) { actionView = v; return this; }
        @Override public View getActionView() { return actionView; }
        @Override public ContextMenu.ContextMenuInfo getMenuInfo() { return info; }
        @Override public String toString() { return title == null ? "" : title.toString(); }
    }

    /** Adds the items of an R.menu resource. */
    public void inflate(int menuRes) {
        fill(LabJson.list(LabRuntime.res.require("menu", menuRes, "Resource ID").value));
    }

    private void fill(List<Object> list) {
        for (Object o : list) {
            Map<String, Object> m = LabJson.map(o);
            Item it = item(LabJson.integer(m.get("group"), 0), LabJson.integer(m.get("id"), 0), LabJson.integer(m.get("order"), 0), LabRuntime.res.resolve(LabJson.str(m.get("title"))));
            String icon = LabJson.str(m.get("icon"));
            it.icon = icon.isEmpty() ? null : icon;
            if (!LabJson.str(m.get("showAsAction")).isEmpty()) it.showAsAction = LabJson.str(m.get("showAsAction"));
            it.enabled = !"false".equals(LabJson.str(m.get("enabled")));
            it.visible = !"false".equals(LabJson.str(m.get("visible")));
            it.checkable = "true".equals(LabJson.str(m.get("checkable")));
            it.checked = "true".equals(LabJson.str(m.get("checked")));
            it.exclusive = "true".equals(LabJson.str(m.get("exclusive")));
            if (m.get("items") instanceof List) {
                it.sub = new LabMenu(context);
                it.sub.owner = it;
                it.sub.fill(LabJson.list(m.get("items")));
            }
        }
    }

    private Item item(int group, int id, int order, CharSequence title) {
        Item it = new Item(group, id, order, title);
        int at = items.size();
        while (at > 0 && items.get(at - 1).order > order) at--;
        items.add(at, it);
        return it;
    }

    /** The visible items as the screen shows them. */
    public List<Object> labJson() {
        List<Object> out = new ArrayList<>();
        for (Item it : items) {
            if (!it.visible) continue;
            Map<String, Object> m = new java.util.LinkedHashMap<>();
            m.put("id", it.screenId());
            m.put("idName", LabRuntime.res.idName(it.id));
            m.put("title", it.toString());
            m.put("icon", it.icon);
            m.put("showAsAction", it.showAsAction);
            m.put("enabled", it.enabled);
            m.put("checkable", it.checkable);
            m.put("checked", it.checked);
            m.put("group", it.group);
            m.put("items", it.sub == null ? new ArrayList<>() : it.sub.labJson());
            out.add(m);
        }
        return out;
    }

    /** Finds a visible item by its screen id, also in submenus. */
    Item find(int id) {
        for (Item it : items) {
            if (it.screenId() == id && it.visible) return it;
            Item s = it.sub == null ? null : it.sub.find(id);
            if (s != null) return s;
        }
        return null;
    }

    /** Shows the menu as a list dialog (popup and context menus). */
    public Dialog show(Context c, CharSequence title, MenuItem.OnMenuItemClickListener l) {
        final Dialog d = new Dialog(c);
        final List<Item> visible = new ArrayList<>();
        LabAlert al = new LabAlert();
        for (Item it : items) {
            if (!it.visible) continue;
            visible.add(it);
            al.items.add(it.toString());
        }
        al.itemListener = (di, which) -> {
            Item it = visible.get(which);
            if (!it.enabled || it.labClick()) return;
            if (l != null && l.onMenuItemClick(it)) return;
            if (it.sub != null) it.sub.show(c, it.title, l);
        };
        d.labAlert = al;
        if (title != null) d.setTitle(title);
        d.show();
        return d;
    }

    @Override public MenuItem add(CharSequence t) { return item(0, 0, 0, t); }
    @Override public MenuItem add(int resId) { return add(context.getString(resId)); }
    @Override public MenuItem add(int g, int id, int o, CharSequence t) { return item(g, id, o, t); }
    @Override public MenuItem add(int g, int id, int o, int resId) { return item(g, id, o, context.getString(resId)); }
    @Override public SubMenu addSubMenu(CharSequence t) { return addSubMenu(0, 0, 0, t); }
    @Override public SubMenu addSubMenu(int resId) { return addSubMenu(context.getString(resId)); }
    @Override public SubMenu addSubMenu(int g, int id, int o, int resId) { return addSubMenu(g, id, o, context.getString(resId)); }
    @Override public SubMenu addSubMenu(int g, int id, int o, CharSequence t) {
        Item it = item(g, id, o, t);
        it.sub = new LabMenu(context);
        it.sub.owner = it;
        return it.sub;
    }
    @Override public void removeItem(int id) { items.removeIf(i -> i.id == id); }
    @Override public void removeGroup(int g) { items.removeIf(i -> i.group == g); }
    @Override public void clear() { items.clear(); }
    @Override public void setGroupVisible(int g, boolean on) { for (Item i : items) if (i.group == g) i.visible = on; }
    @Override public void setGroupEnabled(int g, boolean on) { for (Item i : items) if (i.group == g) i.enabled = on; }
    @Override public void setGroupCheckable(int g, boolean on, boolean exclusive) { for (Item i : items) if (i.group == g) { i.checkable = on; i.exclusive = on && exclusive; } }
    @Override public boolean hasVisibleItems() { for (Item i : items) if (i.visible) return true; return false; }
    @Override public MenuItem findItem(int id) {
        for (Item i : items) {
            if (i.id == id) return i;
            MenuItem s = i.sub == null ? null : i.sub.findItem(id);
            if (s != null) return s;
        }
        return null;
    }
    @Override public int size() { return items.size(); }
    @Override public MenuItem getItem(int index) { return items.get(index); }
    @Override public MenuItem getItem() { return owner; }
    @Override public LabMenu setHeaderTitle(CharSequence t) { header = t; return this; }
    @Override public LabMenu setHeaderTitle(int resId) { return setHeaderTitle(context.getString(resId)); }
    @Override public LabMenu setHeaderIcon(int resId) { return this; }
    @Override public SubMenu setIcon(int resId) { if (owner != null) owner.setIcon(resId); return this; }
    public CharSequence header() { return header; }
    public void labInfo(ContextMenu.ContextMenuInfo i) { info = i; }
}
