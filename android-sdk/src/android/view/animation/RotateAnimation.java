package android.view.animation;

public class RotateAnimation extends Animation {
    private final float from, to, xValue, yValue;
    private final int xType, yType;
    private float x, y;

    public RotateAnimation(float fromDegrees, float toDegrees) { this(fromDegrees, toDegrees, 0, 0); }
    public RotateAnimation(float fromDegrees, float toDegrees, float pivotX, float pivotY) { this(fromDegrees, toDegrees, ABSOLUTE, pivotX, ABSOLUTE, pivotY); }

    public RotateAnimation(float fromDegrees, float toDegrees, int pivotXType, float pivotXValue, int pivotYType, float pivotYValue) {
        from = fromDegrees; to = toDegrees;
        xType = pivotXType; xValue = pivotXValue;
        yType = pivotYType; yValue = pivotYValue;
    }

    @Override public void initialize(int w, int h, int pw, int ph) { super.initialize(w, h, pw, ph); x = resolveSize(xType, xValue, w, pw); y = resolveSize(yType, yValue, h, ph); }
    @Override protected void applyTransformation(float t, Transformation out) { out.getMatrix().setRotate(from + (to - from) * t, x, y); }
}
