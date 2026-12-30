package android.view.animation;

public class PathInterpolator implements Interpolator {
    private final float x1, y1, x2, y2;

    public PathInterpolator(float controlX, float controlY) { this(controlX * 2 / 3, controlY * 2 / 3, 1 - (1 - controlX) * 2 / 3, 1 - (1 - controlY) * 2 / 3); }
    public PathInterpolator(float x1, float y1, float x2, float y2) { this.x1 = x1; this.y1 = y1; this.x2 = x2; this.y2 = y2; }

    private static float at(float t, float a, float b) { return 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t; }

    @Override
    public float getInterpolation(float input) {
        if (input <= 0 || input >= 1) return Math.max(0, Math.min(1, input));
        float lo = 0, hi = 1, t = input;
        for (int i = 0; i < 24; i++) {
            if (at(t, x1, x2) < input) lo = t; else hi = t;
            t = (lo + hi) / 2;
        }
        return at(t, y1, y2);
    }
}
