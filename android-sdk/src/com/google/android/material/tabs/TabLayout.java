package com.google.android.material.tabs;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.drawable.Drawable;
import android.util.AttributeSet;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.HorizontalScrollView;
import android.widget.FrameLayout;
import androidx.viewpager.widget.PagerAdapter;
import androidx.viewpager.widget.ViewPager;
import com.google.android.material.badge.BadgeDrawable;
import com.lab.LabAttrs;
import com.lab.LabFormat;
import com.lab.LabJson;
import com.lab.LabRuntime;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class TabLayout extends FrameLayout {
    public static final int MODE_SCROLLABLE = 0;
    public static final int MODE_FIXED = 1;
    public static final int MODE_AUTO = 2;
    public static final int GRAVITY_FILL = 0;
    public static final int GRAVITY_CENTER = 1;
    public static final int GRAVITY_START = 2;

    public interface BaseOnTabSelectedListener<T extends Tab> {
        void onTabSelected(T tab);
        void onTabUnselected(T tab);
        void onTabReselected(T tab);
    }

    public interface OnTabSelectedListener extends BaseOnTabSelectedListener<Tab> {
    }

    public static class Tab {
        public static final int INVALID_POSITION = -1;

        public TabLayout parent;
        private CharSequence text;
        private String icon;
        private Object tag;
        private View custom;
        private BadgeDrawable badge;
        private int id = View.NO_ID;

        public int getPosition() { return parent == null ? INVALID_POSITION : parent.tabs.indexOf(this); }
        public CharSequence getText() { return text; }
        public Tab setText(CharSequence text) { this.text = text; LabRuntime.wake(); return this; }
        public Tab setText(int resId) { return setText(LabRuntime.application().getText(resId)); }
        public Drawable getIcon() { return Drawable.labParse(icon); }
        public Tab setIcon(Drawable icon) { this.icon = icon == null ? null : icon.labXml(); return this; }
        public Tab setIcon(int resId) { icon = resId == 0 ? null : LabRuntime.res.ref(resId); return this; }
        public Object getTag() { return tag; }
        public Tab setTag(Object tag) { this.tag = tag; return this; }
        public int getId() { return id; }
        public Tab setId(int id) { this.id = id; return this; }
        public View getCustomView() { return custom; }
        public Tab setCustomView(View view) { custom = view; return this; }
        public Tab setCustomView(int resId) { return setCustomView(LayoutInflater.from(parent.getContext()).inflate(resId, parent, false)); }
        public Tab setContentDescription(CharSequence contentDesc) { return this; }
        public BadgeDrawable getOrCreateBadge() { if (badge == null) badge = BadgeDrawable.create(null); return badge; }
        public BadgeDrawable getBadge() { return badge; }
        public void removeBadge() { badge = null; }
        public boolean isSelected() { return parent != null && parent.selected == this; }

        public void select() {
            if (parent == null) throw new IllegalArgumentException("Tab not attached to a TabLayout");
            parent.selectTab(this);
        }
    }

    private final List<Tab> tabs = new ArrayList<>();
    private final List<BaseOnTabSelectedListener<Tab>> listeners = new ArrayList<>();
    private BaseOnTabSelectedListener<Tab> single;
    private Tab selected;
    private ViewPager pager;
    private OnTabSelectedListener pagerTabs;
    private final ViewPager.OnPageChangeListener pagerPages = new ViewPager.SimpleOnPageChangeListener() {
        @Override public void onPageSelected(int position) { selectTab(getTabAt(position)); }
    };

    public TabLayout(Context context) { this(context, null); }
    public TabLayout(Context context, AttributeSet attrs) { super(context, attrs); }
    public TabLayout(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }

    @Override
    public void addView(View child, int index, ViewGroup.LayoutParams params) {
        if (!(child instanceof TabItem)) throw new IllegalArgumentException("Only TabItem instances can be added to TabLayout");
        TabItem i = (TabItem) child;
        Tab t = newTab();
        t.text = i.text;
        t.icon = i.icon;
        t.id = i.getId();
        addTab(t);
    }

    public Tab newTab() {
        Tab t = new Tab();
        t.parent = this;
        return t;
    }

    public void addTab(Tab tab) { addTab(tab, tabs.isEmpty()); }
    public void addTab(Tab tab, int position) { addTab(tab, position, tabs.isEmpty()); }
    public void addTab(Tab tab, boolean setSelected) { addTab(tab, tabs.size(), setSelected); }

    public void addTab(Tab tab, int position, boolean setSelected) {
        if (tab.parent != this) throw new IllegalArgumentException("Tab belongs to a different TabLayout.");
        labCheckThread();
        tabs.add(position, tab);
        if (setSelected) tab.select();
    }

    public int getTabCount() { return tabs.size(); }
    public Tab getTabAt(int index) { return index < 0 || index >= tabs.size() ? null : tabs.get(index); }
    public int getSelectedTabPosition() { return tabs.indexOf(selected); }
    public void removeTab(Tab tab) { removeTabAt(tab.getPosition()); }

    public void removeTabAt(int position) {
        Tab t = tabs.remove(position);
        t.parent = null;
        if (t == selected) {
            selected = null;
            if (!tabs.isEmpty()) selectTab(tabs.get(Math.max(0, position - 1)));
        }
    }

    public void removeAllTabs() {
        for (Tab t : tabs) t.parent = null;
        tabs.clear();
        selected = null;
    }

    private List<BaseOnTabSelectedListener<Tab>> all() {
        List<BaseOnTabSelectedListener<Tab>> l = new ArrayList<>(listeners);
        if (single != null) l.add(single);
        return l;
    }

    public void selectTab(Tab tab) {
        if (tab == selected) {
            if (tab != null) for (BaseOnTabSelectedListener<Tab> l : all()) l.onTabReselected(tab);
            return;
        }
        Tab old = selected;
        selected = tab;
        LabRuntime.wake();
        if (old != null && old.parent != null) for (BaseOnTabSelectedListener<Tab> l : all()) l.onTabUnselected(old);
        if (tab != null) for (BaseOnTabSelectedListener<Tab> l : all()) l.onTabSelected(tab);
    }

    public void selectTab(Tab tab, boolean updateIndicator) { selectTab(tab); }
    public void setScrollPosition(int position, float positionOffset, boolean updateSelectedTabView) { }

    public void addOnTabSelectedListener(OnTabSelectedListener listener) { if (!listeners.contains(listener)) listeners.add(listener); }
    public void removeOnTabSelectedListener(OnTabSelectedListener listener) { listeners.remove(listener); }
    public void clearOnTabSelectedListeners() { listeners.clear(); }
    @Deprecated public void setOnTabSelectedListener(OnTabSelectedListener listener) { single = listener; }

    public void setTabMode(int mode) { labAttr("app:tabMode", mode == MODE_SCROLLABLE ? "scrollable" : mode == MODE_FIXED ? "fixed" : "auto"); }
    public int getTabMode() { return "scrollable".equals(labSnapshot().get("app:tabMode")) ? MODE_SCROLLABLE : MODE_FIXED; }
    public void setTabGravity(int gravity) { labAttr("app:tabGravity", gravity == GRAVITY_CENTER ? "center" : gravity == GRAVITY_START ? "start" : "fill"); }
    public void setSelectedTabIndicatorColor(int color) { labAttr("app:tabIndicatorColor", LabFormat.color(color)); }
    public void setTabTextColors(int normalColor, int selectedColor) { labAttr("app:tabTextColor", LabFormat.color(normalColor)); labAttr("app:tabSelectedTextColor", LabFormat.color(selectedColor)); }
    public void setTabTextColors(ColorStateList textColor) { if (textColor != null) setTabTextColors(textColor.getDefaultColor(), textColor.getDefaultColor()); }
    public void setTabIconTint(ColorStateList iconTint) { }
    public void setInlineLabel(boolean inline) { }

    /** Tabs named by PagerAdapter.getPageTitle(). */
    public void setupWithViewPager(ViewPager viewPager) {
        if (pager != null) {
            pager.removeOnPageChangeListener(pagerPages);
            listeners.remove(pagerTabs);
        }
        pager = viewPager;
        if (pager == null) return;
        PagerAdapter a = pager.getAdapter();
        removeAllTabs();
        for (int i = 0; a != null && i < a.getCount(); i++) addTab(newTab().setText(a.getPageTitle(i)), false);
        if (a != null && a.getCount() > 0) selectTab(getTabAt(pager.getCurrentItem()));
        pager.addOnPageChangeListener(pagerPages);
        pagerTabs = new OnTabSelectedListener() {
            @Override public void onTabSelected(Tab tab) { pager.setCurrentItem(tab.getPosition()); }
            @Override public void onTabUnselected(Tab tab) { }
            @Override public void onTabReselected(Tab tab) { }
        };
        addOnTabSelectedListener(pagerTabs);
        if (a != null) a.registerDataSetObserver(new android.database.DataSetObserver() {
            @Override public void onChanged() { if (pager != null && pager.getAdapter() == a && a.getCount() != tabs.size()) setupWithViewPager(pager); }
        });
    }

    @Override
    public void labExtra(Map<String, Object> out) {
        List<Object> list = new ArrayList<>();
        for (Tab t : tabs) {
            Map<String, Object> m = new LinkedHashMap<>();
            CharSequence text = t.text;
            if (t.custom != null) {
                android.widget.TextView tv = firstText(t.custom);
                if (tv != null) text = tv.getText();
            }
            m.put("text", text == null ? "" : text.toString());
            m.put("icon", t.icon);
            if (t.badge != null && t.badge.labText() != null) m.put("badge", t.badge.labText());
            list.add(m);
        }
        out.put("tabs", list);
        out.put("selected", getSelectedTabPosition());
    }

    private static android.widget.TextView firstText(View v) {
        if (v instanceof android.widget.TextView) return (android.widget.TextView) v;
        if (v instanceof ViewGroup) for (View c : ((ViewGroup) v).labChildren()) if (firstText(c) != null) return firstText(c);
        return null;
    }

    @Override
    public boolean labEvent(String type, Map<String, Object> e) {
        if (!type.equals("tab")) return super.labEvent(type, e);
        Tab t = getTabAt(LabJson.integer(e.get("position"), -1));
        if (t != null) t.select();
        return true;
    }

    @Override protected int labWrap(boolean horizontal) { return horizontal ? super.labWrap(true) : Math.round(48 * LabFormat.DENSITY); }
}
