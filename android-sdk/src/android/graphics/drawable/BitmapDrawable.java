package android.graphics.drawable;

import android.content.res.Resources;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import com.lab.LabFormat;
import com.lab.LabJson;

import java.util.LinkedHashMap;
import java.util.Map;

public class BitmapDrawable extends Drawable {
    private final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.DITHER_FLAG);
    private final String ref;
    private Bitmap bitmap;

    public BitmapDrawable(Bitmap bitmap) { this((Resources) null, bitmap); }
    public BitmapDrawable(Resources res, Bitmap bitmap) { ref = null; this.bitmap = bitmap; }
    public BitmapDrawable(Resources res, String filepath) { this(res, android.graphics.BitmapFactory.decodeFile(filepath)); }
    BitmapDrawable(String ref, Bitmap bitmap) { this.ref = ref; this.bitmap = bitmap; }

    @Override
    public String labXml() {
        if (bitmap == null) return ref;
        bitmap.labAlive("Canvas: trying to use a recycled bitmap");
        String name = ref != null ? ref : bitmap.labRef();
        if (labTint == null && paint.getAlpha() == 255) return name;
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("ref", name);
        if (labTint != null) m.put("tint", LabFormat.color(labTint));
        if (paint.getAlpha() != 255) m.put("alpha", paint.getAlpha() / 255f);
        return "@lab/draw?" + LabJson.write(new StringBuilder(), m);
    }

    public final Bitmap getBitmap() { return bitmap; }
    public void setBitmap(Bitmap bitmap) { this.bitmap = bitmap; invalidateSelf(); }
    public final Paint getPaint() { return paint; }
    public void setAntiAlias(boolean aa) { paint.setAntiAlias(aa); }
    public void setGravity(int gravity) { }
    @Override public void draw(Canvas canvas) { if (bitmap != null) canvas.drawBitmap(bitmap, null, getBounds(), paint); }
    @Override public int getAlpha() { return paint.getAlpha(); }
    @Override public void setAlpha(int alpha) { paint.setAlpha(alpha); invalidateSelf(); }
    @Override public void setColorFilter(ColorFilter filter) { paint.setColorFilter(filter); labTintBy(filter); }
    @Override public int getOpacity() { return bitmap == null || bitmap.hasAlpha() ? PixelFormat.TRANSLUCENT : PixelFormat.OPAQUE; }
    @Override public int getIntrinsicWidth() { return bitmap == null ? -1 : bitmap.getWidth(); }
    @Override public int getIntrinsicHeight() { return bitmap == null ? -1 : bitmap.getHeight(); }
}
