package androidx.core.view;

import android.content.res.ColorStateList;
import android.view.View;

public class ViewCompat {
    /** The virtual phone draws its own system bars, so there are never insets to apply. */
    public static void setOnApplyWindowInsetsListener(View v, OnApplyWindowInsetsListener listener) {
        if (v == null) throw new NullPointerException("Attempt to invoke virtual method 'void android.view.View.setOnApplyWindowInsetsListener(android.view.View$OnApplyWindowInsetsListener)' on a null object reference");
    }

    public static void setBackgroundTintList(View view, ColorStateList tintList) { view.setBackgroundTintList(tintList); }
    public static void setElevation(View view, float elevation) { view.setElevation(elevation); }
}
