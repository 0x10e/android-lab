package android.animation;

import android.util.Property;

public final class ObjectAnimator extends ValueAnimator {
    private Object target;

    public ObjectAnimator() { }

    private static ObjectAnimator of(Object target, PropertyValuesHolder... values) {
        ObjectAnimator a = new ObjectAnimator();
        a.target = target;
        a.setValues(values);
        return a;
    }

    public static ObjectAnimator ofFloat(Object target, String propertyName, float... values) { return of(target, PropertyValuesHolder.ofFloat(propertyName, values)); }
    public static <T> ObjectAnimator ofFloat(T target, Property<T, Float> property, float... values) { return of(target, PropertyValuesHolder.ofFloat(property, values)); }
    public static ObjectAnimator ofInt(Object target, String propertyName, int... values) { return of(target, PropertyValuesHolder.ofInt(propertyName, values)); }
    public static <T> ObjectAnimator ofInt(T target, Property<T, Integer> property, int... values) { return of(target, PropertyValuesHolder.ofInt(property, values)); }
    public static ObjectAnimator ofObject(Object target, String propertyName, TypeEvaluator<?> evaluator, Object... values) { return of(target, PropertyValuesHolder.ofObject(propertyName, evaluator, values)); }
    public static ObjectAnimator ofPropertyValuesHolder(Object target, PropertyValuesHolder... values) { return of(target, values); }

    public static ObjectAnimator ofArgb(Object target, String propertyName, int... values) {
        ObjectAnimator a = ofInt(target, propertyName, values);
        a.setEvaluator(new ArgbEvaluator());
        return a;
    }

    /** Moves two properties along a path. */
    public static ObjectAnimator ofFloat(Object target, String xPropertyName, String yPropertyName, android.graphics.Path path) {
        android.graphics.PathMeasure m = new android.graphics.PathMeasure(path, false);
        int n = 60;
        float[] x = new float[n + 1], y = new float[n + 1], p = new float[2];
        for (int i = 0; i <= n; i++) {
            m.getPosTan(m.getLength() * i / n, p, null);
            x[i] = p[0];
            y[i] = p[1];
        }
        return of(target, PropertyValuesHolder.ofFloat(xPropertyName, x), PropertyValuesHolder.ofFloat(yPropertyName, y));
    }

    @Override Object target() { return target; }
    public Object getTarget() { return target; }
    @Override public void setTarget(Object target) { this.target = target; }
    public void setPropertyName(String propertyName) { if (getValues().length == 0) setValues(PropertyValuesHolder.ofFloat(propertyName, 0f)); else getValues()[0].setPropertyName(propertyName); }
    public String getPropertyName() { return getValues().length == 0 ? null : getValues()[0].getPropertyName(); }
    public void setAutoCancel(boolean cancel) { }
    @Override public ObjectAnimator setDuration(long duration) { super.setDuration(duration); return this; }
    @Override public ObjectAnimator clone() { return (ObjectAnimator) super.clone(); }
    @Override public String toString() { return "ObjectAnimator@" + Integer.toHexString(hashCode()) + ", target " + target; }
}
