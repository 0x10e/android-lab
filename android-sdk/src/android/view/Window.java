package android.view;

import android.graphics.drawable.Drawable;

/** Window settings have no effect on the virtual phone. */
public abstract class Window {
    public static final int FEATURE_NO_TITLE = 1;
    public static final int FEATURE_ACTION_BAR = 8;

    public abstract View getDecorView();
    public abstract void setStatusBarColor(int color);
    public abstract void setNavigationBarColor(int color);
    public abstract void setBackgroundDrawable(Drawable drawable);
    public boolean requestFeature(int featureId) { return true; }
    public void setFlags(int flags, int mask) { }
    public void addFlags(int flags) { }
    public void clearFlags(int flags) { }
    public void setLayout(int width, int height) { }
    public void setGravity(int gravity) { }
    public void setSoftInputMode(int mode) { }
    public void setBackgroundDrawableResource(int resId) { setBackgroundDrawable(null); }

    public static Window labCreate(View decor) {
        return new Window() {
            @Override public View getDecorView() { return decor; }
            @Override public void setStatusBarColor(int color) { }
            @Override public void setNavigationBarColor(int color) { }
            @Override public void setBackgroundDrawable(Drawable drawable) { }
        };
    }
}
