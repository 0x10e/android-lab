package android.animation;

public class ArgbEvaluator implements TypeEvaluator<Object> {
    private static double light(int c) { return Math.pow(c / 255.0, 2.2); }

    @Override
    public Object evaluate(float fraction, Object startValue, Object endValue) {
        int a = (Integer) startValue, b = (Integer) endValue;
        int out = Math.round((a >>> 24) + fraction * ((b >>> 24) - (a >>> 24))) << 24;
        for (int s = 0; s <= 16; s += 8) {
            double from = light(a >> s & 255), to = light(b >> s & 255);
            out |= (int) Math.round(Math.pow(from + fraction * (to - from), 1 / 2.2) * 255) << s;
        }
        return out;
    }
}
