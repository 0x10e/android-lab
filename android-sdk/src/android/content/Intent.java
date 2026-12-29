package android.content;

import java.util.LinkedHashMap;
import java.util.Map;

public class Intent {
    public static final String ACTION_VIEW = "android.intent.action.VIEW";
    public static final String ACTION_SEND = "android.intent.action.SEND";

    private String action = "";
    private Class<?> targetClass;
    private String targetClassName = "";
    private final Map<String, Object> extras = new LinkedHashMap<>();

    public Intent() {}

    public Intent(String action) {
        this.action = action == null ? "" : action;
    }

    public Intent(Context packageContext, Class<?> cls) {
        this.targetClass = cls;
        this.targetClassName = cls != null ? cls.getName() : "";
    }

    public String getAction() {
        return action;
    }

    public Class<?> getTargetClass() {
        return targetClass;
    }

    public String getTargetClassName() {
        return targetClassName;
    }

    public Intent putExtra(String name, String value) {
        extras.put(name, value);
        return this;
    }

    public Intent putExtra(String name, int value) {
        extras.put(name, value);
        return this;
    }

    public Intent putExtra(String name, boolean value) {
        extras.put(name, value);
        return this;
    }

    public Intent putExtra(String name, double value) {
        extras.put(name, value);
        return this;
    }

    public Intent putExtra(String name, long value) {
        extras.put(name, value);
        return this;
    }

    public String getStringExtra(String name) {
        Object v = extras.get(name);
        return v == null ? null : String.valueOf(v);
    }

    public int getIntExtra(String name, int defaultValue) {
        Object v = extras.get(name);
        if (v instanceof Number) return ((Number) v).intValue();
        if (v instanceof String) {
            try { return Integer.parseInt((String) v); } catch (Exception ignored) {}
        }
        return defaultValue;
    }

    public boolean getBooleanExtra(String name, boolean defaultValue) {
        Object v = extras.get(name);
        if (v instanceof Boolean) return (Boolean) v;
        if (v instanceof String) return Boolean.parseBoolean((String) v);
        return defaultValue;
    }

    public double getDoubleExtra(String name, double defaultValue) {
        Object v = extras.get(name);
        if (v instanceof Number) return ((Number) v).doubleValue();
        if (v instanceof String) {
            try { return Double.parseDouble((String) v); } catch (Exception ignored) {}
        }
        return defaultValue;
    }

    public long getLongExtra(String name, long defaultValue) {
        Object v = extras.get(name);
        if (v instanceof Number) return ((Number) v).longValue();
        if (v instanceof String) {
            try { return Long.parseLong((String) v); } catch (Exception ignored) {}
        }
        return defaultValue;
    }

    public boolean hasExtra(String name) {
        return extras.containsKey(name);
    }

    public Map<String, Object> getExtrasMap() {
        return extras;
    }
}
