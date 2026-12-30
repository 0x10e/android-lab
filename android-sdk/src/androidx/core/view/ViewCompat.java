package androidx.core.view;

import android.content.res.ColorStateList;
import android.view.View;

public class ViewCompat {
    public static final int LAYOUT_DIRECTION_LTR = 0, LAYOUT_DIRECTION_RTL = 1;
    public static int getLayoutDirection(android.view.View view) { return LAYOUT_DIRECTION_LTR; }
    public static void setLayoutDirection(android.view.View view, int layoutDirection) { }
    /** The virtual phone draws its own system bars, so there are never insets to apply. */
    public static void setOnApplyWindowInsetsListener(View v, OnApplyWindowInsetsListener listener) {
        if (v == null) throw new NullPointerException("Attempt to invoke virtual method 'void android.view.View.setOnApplyWindowInsetsListener(android.view.View$OnApplyWindowInsetsListener)' on a null object reference");
    }

    public static void setBackgroundTintList(View view, ColorStateList tintList) { view.setBackgroundTintList(tintList); }
    public static void setElevation(View view, float elevation) { view.setElevation(elevation); }
}
