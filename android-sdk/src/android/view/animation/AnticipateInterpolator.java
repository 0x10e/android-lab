package android.view.animation;

public class AnticipateInterpolator implements Interpolator {
    private final float tension;

    public AnticipateInterpolator() { this(2); }
    public AnticipateInterpolator(float tension) { this.tension = tension; }
    @Override public float getInterpolation(float t) { return t * t * ((tension + 1) * t - tension); }
}
