package android.graphics.drawable;

import android.content.res.ColorStateList;
import android.content.res.Resources;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.PixelFormat;
import android.graphics.PorterDuff;
import android.graphics.Rect;
import com.lab.LabFormat;
import com.lab.LabJson;
import com.lab.LabResources;
import com.lab.LabRuntime;

import java.io.InputStream;
import java.util.LinkedHashMap;
import java.util.Map;

/** Kept as XML notation (a colour, "@drawable/name" or "@lab/draw?{...}"); drawables of the app draw themselves. */
public abstract class Drawable {
    private final Rect bounds = new Rect();
    private Callback callback;
    private int[] state = new int[0];
    private int level;
    private boolean visible = true;
    protected Integer labTint;

    public interface Callback {
        void invalidateDrawable(Drawable who);
        void scheduleDrawable(Drawable who, Runnable what, long when);
        void unscheduleDrawable(Drawable who, Runnable what);
    }

    /** For the attributes of a view; null when only draw() knows how it looks. */
    public String labXml() { return null; }

    /** A drawable file that the browser draws. */
    public static class Named extends Drawable {
        protected final String ref;
        private final int w;
        private final int h;
        private int alpha = 255;

        public Named(String ref) { this(ref, null); }

        Named(String ref, Map<String, Object> m) {
            this.ref = ref;
            w = m == null || m.get("w") == null ? 63 : Math.round(LabFormat.px(LabRuntime.res.resolve(LabJson.str(m.get("w"))), 63));
            h = m == null || m.get("h") == null ? 63 : Math.round(LabFormat.px(LabRuntime.res.resolve(LabJson.str(m.get("h"))), 63));
        }

        @Override
        public String labXml() {
            if (labTint == null && alpha == 255) return ref;
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("ref", ref);
            if (labTint != null) m.put("tint", LabFormat.color(labTint));
            if (alpha != 255) m.put("alpha", alpha / 255f);
            return "@lab/draw?" + LabJson.write(new StringBuilder(), m);
        }

        @Override public void draw(Canvas canvas) { canvas.labDrawable(labXml(), getBounds(), 255); }
        @Override public void setAlpha(int alpha) { this.alpha = alpha; invalidateSelf(); }
        @Override public int getAlpha() { return alpha; }
        @Override public void setColorFilter(ColorFilter filter) { labTintBy(filter); }
        @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
        @Override public int getIntrinsicWidth() { return w; }
        @Override public int getIntrinsicHeight() { return h; }
    }

    public static Drawable labParse(String xml) {
        if (xml == null || xml.isEmpty() || xml.equals("@null")) return null;
        Integer c = LabFormat.parseColor(xml);
        if (c != null) return new ColorDrawable(c);
        LabResources.Entry e = xml.startsWith("@drawable/") || xml.startsWith("@mipmap/") ? LabRuntime.res.byName("drawable", xml.substring(xml.indexOf('/') + 1)) : null;
        Map<String, Object> m = e == null ? null : LabJson.map(e.value);
        switch (m == null ? "" : LabJson.str(m.get("kind"))) {
            case "bitmap":
                if (LabJson.str(m.get("file")).endsWith(".9.png")) return new NinePatchDrawable(e.id, m);
                return new BitmapDrawable(xml, BitmapFactory.decodeResource(null, e.id));
            case "shape": return new GradientDrawable(xml, m);
            case "animation-list": return new AnimationDrawable(m);
            case "vector": return new VectorDrawable(xml, m);
            case "selector": return new StateListDrawable(xml, m);
            case "layer-list": return new LayerDrawable(xml, m);
            case "ripple": return new RippleDrawable(xml, m);
            default: return new Named(xml, m);
        }
    }

    public static Drawable createFromPath(String pathName) {
        android.graphics.Bitmap b = BitmapFactory.decodeFile(pathName);
        return b == null ? null : new BitmapDrawable(Resources.getSystem(), b);
    }

    public static Drawable createFromStream(InputStream is, String srcName) {
        android.graphics.Bitmap b = BitmapFactory.decodeStream(is);
        return b == null ? null : new BitmapDrawable(Resources.getSystem(), b);
    }

    public abstract void draw(Canvas canvas);
    public abstract void setAlpha(int alpha);
    public abstract void setColorFilter(ColorFilter colorFilter);
    public abstract int getOpacity();

