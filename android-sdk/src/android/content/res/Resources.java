package android.content.res;

import android.graphics.drawable.Drawable;
import android.util.AttributeSet;
import android.util.DisplayMetrics;
import android.util.TypedValue;
import com.lab.LabFormat;
import com.lab.LabJson;
import com.lab.LabResources;
import com.lab.LabRuntime;

import java.util.List;

public class Resources {
    private static final Resources INSTANCE = new Resources();

    public static class NotFoundException extends RuntimeException {
        public NotFoundException() { }
        public NotFoundException(String name) { super(name); }
    }

    public final class Theme {
        Theme() { }

        public TypedArray obtainStyledAttributes(int[] attrs) { return new TypedArray(null, attrs, 0, 0, true); }
        public TypedArray obtainStyledAttributes(int resid, int[] attrs) { return new TypedArray(null, attrs, 0, resid, false); }
        public TypedArray obtainStyledAttributes(AttributeSet set, int[] attrs, int defStyleAttr, int defStyleRes) { return new TypedArray(set, attrs, defStyleAttr, defStyleRes, true); }
        public void applyStyle(int resId, boolean force) { }
        public Resources getResources() { return Resources.this; }

        public boolean resolveAttribute(int resid, TypedValue out, boolean resolveRefs) {
            LabResources.Entry e = LabRuntime.res.byId(resid);
            String v = e == null || !e.type.equals("attr") ? null : LabRuntime.res.themed(e.name);
            return v != null && TypedArray.fill(out, v);
        }
    }

    public TypedArray obtainAttributes(AttributeSet set, int[] attrs) { return new TypedArray(set, attrs, 0, 0, false); }

    public TypedArray obtainTypedArray(int id) { return new TypedArray(LabJson.list(LabRuntime.res.require("array", id, "Array resource ID").value)); }

    public void getValue(int id, TypedValue out, boolean resolveRefs) { if (!TypedArray.fill(out, LabRuntime.res.ref(id))) throw new NotFoundException("Resource ID #0x" + Integer.toHexString(id)); }

    public float getFloat(int id) { return number("dimen", id); }

    private Resources() {
    }

    public static Resources getSystem() {
        return INSTANCE;
    }

    public final Theme newTheme() {
        return new Theme();
    }

    private static String text(String type, int id, String what) {
        LabRuntime.res.require(type, id, what);
        return LabRuntime.res.resolve(LabRuntime.res.ref(id));
    }

    private static float number(String type, int id) {
        String s = text(type, id, "Resource ID");
        try {
            return s.startsWith("0x") ? Integer.decode(s) : Float.parseFloat(s.trim());
        } catch (NumberFormatException e) {
            throw new NotFoundException("Resource ID #0x" + Integer.toHexString(id) + " type is not valid: " + s);
        }
    }

    public String getString(int id) { return text("string", id, "String resource ID"); }
    public String getString(int id, Object... formatArgs) { return String.format(getString(id), formatArgs); }
    public CharSequence getText(int id) { return getString(id); }
    public int getInteger(int id) { return Math.round(number("integer", id)); }
    public boolean getBoolean(int id) { return "true".equals(text("bool", id, "Resource ID")); }

    public int getColor(int id) {
        Integer c = LabFormat.parseColor(text("color", id, "Resource ID"));
        if (c == null) throw new NotFoundException("Resource ID #0x" + Integer.toHexString(id) + " is not a color");
        return c;
    }

    public int getColor(int id, Theme theme) { return getColor(id); }
    public ColorStateList getColorStateList(int id) { return ColorStateList.valueOf(getColor(id)); }
    public ColorStateList getColorStateList(int id, Theme theme) { return getColorStateList(id); }
    public float getDimension(int id) { return LabFormat.px(text("dimen", id, "Resource ID"), 0); }
    public int getDimensionPixelSize(int id) { return Math.round(getDimension(id)); }
    public int getDimensionPixelOffset(int id) { return (int) getDimension(id); }

