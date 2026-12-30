package androidx.appcompat.widget;

import android.app.Activity;
import android.content.Context;
import android.graphics.drawable.Drawable;
import android.util.AttributeSet;
import android.view.Menu;
import android.view.MenuItem;
import android.view.ViewGroup;
import com.lab.LabAttrs;
import com.lab.LabFormat;
import com.lab.LabMenu;
import com.lab.LabRuntime;

import java.util.Map;

public class Toolbar extends ViewGroup {
    private CharSequence title;
    private CharSequence subtitle;
    private LabMenu menu;
    private OnMenuItemClickListener menuListener;
    private OnClickListener navigationListener;

    public interface OnMenuItemClickListener {
        boolean onMenuItemClick(MenuItem item);
    }

    public Toolbar() {
        this(null, null);
    }

    public Toolbar(Context context) {
        this(context, null);
    }

    public Toolbar(Context context, AttributeSet attrs) {
        super(context, attrs);
        LabAttrs a = LabAttrs.of(attrs);
        if (a == null) return;
        title = a.has("app:title") ? a.get("app:title") : a.get("android:title");
        subtitle = a.get("app:subtitle");
        if (a.has("app:menu")) inflateMenu(LabRuntime.res.idOf(a.get("app:menu"), 0));
    }

    public Toolbar(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }

    public CharSequence getTitle() { return title; }
    public void setTitle(CharSequence title) { this.title = title; labAttr("app:title", title == null ? null : title.toString()); }
    public void setTitle(int resId) { setTitle(getResources().getText(resId)); }
    public CharSequence getSubtitle() { return subtitle; }
    public void setSubtitle(CharSequence subtitle) { this.subtitle = subtitle; labAttr("app:subtitle", subtitle == null ? null : subtitle.toString()); }
    public void setSubtitle(int resId) { setSubtitle(getResources().getText(resId)); }
    public void setTitleTextColor(int color) { labAttr("app:titleTextColor", LabFormat.color(color)); }
    public void setSubtitleTextColor(int color) { labAttr("app:subtitleTextColor", LabFormat.color(color)); }
    public void setNavigationIcon(int resId) { labAttr("app:navigationIcon", resId == 0 ? null : LabRuntime.res.ref(resId)); }
    public void setNavigationIcon(Drawable icon) { labAttr("app:navigationIcon", icon == null ? null : icon.labXml()); }

    public final void labNavigationIcon(String icon) { labAttr("app:navigationIcon", icon); }
    public void setNavigationOnClickListener(OnClickListener listener) { navigationListener = listener; }
    public void setTitleCentered(boolean titleCentered) { }

    @Override
    public void labExtra(Map<String, Object> out) {
        Activity a = LabRuntime.activityOf(getContext());
        boolean support = a != null && a.labBar.toolbar == this;
        String icon = labSnapshot().get("app:navigationIcon");
        if (icon == null && support && a.labBar.up) icon = a.labBar.homeIcon != null ? a.labBar.homeIcon : "@lab/back";
        out.put("nav", icon == null ? "" : icon);
        out.put("hideTitle", support && a.labBar.hideTitle);
        LabMenu m = support ? a.labMenu() : menu;
        out.put("menu", m == null ? new java.util.ArrayList<>() : m.labJson());
    }

    @Override
    public boolean labEvent(String type, Map<String, Object> e) {
        if (!type.equals("nav")) return super.labEvent(type, e);
        Activity a = LabRuntime.activityOf(getContext());
        if (navigationListener != null) navigationListener.onClick(this);
        else if (a != null && a.labBar.toolbar == this) a.labMenuClick(new LabMenu(a).add(0, android.R.id.home, 0, a.getTitle()));
        return true;
    }

    @Override protected int labWrap(boolean horizontal) { return horizontal ? super.labWrap(true) : Math.max(super.labWrap(false), Math.round(56 * LabFormat.DENSITY)); }

    public Menu getMenu() {
        if (menu == null) menu = new LabMenu(getContext());
        return menu;
    }

    public void inflateMenu(int resId) { ((LabMenu) getMenu()).inflate(resId); }
    public void setOnMenuItemClickListener(OnMenuItemClickListener listener) { menuListener = listener; }
    public final LabMenu labMenu() { return menu; }
    public final void labMenuClick(MenuItem item) { if (menuListener != null) menuListener.onMenuItemClick(item); }
}
