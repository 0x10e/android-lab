package android.graphics.drawable.shapes;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;

public class RoundRectShape extends RectShape {
    private final float[] outer, inner;
    private final RectF inset;

    public RoundRectShape(float[] outerRadii, RectF inset, float[] innerRadii) {
        outer = outerRadii;
        this.inset = inset;
        inner = innerRadii;
    }

    @Override
    public void draw(Canvas canvas, Paint paint) {
        Path p = new Path();
        p.addRoundRect(rect(), outer == null ? new float[8] : outer, Path.Direction.CW);
        if (inset != null) {
            p.setFillType(Path.FillType.EVEN_ODD);
            p.addRoundRect(new RectF(inset.left, inset.top, getWidth() - inset.right, getHeight() - inset.bottom), inner == null ? new float[8] : inner, Path.Direction.CCW);
        }
        canvas.drawPath(p, paint);
    }
}
