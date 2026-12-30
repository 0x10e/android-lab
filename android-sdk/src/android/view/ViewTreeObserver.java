package android.view;

import android.app.Activity;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.WeakHashMap;

public final class ViewTreeObserver {
    public interface OnGlobalLayoutListener { void onGlobalLayout(); }
    public interface OnPreDrawListener { boolean onPreDraw(); }
    public interface OnDrawListener { void onDraw(); }
    public interface OnScrollChangedListener { void onScrollChanged(); }
    public interface OnWindowFocusChangeListener { void onWindowFocusChanged(boolean hasFocus); }

    private static final Map<Activity, ViewTreeObserver> ALL = new WeakHashMap<>();
    private final List<OnGlobalLayoutListener> layout = new ArrayList<>();
    private final List<OnPreDrawListener> before = new ArrayList<>();

    private ViewTreeObserver() { }

    static ViewTreeObserver of(Activity a) { return ALL.computeIfAbsent(a, k -> new ViewTreeObserver()); }

    /** The sizes of the screen are known or have changed. */
    public static void labLaid(Activity a) {
        ViewTreeObserver o = ALL.get(a);
        if (o == null) return;
        for (OnGlobalLayoutListener l : new ArrayList<>(o.layout)) l.onGlobalLayout();
        for (OnPreDrawListener l : new ArrayList<>(o.before)) l.onPreDraw();
    }

    public boolean isAlive() { return true; }
    public void addOnGlobalLayoutListener(OnGlobalLayoutListener l) { layout.add(l); }
    public void removeOnGlobalLayoutListener(OnGlobalLayoutListener l) { layout.remove(l); }
    public void removeGlobalOnLayoutListener(OnGlobalLayoutListener l) { layout.remove(l); }
    public void addOnPreDrawListener(OnPreDrawListener l) { before.add(l); }
    public void removeOnPreDrawListener(OnPreDrawListener l) { before.remove(l); }
    public void addOnDrawListener(OnDrawListener l) { }
    public void removeOnDrawListener(OnDrawListener l) { }
    public void addOnScrollChangedListener(OnScrollChangedListener l) { }
    public void removeOnScrollChangedListener(OnScrollChangedListener l) { }
}
