package androidx.core.widget;

import android.content.res.ColorStateList;
import android.graphics.drawable.Drawable;
import android.widget.CompoundButton;

public final class CompoundButtonCompat {
    private CompoundButtonCompat() { }

    /** The browser draws the box itself, so there is no picture to ask for. */
    public static Drawable getButtonDrawable(CompoundButton button) { return button.getButtonDrawable(); }
    public static void setButtonTintList(CompoundButton button, ColorStateList tint) { button.setButtonTintList(tint); }
}
