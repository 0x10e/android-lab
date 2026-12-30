package android.view.animation;

public class ScaleAnimation extends Animation {
    private final float fromX, toX, fromY, toY, xValue, yValue;
    private final int xType, yType;
    private float x, y;

    public ScaleAnimation(float fromX, float toX, float fromY, float toY) { this(fromX, toX, fromY, toY, 0, 0); }
    public ScaleAnimation(float fromX, float toX, float fromY, float toY, float pivotX, float pivotY) { this(fromX, toX, fromY, toY, ABSOLUTE, pivotX, ABSOLUTE, pivotY); }

    public ScaleAnimation(float fromX, float toX, float fromY, float toY, int pivotXType, float pivotXValue, int pivotYType, float pivotYValue) {
        this.fromX = fromX; this.toX = toX; this.fromY = fromY; this.toY = toY;
        xType = pivotXType; xValue = pivotXValue;
        yType = pivotYType; yValue = pivotYValue;
    }

    @Override public void initialize(int w, int h, int pw, int ph) { super.initialize(w, h, pw, ph); x = resolveSize(xType, xValue, w, pw); y = resolveSize(yType, yValue, h, ph); }
    @Override protected void applyTransformation(float t, Transformation out) { out.getMatrix().setScale(fromX + (toX - fromX) * t, fromY + (toY - fromY) * t, x, y); }
}
