package androidx.core.graphics.drawable;

import android.graphics.Bitmap;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.drawable.Drawable;

public class RoundedBitmapDrawable extends Drawable {
    private final Bitmap bitmap;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private float radius;
    private boolean circular;

    RoundedBitmapDrawable(Bitmap bitmap) { this.bitmap = bitmap; }

    public final Bitmap getBitmap() { return bitmap; }
    public final Paint getPaint() { return paint; }
    public void setCircular(boolean circular) { this.circular = circular; invalidateSelf(); }
    public boolean isCircular() { return circular; }
    public void setCornerRadius(float cornerRadius) { circular = false; radius = cornerRadius; invalidateSelf(); }
    public float getCornerRadius() { return radius; }
    public void setAntiAlias(boolean aa) { paint.setAntiAlias(aa); }

    @Override
    public void draw(Canvas canvas) {
        RectF b = new RectF(getBounds());
        float w = bitmap.getWidth(), h = bitmap.getHeight();
        RectF from = new RectF(0, 0, w, h);
        if (circular) {
            // A circle shows the middle square of the picture.
            float s = Math.min(w, h), d = Math.min(b.width(), b.height());
            from.set((w - s) / 2, (h - s) / 2, (w + s) / 2, (h + s) / 2);
            b.set(b.centerX() - d / 2, b.centerY() - d / 2, b.centerX() + d / 2, b.centerY() + d / 2);
        }
        BitmapShader shader = new BitmapShader(bitmap, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP);
        Matrix m = new Matrix();
        m.setRectToRect(from, b, Matrix.ScaleToFit.FILL);
        shader.setLocalMatrix(m);
        paint.setShader(shader);
        float r = circular ? b.width() / 2 : radius * b.width() / w;
        canvas.drawRoundRect(b, r, r, paint);
    }

    @Override public int getAlpha() { return paint.getAlpha(); }
    @Override public void setAlpha(int alpha) { paint.setAlpha(alpha); invalidateSelf(); }
    @Override public void setColorFilter(ColorFilter filter) { paint.setColorFilter(filter); invalidateSelf(); }
    @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    @Override public int getIntrinsicWidth() { return bitmap.getWidth(); }
    @Override public int getIntrinsicHeight() { return bitmap.getHeight(); }
}