    public int getAlpha() { return 255; }
    public void setColorFilter(int color, PorterDuff.Mode mode) { setColorFilter(new android.graphics.PorterDuffColorFilter(color, mode)); }
    public void clearColorFilter() { setColorFilter(null); }

    protected final void labTintBy(ColorFilter f) {
        labTint = f instanceof android.graphics.PorterDuffColorFilter ? (Integer) ((android.graphics.PorterDuffColorFilter) f).labColor : null;
        invalidateSelf();
    }

    public void setTint(int tintColor) { labTint = tintColor; invalidateSelf(); }
    public void setTintList(ColorStateList tint) { labTint = tint == null ? null : (Integer) tint.getDefaultColor(); invalidateSelf(); }
    public void setTintMode(PorterDuff.Mode tintMode) { }

    public void setBounds(int left, int top, int right, int bottom) {
        if (bounds.left == left && bounds.top == top && bounds.right == right && bounds.bottom == bottom) return;
        bounds.set(left, top, right, bottom);
        onBoundsChange(bounds);
    }

    public void setBounds(Rect bounds) { setBounds(bounds.left, bounds.top, bounds.right, bounds.bottom); }
    public final Rect getBounds() { return bounds; }
    /** What several copies of a drawable share. */
    public abstract static class ConstantState {
        public abstract Drawable newDrawable();
        public Drawable newDrawable(Resources res) { return newDrawable(); }
        public Drawable newDrawable(Resources res, Resources.Theme theme) { return newDrawable(res); }
        public abstract int getChangingConfigurations();
        public boolean canApplyTheme() { return false; }
    }

    public ConstantState getConstantState() {
        String xml = labTint == null && getAlpha() == 255 ? labXml() : null;
        if (xml == null || !xml.startsWith("@drawable/") && !xml.startsWith("@mipmap/")) return null;
        return new ConstantState() {
            @Override public Drawable newDrawable() { return labParse(xml); }
            @Override public int getChangingConfigurations() { return 0; }
        };
    }

    public int getChangingConfigurations() { return 0; }
    public void setChangingConfigurations(int configs) { }
    public void setDither(boolean dither) { }
    public void setFilterBitmap(boolean filter) { }
    public boolean isFilterBitmap() { return true; }
    public void setAutoMirrored(boolean mirrored) { }
    public boolean isAutoMirrored() { return false; }
    public void setHotspot(float x, float y) { }
    public void setHotspotBounds(int left, int top, int right, int bottom) { }
    public void jumpToCurrentState() { }
    public Rect getDirtyBounds() { return getBounds(); }
    public void getOutline(android.graphics.Outline outline) { outline.setRect(getBounds()); }
    public static int resolveOpacity(int op1, int op2) { return op1 == op2 ? op1 : PixelFormat.TRANSLUCENT; }
    public final void copyBounds(Rect bounds) { bounds.set(this.bounds); }
    public final Rect copyBounds() { return new Rect(bounds); }
    protected void onBoundsChange(Rect bounds) { }

    public final void setCallback(Callback cb) { callback = cb; }
    public Callback getCallback() { return callback; }
    public void invalidateSelf() { if (callback != null) callback.invalidateDrawable(this); }
    public void scheduleSelf(Runnable what, long when) { if (callback != null) callback.scheduleDrawable(this, what, when); }
    public void unscheduleSelf(Runnable what) { if (callback != null) callback.unscheduleDrawable(this, what); }

    public boolean isStateful() { return false; }
    public boolean setState(int[] stateSet) { state = stateSet; return onStateChange(stateSet); }
    public int[] getState() { return state; }
    protected boolean onStateChange(int[] state) { return false; }
    public final boolean setLevel(int level) { if (this.level == level) return false; this.level = level; return onLevelChange(level); }
    public final int getLevel() { return level; }
    protected boolean onLevelChange(int level) { return false; }
    public boolean setVisible(boolean visible, boolean restart) { boolean changed = this.visible != visible; this.visible = visible; return changed; }
    public final boolean isVisible() { return visible; }
    public Drawable getCurrent() { return this; }
    public Drawable mutate() { return this; }
    public boolean getPadding(Rect padding) { padding.set(0, 0, 0, 0); return false; }
    public int getIntrinsicWidth() { return -1; }
    public int getIntrinsicHeight() { return -1; }
    public int getMinimumWidth() { return Math.max(0, getIntrinsicWidth()); }
    public int getMinimumHeight() { return Math.max(0, getIntrinsicHeight()); }
}
