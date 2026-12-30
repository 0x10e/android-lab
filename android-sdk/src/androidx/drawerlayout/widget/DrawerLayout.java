package androidx.drawerlayout.widget;

import android.content.Context;
import android.util.AttributeSet;
import android.view.Gravity;
import android.view.View;
import android.widget.FrameLayout;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

public class DrawerLayout extends FrameLayout {
    public static final int STATE_IDLE = 0;
    public static final int STATE_DRAGGING = 1;
    public static final int STATE_SETTLING = 2;
    public static final int LOCK_MODE_UNLOCKED = 0;
    public static final int LOCK_MODE_LOCKED_CLOSED = 1;
    public static final int LOCK_MODE_LOCKED_OPEN = 2;
    public static final int LOCK_MODE_UNDEFINED = 3;

    public interface DrawerListener {
        void onDrawerSlide(View drawerView, float slideOffset);
        void onDrawerOpened(View drawerView);
        void onDrawerClosed(View drawerView);
        void onDrawerStateChanged(int newState);
    }

    public abstract static class SimpleDrawerListener implements DrawerListener {
        @Override public void onDrawerSlide(View drawerView, float slideOffset) { }
        @Override public void onDrawerOpened(View drawerView) { }
        @Override public void onDrawerClosed(View drawerView) { }
        @Override public void onDrawerStateChanged(int newState) { }
    }

    private final List<DrawerListener> listeners = new ArrayList<>();
    private DrawerListener single;
    private View open;
    private int lock;

    public DrawerLayout(Context context) { super(context); }
    public DrawerLayout(Context context, AttributeSet attrs) { super(context, attrs); }
    public DrawerLayout(Context context, AttributeSet attrs, int defStyleAttr) { super(context, attrs); }

    private static int side(View v) {
        int g = v.getLayoutParams() instanceof LayoutParams ? ((LayoutParams) v.getLayoutParams()).gravity : -1;
        if (g == LayoutParams.UNSPECIFIED_GRAVITY) return 0;
        int h = g & Gravity.HORIZONTAL_GRAVITY_MASK;
        return h == Gravity.LEFT ? Gravity.START : h == Gravity.RIGHT ? Gravity.END : 0;
    }

    private View drawer(int gravity) {
        int want = (gravity & Gravity.HORIZONTAL_GRAVITY_MASK) == Gravity.RIGHT ? Gravity.END : Gravity.START;
        for (View c : labChildren()) if (side(c) == want) return c;
        return null;
    }

    private void need(View v, String what) {
        if (v == null) throw new IllegalArgumentException("No drawer view found with gravity " + what);
        if (side(v) == 0) throw new IllegalArgumentException("View " + v + " is not a sliding drawer");
    }

    public void openDrawer(int gravity) {
        View v = drawer(gravity);
        need(v, (gravity & Gravity.HORIZONTAL_GRAVITY_MASK) == Gravity.RIGHT ? "RIGHT" : "LEFT");
        openDrawer(v);
    }

    public void openDrawer(int gravity, boolean animate) { openDrawer(gravity); }

    public void openDrawer(View v) {
        need(v, "");
        if (open == v) return;
        if (open != null) closeDrawer(open);
        open = v;
        each(l -> {
            l.onDrawerSlide(v, 1f);
            l.onDrawerOpened(v);
            l.onDrawerStateChanged(STATE_IDLE);
        });
    }

    public void closeDrawer(int gravity) {
        View v = drawer(gravity);
        need(v, (gravity & Gravity.HORIZONTAL_GRAVITY_MASK) == Gravity.RIGHT ? "RIGHT" : "LEFT");
        closeDrawer(v);
    }

    public void closeDrawer(int gravity, boolean animate) { closeDrawer(gravity); }

    public void closeDrawer(View v) {
        need(v, "");
        if (open != v) return;
        open = null;
        each(l -> {
            l.onDrawerSlide(v, 0f);
            l.onDrawerClosed(v);
            l.onDrawerStateChanged(STATE_IDLE);
        });
    }

    public void closeDrawers() { if (open != null) closeDrawer(open); }
    public void close() { closeDrawer(Gravity.START); }
    public void open() { openDrawer(Gravity.START); }
    public boolean isOpen() { return isDrawerOpen(Gravity.START); }
    public boolean isDrawerOpen(View drawer) { need(drawer, ""); return open == drawer; }
    public boolean isDrawerOpen(int gravity) { return open != null && open == drawer(gravity); }
    public boolean isDrawerVisible(View drawer) { return isDrawerOpen(drawer); }
    public boolean isDrawerVisible(int gravity) { return isDrawerOpen(gravity); }

    private void each(java.util.function.Consumer<DrawerListener> c) {
        if (single != null) c.accept(single);
        for (DrawerListener l : new ArrayList<>(listeners)) c.accept(l);
        com.lab.LabRuntime.wake();
    }

    public void addDrawerListener(DrawerListener listener) { listeners.add(listener); }
    public void removeDrawerListener(DrawerListener listener) { listeners.remove(listener); }
    @Deprecated public void setDrawerListener(DrawerListener listener) { single = listener; }

    public void setDrawerLockMode(int lockMode) {
        lock = lockMode;
        if (lockMode == LOCK_MODE_LOCKED_CLOSED) closeDrawers();
        if (lockMode == LOCK_MODE_LOCKED_OPEN && drawer(Gravity.START) != null) openDrawer(Gravity.START);
    }

    public void setDrawerLockMode(int lockMode, int edgeGravity) { setDrawerLockMode(lockMode); }
    public int getDrawerLockMode(int edgeGravity) { return lock; }
    public void setScrimColor(int color) { labAttr("lab:scrim", com.lab.LabFormat.color(color)); }
    public void setDrawerElevation(float elevation) { }

    @Override
    public void labExtra(Map<String, Object> out) {
        out.put("open", open == null ? "" : side(open) == Gravity.END ? "end" : "start");
        out.put("locked", lock == LOCK_MODE_LOCKED_CLOSED || lock == LOCK_MODE_LOCKED_OPEN);
    }

    @Override
    public boolean labEvent(String type, Map<String, Object> e) {
        if (!type.equals("drawer")) return super.labEvent(type, e);
        String want = String.valueOf(e.get("open"));
        if (lock == LOCK_MODE_LOCKED_CLOSED || lock == LOCK_MODE_LOCKED_OPEN) return true;
        View v = want.equals("start") ? drawer(Gravity.START) : want.equals("end") ? drawer(Gravity.END) : null;
        if (v != null) openDrawer(v);
        else closeDrawers();
        return true;
    }

    /** The back key closes an open drawer first. */
    public boolean labBack() {
        if (open == null || lock == LOCK_MODE_LOCKED_OPEN) return false;
        closeDrawers();
        return true;
    }

    @Override public Object labSaveState() { return open == null ? null : side(open); }
    @Override public void labRestoreState(Object state) { if (state instanceof Integer) open = drawer((Integer) state); }
}
