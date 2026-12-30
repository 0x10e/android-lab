package android.graphics.drawable;

import android.content.res.ColorStateList;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PixelFormat;
import android.graphics.RadialGradient;
import android.graphics.Rect;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.SweepGradient;
import com.lab.LabFormat;
import com.lab.LabJson;
import com.lab.LabRuntime;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** A shape with a colour or gradient, round corners and a border: also what a shape file becomes. */
public class GradientDrawable extends Drawable {
    public static final int RECTANGLE = 0;
    public static final int OVAL = 1;
    public static final int LINE = 2;
    public static final int RING = 3;
    public static final int LINEAR_GRADIENT = 0;
    public static final int RADIAL_GRADIENT = 1;
    public static final int SWEEP_GRADIENT = 2;

    public enum Orientation { TOP_BOTTOM, TR_BL, RIGHT_LEFT, BR_TL, BOTTOM_TOP, BL_TR, LEFT_RIGHT, TL_BR }

    /** The file it comes from, while nobody changed it. */
    private String ref;
    private int shape;
    private int color;
    private int[] colors;
    private Orientation orientation = Orientation.TOP_BOTTOM;
    private int type;
    private float gradientRadius;
    private float[] radii = new float[8];
    private int strokeWidth, strokeColor;
    private float dashWidth, dashGap;
    private int width = -1, height = -1;
    private int alpha = 255;

    public GradientDrawable() { }

    public GradientDrawable(Orientation orientation, int[] colors) {
        this.orientation = orientation;
        this.colors = colors;
    }

    GradientDrawable(String ref, Map<String, Object> file) {
        Map<String, Object> m = LabJson.map(file.get("shape"));
        String s = part(m, "shape", "shape");
        shape = "oval".equals(s) ? OVAL : "line".equals(s) ? LINE : "ring".equals(s) ? RING : RECTANGLE;
        color = argb(part(m, "solid", "color"));
        float r = px(part(m, "corners", "radius"), 0);
        String[] corner = {"topLeftRadius", "topRightRadius", "bottomRightRadius", "bottomLeftRadius"};
        for (int i = 0; i < 8; i++) radii[i] = px(part(m, "corners", corner[i / 2]), r);
        strokeWidth = Math.round(px(part(m, "stroke", "width"), 0));
        strokeColor = argb(part(m, "stroke", "color"));
        dashWidth = px(part(m, "stroke", "dashWidth"), 0);
        dashGap = px(part(m, "stroke", "dashGap"), 0);
        width = Math.round(px(part(m, "size", "width"), -1));
        height = Math.round(px(part(m, "size", "height"), -1));
        if (m.containsKey("gradient")) {
            String mid = part(m, "gradient", "centerColor");
            colors = mid == null ? new int[]{argb(part(m, "gradient", "startColor")), argb(part(m, "gradient", "endColor"))}
                : new int[]{argb(part(m, "gradient", "startColor")), argb(mid), argb(part(m, "gradient", "endColor"))};
            Orientation[] by = {Orientation.LEFT_RIGHT, Orientation.BL_TR, Orientation.BOTTOM_TOP, Orientation.BR_TL, Orientation.RIGHT_LEFT, Orientation.TR_BL, Orientation.TOP_BOTTOM, Orientation.TL_BR};
            orientation = by[Math.floorMod(LabJson.integer(part(m, "gradient", "angle"), 0), 360) / 45];
            String t = part(m, "gradient", "type");
            type = "radial".equals(t) ? RADIAL_GRADIENT : "sweep".equals(t) ? SWEEP_GRADIENT : LINEAR_GRADIENT;
            gradientRadius = px(part(m, "gradient", "gradientRadius"), 0);
        }
        this.ref = ref;
    }

    private static String part(Map<String, Object> m, String tag, String attr) {
        Object v = LabJson.map(m.get(tag)).get(attr);
        return v == null ? null : LabRuntime.res.resolve(v.toString());
    }

    private static float px(String s, float def) { return LabFormat.px(s, def); }
    private static int argb(String s) { Integer c = LabFormat.parseColor(s); return c == null ? 0 : c; }

    private void changed() { ref = null; invalidateSelf(); }

