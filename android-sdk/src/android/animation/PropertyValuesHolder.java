package android.animation;

import android.util.Property;
import com.lab.LabRuntime;

import java.lang.reflect.Method;

/** The values of one property over the time of an animation. */
public class PropertyValuesHolder implements Cloneable {
    private String name;
    private Property<Object, Object> property;
    private Keyframe[] frames;
    private Class<?> type;
    private TypeEvaluator<Object> evaluator;
    private Method setter;
    private boolean missing;
    private Object now;

    private PropertyValuesHolder(String name, Class<?> type, Keyframe... frames) {
        this.name = name;
        this.type = type;
        this.frames = frames;
    }

    private static Keyframe[] spread(Class<?> type, Object... values) {
        // One value alone is the target; the animation starts from the value the property has.
        if (values.length == 1) values = new Object[]{null, values[0]};
        Keyframe[] out = new Keyframe[values.length];
        for (int i = 0; i < out.length; i++) {
            float f = i / (out.length - 1f);
            out[i] = type == float.class ? (values[i] == null ? Keyframe.ofFloat(f) : Keyframe.ofFloat(f, (Float) values[i]))
                : type == int.class ? (values[i] == null ? Keyframe.ofInt(f) : Keyframe.ofInt(f, (Integer) values[i])) : Keyframe.ofObject(f, values[i]);
        }
        return out;
    }

    private static Object[] box(float[] v) { Object[] o = new Object[v.length]; for (int i = 0; i < o.length; i++) o[i] = v[i]; return o; }
    private static Object[] box(int[] v) { Object[] o = new Object[v.length]; for (int i = 0; i < o.length; i++) o[i] = v[i]; return o; }

    @SuppressWarnings("unchecked")
    private PropertyValuesHolder by(Property<?, ?> p) { property = (Property<Object, Object>) p; name = p.getName(); return this; }

    public static PropertyValuesHolder ofFloat(String propertyName, float... values) { return new PropertyValuesHolder(propertyName, float.class, spread(float.class, box(values))); }
    public static PropertyValuesHolder ofFloat(Property<?, Float> property, float... values) { return ofFloat("", values).by(property); }
    public static PropertyValuesHolder ofInt(String propertyName, int... values) { return new PropertyValuesHolder(propertyName, int.class, spread(int.class, box(values))); }
    public static PropertyValuesHolder ofInt(Property<?, Integer> property, int... values) { return ofInt("", values).by(property); }
    public static PropertyValuesHolder ofKeyframe(String propertyName, Keyframe... values) { return new PropertyValuesHolder(propertyName, values[0].getType(), values); }
    public static PropertyValuesHolder ofKeyframe(Property<?, ?> property, Keyframe... values) { return ofKeyframe("", values).by(property); }

    public static PropertyValuesHolder ofObject(String propertyName, TypeEvaluator<?> evaluator, Object... values) {
        PropertyValuesHolder h = new PropertyValuesHolder(propertyName, values[0].getClass(), spread(Object.class, values));
        h.setEvaluator(evaluator);
        return h;
    }

    @SafeVarargs
    public static <V> PropertyValuesHolder ofObject(Property<?, V> property, TypeEvaluator<V> evaluator, V... values) { return ofObject("", evaluator, (Object[]) values).by(property); }

    public String getPropertyName() { return name; }
    public void setPropertyName(String propertyName) { name = propertyName; setter = null; }
    public void setProperty(Property<?, ?> property) { by(property); }
    @SuppressWarnings("unchecked")
    public void setEvaluator(TypeEvaluator<?> evaluator) { this.evaluator = (TypeEvaluator<Object>) evaluator; }
    public void setFloatValues(float... values) { type = float.class; frames = spread(type, box(values)); }
    public void setIntValues(int... values) { type = int.class; frames = spread(type, box(values)); }
    public void setObjectValues(Object... values) { type = values[0].getClass(); frames = spread(Object.class, values); }

