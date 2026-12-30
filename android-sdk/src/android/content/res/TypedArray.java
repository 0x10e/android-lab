package android.content.res;

import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.util.AttributeSet;
import android.util.TypedValue;
import com.lab.LabAttrs;
import com.lab.LabFormat;
import com.lab.LabJson;
import com.lab.LabResources;
import com.lab.LabRuntime;

import java.util.List;
import java.util.Map;

/** The values of some attributes: from the layout, then the style of the view, the default style and the theme. */
public class TypedArray implements AutoCloseable {
    /** As written: "@dimen/x", "12dp", "bold"; null when nothing gives a value. */
    private final String[] values;
    private final LabResources.Entry[] attrs;
    private boolean recycled;

    TypedArray(AttributeSet set, int[] ids, int defStyleAttr, int defStyleRes, boolean theme) {
        LabAttrs own = LabAttrs.of(set);
        LabResources res = LabRuntime.res;
        values = new String[ids.length];
        attrs = new LabResources.Entry[ids.length];
        LabResources.Entry fallback = defStyleAttr == 0 ? null : res.byId(defStyleAttr);
        String defStyle = fallback == null ? null : res.themed(fallback.name);
        String defRes = defStyleRes == 0 ? null : res.ref(defStyleRes);
        for (int i = 0; i < ids.length; i++) {
            LabResources.Entry e = attrs[i] = res.byId(ids[i]);
            if (e == null) continue;
            String v = null;
            if (own != null) {
                v = own.raw(e.name.startsWith("android:") ? e.name : "app:" + e.name);
                if (v == null) v = res.styled(own.raw("style"), e.name);
            }
            if (v == null) v = res.styled(defStyle, e.name);
            if (v == null) v = res.styled(defRes, e.name);
            if (v == null && theme) v = res.themed(e.name);
            if (v != null && v.startsWith("?")) v = res.attribute(v);
            values[i] = "@null".equals(v) ? null : v;
        }
    }

    TypedArray(List<Object> items) {
        values = new String[items.size()];
        attrs = new LabResources.Entry[values.length];
        for (int i = 0; i < values.length; i++) values[i] = LabJson.str(items.get(i));
    }

    private String at(int i) {
        if (recycled) throw new RuntimeException("Cannot make calls to a recycled instance!");
        return values[i];
    }

    /** With "@string/x" and friends replaced by what they stand for. */
    private String value(int i) {
        String v = at(i);
        return v == null ? null : LabRuntime.res.resolve(v);
    }

    private static UnsupportedOperationException wrong(String what, String v) { return new UnsupportedOperationException("Can't convert value to " + what + ": " + v); }

    public int length() { return values.length; }
    public boolean hasValue(int index) { return at(index) != null; }
    public boolean hasValueOrEmpty(int index) { return at(index) != null; }

    public int getIndexCount() {
        int n = 0;
        for (String v : values) if (v != null) n++;
        return n;
    }

    public int getIndex(int at) {
        for (int i = 0, n = 0; i < values.length; i++) if (values[i] != null && n++ == at) return i;
        return 0;
    }

    public CharSequence getText(int index) { return getString(index); }
    public String getString(int index) { String v = value(index); return v == null ? null : LabFormat.unescape(v); }
    public String getNonResourceString(int index) { String v = at(index); return v == null || v.startsWith("@") ? null : v; }
    public boolean getBoolean(int index, boolean def) { String v = value(index); return v == null ? def : v.equals("true") || !v.equals("false") && getInt(index, 0) != 0; }

    public int getInt(int index, int def) {
        String v = value(index);
        if (v == null || v.isEmpty()) return def;
        Map<String, Object> names = attrs[index] == null || attrs[index].value == null ? Map.of() : LabJson.map(attrs[index].value);
        int out = 0;
        for (String part : v.split("\\|")) {
            String p = part.trim();
            Integer c;
            if (names.containsKey(p)) out |= number(LabJson.str(names.get(p)), def);
            else if (p.equals("true") || p.equals("false")) out |= p.equals("true") ? 1 : 0;
            else if (p.startsWith("#") && (c = LabFormat.parseColor(p)) != null) out |= c;
            else out |= number(p, def);
        }
        return out;
    }

    private static int number(String s, int def) {
        try {
            return s.startsWith("0x") ? (int) Long.parseLong(s.substring(2), 16) : (int) Double.parseDouble(s);
        } catch (NumberFormatException e) {
            return def;
        }
    }

    public int getInteger(int index, int def) { return getInt(index, def); }