    public Drawable getDrawable(int id) {
        LabResources.Entry e = LabRuntime.res.byId(id);
        if (e == null || !(e.type.equals("drawable") || e.type.equals("color"))) throw new NotFoundException("Resource ID #0x" + Integer.toHexString(id));
        return Drawable.labParse(LabRuntime.res.visual(id));
    }

    public Drawable getDrawable(int id, Theme theme) { return getDrawable(id); }

    public String[] getStringArray(int id) {
        List<Object> items = LabJson.list(LabRuntime.res.require("array", id, "String array resource ID").value);
        String[] out = new String[items.size()];
        for (int i = 0; i < out.length; i++) out[i] = LabRuntime.res.resolve(LabJson.str(items.get(i)));
        return out;
    }

    public CharSequence[] getTextArray(int id) { return getStringArray(id); }

    public int[] getIntArray(int id) {
        String[] s = getStringArray(id);
        int[] out = new int[s.length];
        for (int i = 0; i < s.length; i++) {
            Integer c = LabFormat.parseColor(s[i]);
            out[i] = c != null ? c : LabJson.integer(s[i], 0);
        }
        return out;
    }

    public DisplayMetrics getDisplayMetrics() {
        DisplayMetrics m = new DisplayMetrics();
        m.widthPixels = LabRuntime.landscape ? LabFormat.SCREEN_H : LabFormat.SCREEN_W;
        m.heightPixels = LabRuntime.landscape ? LabFormat.SCREEN_W : LabFormat.SCREEN_H;
        m.density = LabFormat.DENSITY;
        m.scaledDensity = LabFormat.DENSITY;
        m.densityDpi = 420;
        m.xdpi = 420;
        m.ydpi = 420;
        return m;
    }

    public Configuration getConfiguration() { return new Configuration(); }

    public int getIdentifier(String name, String defType, String defPackage) {
        String n = name.substring(name.indexOf(':') + 1);
        String type = defType;
        if (n.indexOf('/') > 0) {
            type = n.substring(0, n.indexOf('/'));
            n = n.substring(n.indexOf('/') + 1);
        }
        if ("android".equals(defPackage)) return LabRuntime.res.idOf("@android:" + type + "/" + n, 0);
        LabResources.Entry e = LabRuntime.res.byName(type, n);
        return e == null ? 0 : e.id;
    }

    public final AssetManager getAssets() { return AssetManager.get(); }

    /** Files in res/raw, and pictures. */
    public AssetFileDescriptor openRawResourceFd(int id) {
        try {
            java.io.File f = new java.io.File(rawFile(id));
            return new AssetFileDescriptor(android.os.ParcelFileDescriptor.open(f, android.os.ParcelFileDescriptor.MODE_READ_ONLY), 0, f.length());
        } catch (java.io.FileNotFoundException x) {
            throw new NotFoundException("Resource ID #0x" + Integer.toHexString(id));
        }
    }

    private static String rawFile(int id) {
        LabResources.Entry e = LabRuntime.res.byId(id);
        Object file = e == null ? null : e.type.equals("raw") ? e.value : e.type.equals("drawable") ? LabJson.map(e.value).get("file") : null;
        if (file == null) throw new NotFoundException("Resource ID #0x" + Integer.toHexString(id));
        return LabJson.str(file);
    }

    public java.io.InputStream openRawResource(int id) {
        try {
            return new java.io.FileInputStream(rawFile(id));
        } catch (java.io.FileNotFoundException x) {
            throw new NotFoundException("File " + rawFile(id) + " from resource ID #0x" + Integer.toHexString(id));
        }
    }

    private static LabResources.Entry entry(int id) {
        LabResources.Entry e = LabRuntime.res.byId(id);
        if (e == null) throw new NotFoundException("Unable to find resource ID #0x" + Integer.toHexString(id));
        return e;
    }

    public String getResourceEntryName(int id) { return entry(id).name.replace("android:", ""); }
    public String getResourceTypeName(int id) { return entry(id).type; }
    public String getResourcePackageName(int id) { return entry(id).name.startsWith("android:") ? "android" : LabRuntime.packageName; }
    public String getResourceName(int id) { return LabRuntime.packageName + ":" + entry(id).type + "/" + getResourceEntryName(id); }
}
