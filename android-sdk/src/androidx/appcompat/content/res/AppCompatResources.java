package androidx.appcompat.content.res;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.drawable.Drawable;

public final class AppCompatResources {
    private AppCompatResources() {}
    public static Drawable getDrawable(Context context, int resId) { return context.getResources().getDrawable(resId); }
    public static ColorStateList getColorStateList(Context context, int resId) { return context.getResources().getColorStateList(resId); }
}
