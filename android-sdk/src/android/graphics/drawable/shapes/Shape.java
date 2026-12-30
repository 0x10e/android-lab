package android.graphics.drawable.shapes;

import android.graphics.Canvas;
import android.graphics.Paint;

public abstract class Shape {
    private float width, height;

    public final float getWidth() { return width; }
    public final float getHeight() { return height; }

    public final void resize(float width, float height) {
        if (this.width == width && this.height == height) return;
        this.width = width;
        this.height = height;
        onResize(width, height);
    }

    protected void onResize(float width, float height) { }
    public abstract void draw(Canvas canvas, Paint paint);
}
