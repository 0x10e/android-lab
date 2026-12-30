package com.lab;

import android.content.res.Resources;

import java.lang.reflect.Field;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

/** Resource tables of the running app, filled from the session spec. */
public final class LabResources {
    public static final class Entry {
        public final String type;
        public final String name;
        public final int id;
        public final Object value;

        Entry(String type, String name, int id, Object value) {
            this.type = type;
            this.name = name;
            this.id = id;
            this.value = value;
        }
    }

    private static final Map<String, String> FRAMEWORK = new HashMap<>();
    static {
        String[] kv = {
            "color/white", "#FFFFFFFF", "color/black", "#FF000000", "color/transparent", "#00000000", "color/darker_gray", "#FFAAAAAA",
            "color/holo_blue_light", "#FF33B5E5", "color/holo_blue_dark", "#FF0099CC", "color/holo_blue_bright", "#FF00DDFF",
            "color/holo_green_light", "#FF99CC00", "color/holo_green_dark", "#FF669900", "color/holo_red_light", "#FFFF4444",
            "color/holo_red_dark", "#FFCC0000", "color/holo_orange_light", "#FFFFBB33", "color/holo_orange_dark", "#FFFF8800",
            "color/holo_purple", "#FFAA66CC", "color/background_dark", "#FF000000", "color/background_light", "#FFFFFFFF",
            "color/primary_text_light", "#DE000000", "color/secondary_text_light", "#8A000000", "color/tertiary_text_light", "#8A000000",
            "color/primary_text_dark", "#FFFFFFFF", "color/secondary_text_dark", "#B3FFFFFF",
            "string/ok", "Tamam", "string/cancel", "İptal", "string/yes", "Tamam", "string/no", "İptal",
            "string/copy", "Kopyala", "string/cut", "Kes", "string/paste", "Yapıştır", "string/selectAll", "Tümünü seç",
            "string/untitled", "<Adsız>", "string/unknownName", "Bilinmiyor", "string/dialog_alert_title", "Dikkat"
        };
        for (int i = 0; i < kv.length; i += 2) FRAMEWORK.put(kv[i], kv[i + 1]);
    }

    private final Map<String, Entry> byName = new HashMap<>();
    private final Map<Integer, Entry> byId = new HashMap<>();

    void load(Map<String, Object> spec) {
        for (Map.Entry<String, Object> e : LabJson.map(spec.get("ids")).entrySet()) add("id", e.getKey(), e.getValue(), null);
        table(spec, "layouts", "layout", "tree");
        table(spec, "menus", "menu", "items");
        table(spec, "strings", "string", "value");
        table(spec, "colors", "color", "value");
        table(spec, "dimens", "dimen", "value");
        table(spec, "integers", "integer", "value");
        table(spec, "bools", "bool", "value");
        table(spec, "arrays", "array", "items");
        table(spec, "drawables", "drawable", null);
        table(spec, "raws", "raw", "file");
        table(spec, "anims", "anim", "tree");
        table(spec, "animators", "animator", "tree");
        table(spec, "attrs", "attr", "values");
        table(spec, "styles", "style", null);
        theme = LabJson.str(spec.get("theme"));
        if (spec.get("themeColors") != null) themeColors = LabJson.map(spec.get("themeColors"));
        for (Class<?> c : android.R.class.getDeclaredClasses()) {
            for (Field f : c.getFields()) {
                try {
                    String key = c.getSimpleName() + "/" + f.getName();
                    int id = f.getInt(null);
                    byId.putIfAbsent(id, new Entry(c.getSimpleName(), "android:" + f.getName(), id, FRAMEWORK.get(key)));
                } catch (IllegalAccessException ignored) {
                    // Public constants only.
                }
            }
        }
    }

    private void table(Map<String, Object> spec, String section, String type, String valueKey) {
        for (Map.Entry<String, Object> e : LabJson.map(spec.get(section)).entrySet()) {
            Map<String, Object> m = LabJson.map(e.getValue());
            add(type, e.getKey(), m.get("id"), valueKey == null ? m : m.get(valueKey));
        }
    }

    private void add(String type, String name, Object id, Object value) {
        Entry e = new Entry(type, name, LabJson.integer(id, 0), value);
        byName.put(type + "/" + name, e);
        if (e.id != 0) byId.put(e.id, e);
    }

    private String theme = "";

    /** The value a style or one of its parents gives to an attribute ("android:textSize" or "barColor"), or null. */
    public String styled(String style, String attr) {
        String name = style == null ? "" : style.replaceFirst("^@?(style/)?", "");
        for (int depth = 0; depth < 20 && !name.isEmpty(); depth++) {
            Entry e = byName.get("style/" + name);
            Map<String, Object> m = e == null ? null : LabJson.map(e.value);
            if (m != null) {
                Map<String, Object> items = LabJson.map(m.get("items"));
                if (items.containsKey(attr)) return LabJson.str(items.get(attr));
            }
            String parent = m == null ? "" : LabJson.str(m.get("parent")).replaceFirst("^@?(style/)?", "");
            name = !parent.isEmpty() ? parent : name.contains(".") ? name.substring(0, name.lastIndexOf('.')) : "";
        }
        return null;
    }

