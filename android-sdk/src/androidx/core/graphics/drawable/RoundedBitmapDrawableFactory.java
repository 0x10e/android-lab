package androidx.core.graphics.drawable;

import android.content.res.Resources;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;

public final class RoundedBitmapDrawableFactory {
    private RoundedBitmapDrawableFactory() { }

    public static RoundedBitmapDrawable create(Resources res, Bitmap bitmap) { return new RoundedBitmapDrawable(bitmap); }
    public static RoundedBitmapDrawable create(Resources res, String filepath) { return create(res, BitmapFactory.decodeFile(filepath)); }
    public static RoundedBitmapDrawable create(Resources res, java.io.InputStream is) { return create(res, BitmapFactory.decodeStream(is)); }
}