    public float getFloat(int index, float def) {
        String v = value(index);
        if (v == null) return def;
        try { return Float.parseFloat(v.trim()); } catch (NumberFormatException e) { return def; }
    }

    public int getColor(int index, int def) {
        String v = value(index);
        if (v == null) return def;
        Integer c = LabFormat.parseColor(v);
        if (c != null) return c;
        // A list of colours in res/color, for example.
        if (v.startsWith("@")) return def;
        throw wrong("color", v);
    }

    public ColorStateList getColorStateList(int index) { return at(index) == null ? null : ColorStateList.valueOf(getColor(index, 0)); }

    public float getDimension(int index, float def) {
        String v = value(index);
        if (v == null) return def;
        if (!v.trim().matches("-?[0-9.]+(px|dp|dip|sp|pt|in|mm)?")) throw wrong("dimension", v);
        return LabFormat.px(v, def);
    }

    public int getDimensionPixelOffset(int index, int def) { return at(index) == null ? def : (int) getDimension(index, def); }

    public int getDimensionPixelSize(int index, int def) {
        if (at(index) == null) return def;
        float f = getDimension(index, def);
        int r = Math.round(f);
        return r != 0 || f == 0 ? r : f > 0 ? 1 : -1;
    }

    public int getLayoutDimension(int index, String name) {
        String v = value(index);
        if (v == null) throw new UnsupportedOperationException("You must supply a " + name + " attribute.");
        return getLayoutDimension(index, 0);
    }

    public int getLayoutDimension(int index, int def) { String v = value(index); return v == null ? def : LabFormat.parseSize(v, def); }

    public float getFraction(int index, int base, int pbase, float def) {
        String v = value(index);
        if (v == null || !v.contains("%")) return def;
        return Float.parseFloat(v.substring(0, v.indexOf('%')).trim()) / 100 * (v.endsWith("%p") ? pbase : base);
    }

    public int getResourceId(int index, int def) { return LabRuntime.res.idOf(at(index), def); }
    public int getSourceResourceId(int index, int def) { return getResourceId(index, def); }
    public Drawable getDrawable(int index) { String v = value(index); return v == null ? null : Drawable.labParse(v); }
    public CharSequence[] getTextArray(int index) { int id = getResourceId(index, 0); return id == 0 ? null : Resources.getSystem().getTextArray(id); }
    public Typeface getFont(int index) { return at(index) == null ? null : Typeface.create(at(index), Typeface.NORMAL); }
    public Resources getResources() { return Resources.getSystem(); }
    public String getPositionDescription() { return "Android Lab"; }
    public int getType(int index) { TypedValue t = peekValue(index); return t == null ? TypedValue.TYPE_NULL : t.type; }
    public boolean getValue(int index, TypedValue out) { return at(index) != null && fill(out, at(index)); }
    public TypedValue peekValue(int index) { TypedValue t = new TypedValue(); return getValue(index, t) ? t : null; }
    public void recycle() { if (recycled) throw new RuntimeException(this + " recycled twice!"); recycled = true; }
    @Override public void close() { recycle(); }

    /** Describes a value the way the system does; false when there is none. */
    static boolean fill(TypedValue out, String raw) {
        if (raw == null) return false;
        out.resourceId = LabRuntime.res.idOf(raw, 0);
        String v = LabRuntime.res.resolve(raw).trim();
        out.string = v;
        Integer c = LabFormat.parseColor(v);
        if (c != null) { out.type = TypedValue.TYPE_INT_COLOR_ARGB8; out.data = c; }
        else if (v.matches("-?[0-9.]+(px|dp|dip|sp|pt|in|mm)")) { out.type = TypedValue.TYPE_DIMENSION; out.labPixels = LabFormat.px(v, 0); out.data = Math.round(out.labPixels) << 8; }
        else if (v.equals("true") || v.equals("false")) { out.type = TypedValue.TYPE_INT_BOOLEAN; out.data = v.equals("true") ? 1 : 0; }
        else if (v.matches("-?\\d+")) { out.type = TypedValue.TYPE_INT_DEC; out.data = Integer.parseInt(v); }
        else if (v.matches("-?\\d*\\.\\d+")) { out.type = TypedValue.TYPE_FLOAT; out.data = Float.floatToIntBits(Float.parseFloat(v)); }
        else out.type = v.startsWith("@") && out.resourceId != 0 ? TypedValue.TYPE_REFERENCE : TypedValue.TYPE_STRING;
        return true;
    }
}
