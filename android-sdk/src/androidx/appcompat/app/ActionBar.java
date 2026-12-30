package androidx.appcompat.app;

import android.app.Activity;
import android.graphics.drawable.Drawable;
import com.lab.LabBar;
import com.lab.LabFormat;
import com.lab.LabRuntime;

public abstract class ActionBar {
    public abstract void setTitle(CharSequence title);
    public abstract void setTitle(int resId);
    public abstract CharSequence getTitle();
    public abstract void setSubtitle(CharSequence subtitle);
    public abstract void setSubtitle(int resId);
    public abstract CharSequence getSubtitle();
    public abstract void show();
    public abstract void hide();
    public abstract boolean isShowing();
    public abstract void setDisplayHomeAsUpEnabled(boolean showHomeAsUp);
    public abstract void setDisplayShowTitleEnabled(boolean showTitle);
    public abstract void setDisplayShowHomeEnabled(boolean showHome);
    public abstract void setBackgroundDrawable(Drawable d);
    public void setHomeButtonEnabled(boolean enabled) { }
    public abstract void setHomeAsUpIndicator(int resId);
    public abstract void setHomeAsUpIndicator(Drawable indicator);
    public void setIcon(int resId) { }
    public void setLogo(int resId) { }
    public void setDisplayUseLogoEnabled(boolean useLogo) { }
    public void setElevation(float elevation) { }
    public int getHeight() { return Math.round(56 * LabFormat.DENSITY); }

    public static ActionBar labCreate(final Activity a) {
        final LabBar bar = a.labBar;
        return new ActionBar() {
            @Override public void setTitle(CharSequence title) { bar.setTitle(title); }
            @Override public void setTitle(int resId) { bar.setTitle(a.getString(resId)); }
            @Override public CharSequence getTitle() { return bar.title != null ? bar.title : a.getTitle(); }
            @Override public void setSubtitle(CharSequence subtitle) { bar.setSubtitle(subtitle); }
            @Override public void setSubtitle(int resId) { bar.setSubtitle(a.getString(resId)); }
            @Override public CharSequence getSubtitle() { return bar.subtitle; }
            @Override public void show() { bar.hidden = false; }
            @Override public void hide() { bar.hidden = true; }
            @Override public boolean isShowing() { return !bar.hidden; }
            @Override public void setDisplayHomeAsUpEnabled(boolean on) { bar.up = on; }
            @Override public void setHomeAsUpIndicator(int resId) { bar.homeIcon = resId == 0 ? null : LabRuntime.res.ref(resId); }
            @Override public void setHomeAsUpIndicator(Drawable d) { bar.homeIcon = d == null ? null : d.labXml(); }
            @Override public void setDisplayShowTitleEnabled(boolean on) { bar.hideTitle = !on; }
            @Override public void setDisplayShowHomeEnabled(boolean on) { }
            @Override public void setBackgroundDrawable(Drawable d) { bar.background = d == null ? null : d.labXml(); }
        };
    }
}
