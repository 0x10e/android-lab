package android.graphics.drawable;

import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.graphics.drawable.shapes.Shape;

public class ShapeDrawable extends Drawable {
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private Shape shape;
    private int width = -1, height = -1;

    public ShapeDrawable() { }
    public ShapeDrawable(Shape s) { shape = s; }

    public Shape getShape() { return shape; }
    public void setShape(Shape s) { shape = s; invalidateSelf(); }
    public Paint getPaint() { return paint; }
    public void setIntrinsicWidth(int width) { this.width = width; }
    public void setIntrinsicHeight(int height) { this.height = height; }

    @Override
    public void draw(Canvas canvas) {
        Rect b = getBounds();
        Paint p = labTint == null ? paint : new Paint(paint);
        if (labTint != null) p.setColor(labTint);
        if (shape == null) { canvas.drawRect(b, p); return; }
        shape.resize(b.width(), b.height());
        canvas.save();
        canvas.translate(b.left, b.top);
        shape.draw(canvas, p);
        canvas.restore();
    }

    @Override public int getAlpha() { return paint.getAlpha(); }
    @Override public void setAlpha(int alpha) { paint.setAlpha(alpha); invalidateSelf(); }
    @Override public void setColorFilter(ColorFilter filter) { paint.setColorFilter(filter); invalidateSelf(); }
    @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    @Override public int getIntrinsicWidth() { return width; }
    @Override public int getIntrinsicHeight() { return height; }
}
