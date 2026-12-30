package android.graphics.drawable.shapes;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;

public class RectShape extends Shape {
    protected final RectF rect() { return new RectF(0, 0, getWidth(), getHeight()); }
    @Override public void draw(Canvas canvas, Paint paint) { canvas.drawRect(rect(), paint); }
}
