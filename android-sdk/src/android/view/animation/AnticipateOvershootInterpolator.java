package android.view.animation;

public class AnticipateOvershootInterpolator implements Interpolator {
    private final float tension;

    public AnticipateOvershootInterpolator() { this(2); }
    public AnticipateOvershootInterpolator(float tension) { this(tension, 1.5f); }
    public AnticipateOvershootInterpolator(float tension, float extraTension) { this.tension = tension * extraTension; }

    @Override
    public float getInterpolation(float t) {
        if (t < 0.5f) { t *= 2; return 0.5f * t * t * ((tension + 1) * t - tension); }
        t = t * 2 - 2;
        return 0.5f * (t * t * ((tension + 1) * t + tension) + 2);
    }
}
