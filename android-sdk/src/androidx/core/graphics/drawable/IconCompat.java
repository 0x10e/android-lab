package androidx.core.graphics.drawable;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.drawable.Icon;

public class IconCompat {
    private final Icon icon;
    private IconCompat(Icon icon) { this.icon = icon; }
    public static IconCompat createWithResource(Context context, int resId) { return new IconCompat(Icon.createWithResource(context, resId)); }
    public static IconCompat createWithBitmap(Bitmap bits) { return new IconCompat(Icon.createWithBitmap(bits)); }
    public int getResId() { return icon.getResId(); }
    public Icon toIcon(Context context) { return icon; }
}