    public void setColor(int argb) { color = argb; colors = null; changed(); }
    public void setColor(ColorStateList c) { setColor(c == null ? 0 : c.getDefaultColor()); }
    public ColorStateList getColor() { return ColorStateList.valueOf(color); }
    public void setColors(int[] colors) { this.colors = colors; changed(); }
    public int[] getColors() { return colors == null ? null : colors.clone(); }
    public void setOrientation(Orientation orientation) { this.orientation = orientation; changed(); }
    public Orientation getOrientation() { return orientation; }
    public void setGradientType(int gradient) { type = gradient; changed(); }
    public void setGradientRadius(float radius) { gradientRadius = radius; changed(); }
    public void setShape(int shape) { this.shape = shape; changed(); }
    public int getShape() { return shape; }
    public void setCornerRadius(float radius) { Arrays.fill(radii, radius); changed(); }
    public float getCornerRadius() { return radii[0]; }
    public void setCornerRadii(float[] radii) { this.radii = radii == null ? new float[8] : radii.clone(); changed(); }
    public void setStroke(int width, int color) { setStroke(width, color, 0, 0); }
    public void setStroke(int width, ColorStateList color) { setStroke(width, color.getDefaultColor()); }
    public void setStroke(int width, int color, float dashWidth, float dashGap) { strokeWidth = width; strokeColor = color; this.dashWidth = dashWidth; this.dashGap = dashGap; changed(); }
    public void setSize(int width, int height) { this.width = width; this.height = height; changed(); }

    @Override
    public String labXml() {
        if (ref != null && labTint == null && alpha == 255) return ref;
        int fill = labTint != null ? labTint : color;
        Map<String, Object> m = new LinkedHashMap<>();
        if (shape == OVAL) m.put("oval", true);
        m.put("color", LabFormat.color(fill));
        if (colors != null && labTint == null) {
            List<Object> c = new ArrayList<>();
            for (int x : colors) c.add(LabFormat.color(x));
            m.put("colors", c);
            m.put("angle", new int[]{180, 225, 270, 315, 0, 45, 90, 135}[orientation.ordinal()]);
            if (type != LINEAR_GRADIENT) m.put("type", type == RADIAL_GRADIENT ? "radial" : "sweep");
        }
        List<Object> r = new ArrayList<>();
        for (float x : radii) r.add(x / LabFormat.DENSITY);
        m.put("radii", r);
        if (strokeWidth > 0) {
            m.put("stroke", strokeWidth / LabFormat.DENSITY);
            m.put("strokeColor", LabFormat.color(strokeColor));
            if (dashWidth > 0) m.put("dash", true);
        }
        if (alpha != 255) m.put("alpha", alpha / 255f);
        return "@lab/draw?" + LabJson.write(new StringBuilder(), m);
    }

    private Shader shader(Rect b) {
        if (type == RADIAL_GRADIENT) return new RadialGradient(b.exactCenterX(), b.exactCenterY(), Math.max(1, gradientRadius > 0 ? gradientRadius : b.width() / 2f), colors, null, Shader.TileMode.CLAMP);
        if (type == SWEEP_GRADIENT) return new SweepGradient(b.exactCenterX(), b.exactCenterY(), colors, null);
        float l = b.left, t = b.top, r = b.right, o = b.bottom;
        float[][] at = {{l, t, l, o}, {r, t, l, o}, {r, t, l, t}, {r, o, l, t}, {l, o, l, t}, {l, o, r, t}, {l, t, r, t}, {l, t, r, o}};
        float[] p = at[orientation.ordinal()];
        return new LinearGradient(p[0], p[1], p[2], p[3], colors, null, Shader.TileMode.CLAMP);
    }

    @Override
    public void draw(Canvas canvas) {
        Rect b = getBounds();
        RectF r = new RectF(b);
        r.inset(strokeWidth / 2f, strokeWidth / 2f);
        Path path = new Path();
        if (shape == OVAL) path.addOval(r, Path.Direction.CW);
        else path.addRoundRect(r, radii, Path.Direction.CW);
        Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
        p.setColor(labTint != null ? labTint : colors != null ? 0xFF000000 : color);
        if (colors != null && colors.length > 1 && labTint == null) p.setShader(shader(b));
        p.setAlpha(p.getAlpha() * alpha / 255);
        if (p.getAlpha() > 0) canvas.drawPath(path, p);
        if (strokeWidth <= 0) return;
        Paint s = new Paint(Paint.ANTI_ALIAS_FLAG);
        s.setStyle(Paint.Style.STROKE);
        s.setStrokeWidth(strokeWidth);
        s.setColor(strokeColor);
        if (dashWidth > 0) s.setPathEffect(new android.graphics.DashPathEffect(new float[]{dashWidth, Math.max(1, dashGap)}, 0));
        canvas.drawPath(path, s);
    }

    @Override public int getAlpha() { return alpha; }
    @Override public void setAlpha(int alpha) { this.alpha = alpha; invalidateSelf(); }
    @Override public void setColorFilter(ColorFilter filter) { labTintBy(filter); }
    @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    @Override public int getIntrinsicWidth() { return width; }
    @Override public int getIntrinsicHeight() { return height; }
}
