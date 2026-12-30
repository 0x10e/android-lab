package androidx.core.graphics.drawable;

import android.content.res.ColorStateList;
import android.graphics.drawable.Drawable;

public final class DrawableCompat {
    private DrawableCompat() { }

    public static Drawable wrap(Drawable drawable) { return drawable; }
    @SuppressWarnings("unchecked")
    public static <T extends Drawable> T unwrap(Drawable drawable) { return (T) drawable; }
    public static void setTint(Drawable drawable, int tint) { drawable.setTint(tint); }
    public static void setTintList(Drawable drawable, ColorStateList tint) { drawable.setTintList(tint); }
    public static void setTintMode(Drawable drawable, android.graphics.PorterDuff.Mode tintMode) { }
}
