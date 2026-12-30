package android.graphics.drawable.shapes;

import android.graphics.Canvas;
import android.graphics.Paint;

public class ArcShape extends RectShape {
    private final float start, sweep;

    public ArcShape(float startAngle, float sweepAngle) { start = startAngle; sweep = sweepAngle; }
    @Override public void draw(Canvas canvas, Paint paint) { canvas.drawArc(rect(), start, sweep, true, paint); }
}
