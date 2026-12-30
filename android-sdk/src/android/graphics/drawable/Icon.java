package android.graphics.drawable;

import android.content.Context;
import android.graphics.Bitmap;

/** A picture for the system: a resource or a bitmap. */
public final class Icon {
    private final int id;
    private final Bitmap bitmap;

    private Icon(int id, Bitmap bitmap) { this.id = id; this.bitmap = bitmap; }
    public static Icon createWithResource(Context context, int resId) { return new Icon(resId, null); }
    public static Icon createWithResource(String resPackage, int resId) { return new Icon(resId, null); }
    public static Icon createWithBitmap(Bitmap bits) { return new Icon(0, bits); }
    public static Icon createWithAdaptiveBitmap(Bitmap bits) { return new Icon(0, bits); }
    public int getResId() { return id; }
    public Bitmap labBitmap() { return bitmap; }
    public Icon setTint(int tint) { return this; }
    public Drawable loadDrawable(Context context) { return bitmap != null ? new BitmapDrawable(context.getResources(), bitmap) : context.getDrawable(id); }
}