    public final Object labNow() { return now; }

    private static Method find(Class<?> c, String method, Class<?>... params) {
        for (Class<?> k = c; k != null; k = k.getSuperclass()) {
            try {
                Method m = k.getDeclaredMethod(method, params);
                m.setAccessible(true);
                return m;
            } catch (NoSuchMethodException | RuntimeException e) {
                // Higher up, or not at all.
            }
        }
        return null;
    }

    private String accessor(String prefix) { return prefix + Character.toUpperCase(name.charAt(0)) + name.substring(1); }

    /** Looks up the setter and the first value. */
    final void prepare(Object target) {
        if (target == null) return;
        if (property == null && setter == null && !name.isEmpty()) {
            Class<?>[] tries = type == float.class ? new Class<?>[]{float.class, Float.class, double.class, int.class} : type == int.class ? new Class<?>[]{int.class, Integer.class, float.class, double.class} : new Class<?>[]{type, type == Integer.class ? int.class : type == Float.class ? float.class : type};
            for (Class<?> t : tries) if (setter == null) setter = find(target.getClass(), accessor("set"), t);
            if (setter == null && !missing) {
                missing = true;
                LabRuntime.log("W", "PropertyValuesHolder", "Method " + accessor("set") + "() with type " + type + " not found on target class " + target.getClass());
            }
        }
        for (Keyframe k : frames) {
            if (k.hasValue()) continue;
            Object v = null;
            if (property != null) v = property.get(target);
            else {
                Method getter = find(target.getClass(), accessor("get"));
                try {
                    if (getter != null) v = getter.invoke(target);
                } catch (ReflectiveOperationException e) {
                    // Without a value it starts from zero.
                }
            }
            k.setValue(!(v instanceof Number) ? (type == int.class ? (Object) 0 : (Object) 0f) : type == int.class ? (Object) ((Number) v).intValue() : (Object) ((Number) v).floatValue());
        }
    }

    final void compute(float fraction) {
        int i = 1;
        while (i < frames.length - 1 && fraction >= frames[i].getFraction()) i++;
        if (frames.length == 1) { now = frames[0].getValue(); return; }
        Keyframe a = frames[i - 1], b = frames[i];
        float span = b.getFraction() - a.getFraction();
        float f = span == 0 ? 1 : (fraction - a.getFraction()) / span;
        if (b.getInterpolator() != null) f = b.getInterpolator().getInterpolation(f);
        Object from = a.getValue(), to = b.getValue();
        if (evaluator != null) now = evaluator.evaluate(f, from, to);
        else if (type == float.class || from instanceof Float) now = ((Number) from).floatValue() + f * (((Number) to).floatValue() - ((Number) from).floatValue());
        else if (type == int.class || from instanceof Integer) now = ((Number) from).intValue() + (int) (f * (((Number) to).intValue() - ((Number) from).intValue()));
        else throw new IllegalStateException("An evaluator is needed for values of " + type);
    }

    final void apply(Object target) {
        if (property != null) { property.set(target, now); return; }
        if (setter == null) return;
        Class<?> p = setter.getParameterTypes()[0];
        Object v = now;
        if (now instanceof Number) {
            Number n = (Number) now;
            v = p == float.class || p == Float.class ? (Object) n.floatValue() : p == int.class || p == Integer.class ? (Object) n.intValue() : p == double.class ? (Object) n.doubleValue() : now;
        }
        try {
            setter.invoke(target, v);
        } catch (java.lang.reflect.InvocationTargetException e) {
            if (e.getCause() instanceof RuntimeException) throw (RuntimeException) e.getCause();
            throw new IllegalStateException(e.getCause());
        } catch (IllegalAccessException e) {
            throw new IllegalStateException(e);
        }
    }

    @Override
    public PropertyValuesHolder clone() {
        try {
            return (PropertyValuesHolder) super.clone();
        } catch (CloneNotSupportedException e) {
            throw new AssertionError(e);
        }
    }
}
