package androidx.core.content.res;

import android.content.res.ColorStateList;
import android.content.res.Resources;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;

public final class ResourcesCompat {
    public static final int ID_NULL = 0;
    private ResourcesCompat() {}
    public static Drawable getDrawable(Resources res, int id, Resources.Theme theme) { return res.getDrawable(id, theme); }
    public static int getColor(Resources res, int id, Resources.Theme theme) { return res.getColor(id, theme); }
    public static ColorStateList getColorStateList(Resources res, int id, Resources.Theme theme) { return res.getColorStateList(id, theme); }
    public static float getFloat(Resources res, int id) { return res.getFloat(id); }
    public static Typeface getFont(android.content.Context context, int id) { return Typeface.create(context.getResources().getResourceEntryName(id), Typeface.NORMAL); }
}
