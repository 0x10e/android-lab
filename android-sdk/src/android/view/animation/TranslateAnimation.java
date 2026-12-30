package android.view.animation;

public class TranslateAnimation extends Animation {
    private final int[] type;
    private final float[] value;
    private final float[] px = new float[4];

    public TranslateAnimation(float fromXDelta, float toXDelta, float fromYDelta, float toYDelta) { this(0, fromXDelta, 0, toXDelta, 0, fromYDelta, 0, toYDelta); }

    public TranslateAnimation(int fromXType, float fromXValue, int toXType, float toXValue, int fromYType, float fromYValue, int toYType, float toYValue) {
        type = new int[]{fromXType, toXType, fromYType, toYType};
        value = new float[]{fromXValue, toXValue, fromYValue, toYValue};
    }

    @Override
    public void initialize(int w, int h, int pw, int ph) {
        super.initialize(w, h, pw, ph);
        for (int i = 0; i < 4; i++) px[i] = resolveSize(type[i], value[i], i < 2 ? w : h, i < 2 ? pw : ph);
    }

    @Override protected void applyTransformation(float t, Transformation out) { out.getMatrix().setTranslate(px[0] + (px[1] - px[0]) * t, px[2] + (px[3] - px[2]) * t); }
}
