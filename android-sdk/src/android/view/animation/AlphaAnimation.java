package android.view.animation;

public class AlphaAnimation extends Animation {
    private final float from, to;

    public AlphaAnimation(float fromAlpha, float toAlpha) { from = fromAlpha; to = toAlpha; }
    @Override protected void applyTransformation(float t, Transformation out) { out.setAlpha(from + (to - from) * t); }
}
