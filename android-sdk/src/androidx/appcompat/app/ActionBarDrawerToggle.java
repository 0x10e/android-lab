package androidx.appcompat.app;

import android.app.Activity;
import android.content.res.Configuration;
import android.view.MenuItem;
import android.view.View;
import androidx.appcompat.widget.Toolbar;
import androidx.core.view.GravityCompat;
import androidx.drawerlayout.widget.DrawerLayout;

/** Shows the menu icon and opens the drawer with it. */
public class ActionBarDrawerToggle implements DrawerLayout.DrawerListener {
    private static final String ICON = "@lab/menu";

    private final Activity activity;
    private final DrawerLayout drawer;
    private final Toolbar toolbar;
    private final int openText;
    private final int closeText;
    private boolean enabled = true;
    private View.OnClickListener other;

    public ActionBarDrawerToggle(Activity activity, DrawerLayout drawerLayout, int openDrawerContentDescRes, int closeDrawerContentDescRes) {
        this(activity, drawerLayout, null, openDrawerContentDescRes, closeDrawerContentDescRes);
    }

    public ActionBarDrawerToggle(Activity activity, DrawerLayout drawerLayout, Toolbar toolbar, int openDrawerContentDescRes, int closeDrawerContentDescRes) {
        this.activity = activity;
        this.drawer = drawerLayout;
        this.toolbar = toolbar;
        openText = openDrawerContentDescRes;
        closeText = closeDrawerContentDescRes;
        if (toolbar != null) toolbar.setNavigationOnClickListener(v -> {
            if (enabled) toggle();
            else if (other != null) other.onClick(v);
        });
    }

    private void toggle() {
        if (drawer.isDrawerOpen(GravityCompat.START)) drawer.closeDrawer(GravityCompat.START);
        else if (drawer.getDrawerLockMode(GravityCompat.START) != DrawerLayout.LOCK_MODE_LOCKED_CLOSED) drawer.openDrawer(GravityCompat.START);
    }

    public void syncState() {
        if (!enabled) return;
        if (toolbar != null) toolbar.labNavigationIcon(ICON);
        else activity.labBar.homeIcon = ICON;
    }

    public void onConfigurationChanged(Configuration newConfig) { syncState(); }

    public boolean onOptionsItemSelected(MenuItem item) {
        if (item == null || item.getItemId() != android.R.id.home || !enabled) return false;
        toggle();
        return true;
    }

    public void setDrawerIndicatorEnabled(boolean enable) {
        enabled = enable;
        if (enable) {
            syncState();
            return;
        }
        if (toolbar != null) toolbar.labNavigationIcon("@lab/back");
        else activity.labBar.homeIcon = null;
    }

    public boolean isDrawerIndicatorEnabled() { return enabled; }
    public void setDrawerSlideAnimationEnabled(boolean enabled) { }
    public void setToolbarNavigationClickListener(View.OnClickListener listener) { other = listener; }
    public View.OnClickListener getToolbarNavigationClickListener() { return other; }
    @Override public void onDrawerSlide(View drawerView, float slideOffset) { }
    @Override public void onDrawerOpened(View drawerView) { }
    @Override public void onDrawerClosed(View drawerView) { }
    @Override public void onDrawerStateChanged(int newState) { }
}
