package com.lab;

import android.util.AttributeSet;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

/** The attributes of one layout tag, with resource references already resolved. */
public final class LabAttrs implements AttributeSet {
    private static final Set<String> TEXTS = new HashSet<>(Arrays.asList("android:text", "android:hint", "android:title",
        "android:contentDescription", "android:textOn", "android:textOff", "app:title", "app:subtitle", "app:hint",
        "app:helperText", "app:prefixText", "app:suffixText", "app:queryHint"));

    public final String tag;
    public final Map<String, String> map = new LinkedHashMap<>();
    /** Values as they are written, where they name a resource. */
    private final Map<String, String> refs = new LinkedHashMap<>();

    public LabAttrs(String tag, Map<String, Object> raw) {
        this.tag = tag;
        for (Map.Entry<String, Object> e : raw.entrySet()) {
            String k = e.getKey();
            // tools: attributes exist only at design time.
            if (k.startsWith("tools:") || k.startsWith("xmlns")) continue;
            // A layout may give the attributes of the app any prefix.
            if (k.indexOf(':') > 0 && !k.startsWith("android:")) k = "app:" + k.substring(k.indexOf(':') + 1);
            String v = LabJson.str(e.getValue());
            String r = LabRuntime.res.resolve(v);
            if (v.startsWith("@")) refs.put(k, v);
            map.put(k, TEXTS.contains(k) && r.equals(v) ? LabFormat.unescape(v) : r);
        }
    }

    public static LabAttrs of(AttributeSet a) {
        return a instanceof LabAttrs ? (LabAttrs) a : null;
    }

    public String get(String k) {
        return map.get(k);
    }

    /** "@string/x" for a value that was given as a resource, otherwise the value itself. */
    public String raw(String k) {
        String r = refs.get(k);
        return r != null ? r : map.get(k);
    }

    public boolean has(String k) {
        return map.containsKey(k);
    }

    public Integer color(String k) {
        return LabFormat.parseColor(map.get(k));
    }

    public float px(String k, float def) {
        return LabFormat.px(map.get(k), def);
    }

    public float number(String k, float def) {
        try {
            return has(k) ? Float.parseFloat(get(k).trim()) : def;
        } catch (NumberFormatException e) {
            return def;
        }
    }

    public int integer(String k, int def) {
        return Math.round(number(k, def));
    }

    public boolean bool(String k, boolean def) {
        return has(k) ? "true".equals(get(k)) : def;
    }

    private static String prefix(String ns, String name) {
        if (ns == null || ns.isEmpty()) return name;
        return (ns.endsWith("/res/android") ? "android:" : "app:") + name;
    }

    @Override public int getAttributeCount() { return map.size(); }
    @Override public String getAttributeName(int i) { String k = new ArrayList<>(map.keySet()).get(i); return k.substring(k.indexOf(':') + 1); }
    @Override public String getAttributeValue(int i) { return new ArrayList<>(map.values()).get(i); }
    @Override public String getAttributeValue(String ns, String name) { return get(prefix(ns, name)); }
    @Override public String getPositionDescription() { return tag; }
    @Override public int getAttributeIntValue(String ns, String name, int def) { return integer(prefix(ns, name), def); }
    @Override public boolean getAttributeBooleanValue(String ns, String name, boolean def) { return bool(prefix(ns, name), def); }
    @Override public float getAttributeFloatValue(String ns, String name, float def) { return number(prefix(ns, name), def); }
    @Override public int getAttributeResourceValue(String ns, String name, int def) { return LabRuntime.res.idOf(raw(prefix(ns, name)), def); }
    @Override public String getIdAttribute() { return get("android:id"); }
    @Override public String getClassAttribute() { return get("class"); }
    @Override public int getStyleAttribute() { return LabRuntime.res.idOf(raw("style"), 0); }
}
