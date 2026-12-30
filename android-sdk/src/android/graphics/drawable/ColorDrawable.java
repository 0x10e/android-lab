package android.graphics.drawable;

import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import com.lab.LabFormat;

public class ColorDrawable extends Drawable {
    private int color;

    public ColorDrawable() { }
    public ColorDrawable(int color) { this.color = color; }

    public int getColor() { return color; }
    public void setColor(int color) { this.color = color; invalidateSelf(); }
    @Override public String labXml() { return LabFormat.color(labTint != null ? labTint : color); }

    @Override
    public void draw(Canvas canvas) {
        Paint p = new Paint();
        p.setColor(labTint != null ? labTint : color);
        canvas.drawRect(getBounds(), p);
    }

    @Override public int getAlpha() { return color >>> 24; }
    @Override public void setAlpha(int alpha) { setColor((color & 0xFFFFFF) | (alpha << 24)); }
    @Override public void setColorFilter(ColorFilter filter) { labTintBy(filter); }
    @Override public int getOpacity() { return color >>> 24 == 255 ? PixelFormat.OPAQUE : color >>> 24 == 0 ? PixelFormat.TRANSPARENT : PixelFormat.TRANSLUCENT; }
}