    /** What the library of the theme sets, such as the colours of Material 3. */
    private Map<String, Object> themeColors = Map.of();
    private static final Map<String, String> THEME = Map.of("colorPrimary", "#212121", "colorAccent", "#009688", "colorSecondary", "#009688", "colorControlNormal", "#8A000000",
        "android:textColorPrimary", "#DE000000", "android:textColorSecondary", "#8A000000", "actionBarSize", "56dp", "android:colorBackground", "#FAFAFA", "colorOnPrimary", "#FFFFFF", "colorSurface", "#FFFFFF");

    /** The value of an attribute in the theme of the app; null when nothing gives one. */
    public String themed(String attr) {
        String bare = attr.startsWith("android:") ? attr.substring(8) : attr;
        for (String k : new String[]{attr, bare, "android:" + bare}) { String v = styled(theme, k); if (v != null) return v.startsWith("?") ? null : v; }
        if (themeColors.containsKey(bare)) return LabJson.str(themeColors.get(bare));
        for (String k : new String[]{attr, bare, "android:" + bare}) if (THEME.containsKey(k)) return THEME.get(k);
        if (bare.startsWith("selectableItemBackground")) return "@android:drawable/list_selector_background";
        return null;
    }

    /** "?attr/x", "?android:attr/x" and "?x" with the theme of the app. */
    public String attribute(String ref) {
        String r = ref.substring(1);
        boolean framework = r.startsWith("android:");
        r = r.substring(r.indexOf(':') + 1).replaceFirst("^attr/", "");
        return themed(framework ? "android:" + r : r);
    }

    public Entry byId(int id) {
        return byId.get(id);
    }

    public Entry byName(String type, String name) {
        Entry e = byName.get(type + "/" + name);
        return e != null || !type.equals("mipmap") ? e : byName.get("drawable/" + name);
    }

    /** The entry for id when it has the given type, otherwise Resources.NotFoundException. */
    public Entry require(String type, int id, String what) {
        Entry e = byId.get(id);
        if (e == null || !e.type.equals(type) || (e.value == null && !type.equals("drawable")))
            throw new Resources.NotFoundException(what + " #0x" + Integer.toHexString(id));
        return e;
    }

    /** Resolves "@string/x", "@color/x", "@dimen/x", "@integer/x" and "@bool/x"; everything else is returned as is. */
    public String resolve(String raw) {
        String v = raw;
        for (int depth = 0; depth < 10 && v != null && v.startsWith("@"); depth++) {
            String ref = v.substring(1);
            boolean framework = ref.startsWith("android:");
            ref = ref.substring(ref.indexOf(':') + 1);
            int slash = ref.indexOf('/');
            if (slash < 0) return v;
            String type = ref.substring(0, slash);
            if (!Arrays.asList("string", "color", "dimen", "integer", "bool").contains(type)) return v;
            Object next = null;
            if (framework) next = FRAMEWORK.get(ref);
            else {
                Entry e = byName.get(ref);
                if (e != null) next = e.value;
                else if (ref.endsWith("_behavior")) next = "com.google.android.material." + ref.substring(ref.indexOf('/') + 1);
            }
            if (next == null) {
                if (active()) LabRuntime.warn("Kaynak bulunamadı: " + v);
                return v;
            }
            v = LabJson.str(next);
        }
        return v;
    }

    private static boolean active() {
        return LabRuntime.active;
    }

    /** "@id/x", "@+id/x", "@drawable/x" ... to the integer id. */
    public int idOf(String ref, int def) {
        if (ref == null || !ref.startsWith("@")) return def;
        String r = ref.substring(1).replaceFirst("^\\+", "");
        if (r.startsWith("android:")) {
            r = r.substring(8);
            int slash = r.indexOf('/');
            try {
                return slash < 0 ? def : Class.forName("android.R$" + r.substring(0, slash)).getField(r.substring(slash + 1)).getInt(null);
            } catch (ReflectiveOperationException e) {
                return def;
            }
        }
        r = r.substring(r.indexOf(':') + 1);
        int slash = r.indexOf('/');
        Entry e = slash < 0 ? null : byName(r.substring(0, slash), r.substring(slash + 1));
        return e == null ? def : e.id;
    }

    /** "@drawable/x" notation for an id, or null when it is unknown. */
    public String ref(int id) {
        Entry e = byId.get(id);
        if (e == null) return null;
        return e.name.startsWith("android:") ? "@android:" + e.type + "/" + e.name.substring(8) : "@" + e.type + "/" + e.name;
    }

    public String idName(int id) {
        Entry e = byId.get(id);
        return e == null || !e.type.equals("id") ? "" : e.name.replace("android:", "");
    }

    /** A colour or drawable id as an attribute value: the colour itself, or "@drawable/x". */
    public String visual(int id) {
        Entry e = byId.get(id);
        if (e == null) throw new Resources.NotFoundException("Resource ID #0x" + Integer.toHexString(id));
        return resolve(ref(id));
    }
}
