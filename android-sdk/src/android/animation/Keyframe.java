package android.animation;

public class Keyframe {
    private final float fraction;
    private Object value;
    private final Class<?> type;
    private TimeInterpolator interpolator;

    private Keyframe(float fraction, Object value, Class<?> type) {
        this.fraction = fraction;
        this.value = value;
        this.type = type;
    }

    public static Keyframe ofFloat(float fraction, float value) { return new Keyframe(fraction, value, float.class); }
    public static Keyframe ofFloat(float fraction) { return new Keyframe(fraction, null, float.class); }
    public static Keyframe ofInt(float fraction, int value) { return new Keyframe(fraction, value, int.class); }
    public static Keyframe ofInt(float fraction) { return new Keyframe(fraction, null, int.class); }
    public static Keyframe ofObject(float fraction, Object value) { return new Keyframe(fraction, value, value == null ? Object.class : value.getClass()); }
    public boolean hasValue() { return value != null; }
    public Object getValue() { return value; }
    public void setValue(Object value) { this.value = value; }
    public float getFraction() { return fraction; }
    public TimeInterpolator getInterpolator() { return interpolator; }
    public void setInterpolator(TimeInterpolator interpolator) { this.interpolator = interpolator; }
    public Class<?> getType() { return type; }
}
