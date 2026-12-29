package androidx.appcompat.widget;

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

public class Toolbar extends ViewGroup {
    private CharSequence title;
    private CharSequence subtitle;
    private LabMenu menu;
    private OnMenuItemClickListener menuListener;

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

    /** The renderer sends a click on the toolbar itself for the navigation icon. */
    public void setNavigationOnClickListener(OnClickListener listener) {
        setOnClickListener(listener);
    }

    public Menu getMenu() {
        if (menu == null) menu = new LabMenu(getContext());
        return menu;
    }

    public void inflateMenu(int resId) { ((LabMenu) getMenu()).inflate(resId); }
    public void setOnMenuItemClickListener(OnMenuItemClickListener listener) { menuListener = listener; }
    public final LabMenu labMenu() { return menu; }
    public final void labMenuClick(MenuItem item) { if (menuListener != null) menuListener.onMenuItemClick(item); }
}
