package com.lab;

import android.graphics.BitmapShader;
import android.graphics.BlurMaskFilter;
import android.graphics.ColorFilter;
import android.graphics.ColorMatrixColorFilter;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffColorFilter;
import android.graphics.Shader;

import java.awt.Shape;
import java.awt.geom.AffineTransform;
import java.awt.geom.Path2D;
import java.awt.geom.PathIterator;
import java.util.LinkedHashMap;
import java.util.Map;

/** Collects what onDraw() draws; the browser repeats it on a canvas. */
public final class LabPen {
    private static final int MAX = 3_000_000;

    private final StringBuilder ops = new StringBuilder("[");
    private final Map<String, Integer> paints = new LinkedHashMap<>();
    private Paint last;
    private int lastStamp;
    private int lastIndex;
    private boolean full;

    /** Starts one drawing step: ["name", ... */
    public LabPen op(String name) {
        if (ops.length() > MAX && !full) {
            full = true;
            LabRuntime.warn("onDraw() draws too much for the virtual phone; the rest is left out / onDraw() çok fazla şey çiziyor, kalanı gösterilmiyor.");
        }
        if (ops.length() > 1) ops.append(',');
        ops.append("[\"").append(name).append('"');
        return this;
    }

    public LabPen add(float... values) {
        for (float v : values) number(ops.append(','), v);
        return this;
    }

    public LabPen add(String text) {
        LabJson.quote(ops.append(','), text);
        return this;
    }

    public LabPen add(AffineTransform t) {
        double[] m = new double[6];
        t.getMatrix(m);
        for (double v : m) ops.append(',').append(Double.isNaN(v) || Double.isInfinite(v) ? 0 : Math.round(v * 1e6) / 1e6);
        return this;
    }

    public LabPen add(Paint p) {
        ops.append(',');
        if (p == null) ops.append(-1);
        else if (p == last && p.labStamp() == lastStamp) ops.append(lastIndex);
        else {
            Integer i = paints.computeIfAbsent(style(p), k -> paints.size());
            last = p;
            lastStamp = p.labStamp();
            lastIndex = i;
            ops.append(lastIndex);
        }
        return this;
    }

    public void end() {
        ops.append(']');
    }

    public boolean full() {
        return full;
    }

    /** {"w":..,"h":..,"ops":[...],"paints":[...]}; null when nothing was drawn. */
    public String json(int width, int height) {
        if (ops.length() == 1 || ops.toString().equals("[[\"=\"]")) return null;
        return "{\"w\":" + width + ",\"h\":" + height + ",\"ops\":" + ops + "],\"paints\":[" + String.join(",", paints.keySet()) + "]}";
    }

    /** At most two decimals and never NaN, which JSON does not know. */
    static void number(StringBuilder sb, float v) {
        if (Float.isNaN(v) || Float.isInfinite(v)) { sb.append(0); return; }
        if (Math.abs(v) > 1e7f) { sb.append(v > 0 ? 10000000 : -10000000); return; }
        long n = Math.round(v * 100.0);
        if (n < 0) { sb.append('-'); n = -n; }
        sb.append(n / 100);
        int rest = (int) (n % 100);
        if (rest == 0) return;
        sb.append('.');
        if (rest < 10) sb.append('0');
        sb.append(rest % 10 == 0 ? rest / 10 : rest);
    }

    /** SVG path data. */
    public static String data(Shape shape) {
        StringBuilder sb = new StringBuilder();
        float[] c = new float[6];
        for (PathIterator it = shape.getPathIterator(null); !it.isDone(); it.next()) {
            int k = it.currentSegment(c);
            int n = k == PathIterator.SEG_CUBICTO ? 6 : k == PathIterator.SEG_QUADTO ? 4 : k == PathIterator.SEG_CLOSE ? 0 : 2;
            sb.append(k == PathIterator.SEG_CUBICTO ? 'C' : k == PathIterator.SEG_QUADTO ? 'Q' : k == PathIterator.SEG_CLOSE ? 'Z' : k == PathIterator.SEG_MOVETO ? 'M' : 'L');
            for (int i = 0; i < n; i++) {
                if (i > 0) sb.append(' ');
                number(sb, c[i]);
            }
        }
        return sb.toString();
    }

    /** A rectangle whose corners have their own radii: x and y for each, from the top left with the clock. */
    public static Path2D round(float l, float t, float r, float b, float[] q) {
        final float k = 0.5523f;
        Path2D.Float p = new Path2D.Float();
        p.moveTo(l + q[0], t);
        p.lineTo(r - q[2], t);
        p.curveTo(r - q[2] + q[2] * k, t, r, t + q[3] - q[3] * k, r, t + q[3]);
        p.lineTo(r, b - q[5]);
        p.curveTo(r, b - q[5] + q[5] * k, r - q[4] + q[4] * k, b, r - q[4], b);
        p.lineTo(l + q[6], b);
        p.curveTo(l + q[6] - q[6] * k, b, l, b - q[7] + q[7] * k, l, b - q[7]);
        p.lineTo(l, t + q[1]);
        p.curveTo(l, t + q[1] - q[1] * k, l + q[0] - q[0] * k, t, l + q[0], t);
        p.closePath();
        return p;
    }

    private static String style(Paint p) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("c", filter(p.getColor(), p.getColorFilter()));
        if (p.getStyle() != Paint.Style.FILL) m.put("s", p.getStyle() == Paint.Style.STROKE ? 1 : 2);
        if (p.getStrokeWidth() != 0) m.put("w", p.getStrokeWidth());
        if (p.getStrokeCap() != Paint.Cap.BUTT) m.put("cap", p.getStrokeCap() == Paint.Cap.ROUND ? "round" : "square");
        if (p.getStrokeJoin() != Paint.Join.MITER) m.put("join", p.getStrokeJoin() == Paint.Join.ROUND ? "round" : "bevel");
        m.put("ts", p.getTextSize());
        String font = p.getTypeface() == null ? "" : p.getTypeface().labFamily();
        if (!font.isEmpty() && !font.equals("normal") && !font.equals("sans")) m.put("font", font);
        if (p.getTypeface() != null && p.getTypeface().isBold() || p.isFakeBoldText()) m.put("b", 1);
        if (p.getTypeface() != null && p.getTypeface().isItalic() || p.getTextSkewX() < 0) m.put("i", 1);
        if (p.isUnderlineText()) m.put("u", 1);
        if (p.isStrikeThruText()) m.put("st", 1);
        if (p.getXfermode() != null && p.labMode() != PorterDuff.Mode.SRC_OVER) m.put("x", p.labMode().name());
        if (p.getPathEffect() instanceof DashPathEffect) {
            DashPathEffect d = (DashPathEffect) p.getPathEffect();
            m.put("d", list(d.labIntervals));
            m.put("dp", d.labPhase);
        }
        if (p.getMaskFilter() instanceof BlurMaskFilter) m.put("blur", ((BlurMaskFilter) p.getMaskFilter()).labRadius);
        if (p.labShadow() != null) m.put("sd", list(p.labShadow()));
        if (p.labShadow() != null) m.put("sc", p.labShadowColor());
        ColorFilter f = p.getColorFilter();
        if (f instanceof ColorMatrixColorFilter) m.put("cm", list(((ColorMatrixColorFilter) f).labMatrix));
        else if (f instanceof PorterDuffColorFilter) m.put("cf", java.util.Arrays.<Object>asList(((PorterDuffColorFilter) f).labColor, ((PorterDuffColorFilter) f).labMode.name()));
        Shader s = p.getShader();
        if (s instanceof BitmapShader) {
            BitmapShader b = (BitmapShader) s;
            m.put("sh", java.util.Arrays.<Object>asList("bitmap", b.labBitmap.labRef(), b.labBitmap.getWidth(), b.labBitmap.getHeight(), b.labX.name(), b.labY.name()));
        } else if (s != null && s.labStops() != null) {
            m.put("sh", s.labStops());
        }
        if (s != null && s.labLocal() != null) {
            double[] v = new double[6];
            s.labLocal().labTransform().getMatrix(v);
            java.util.List<Object> l = new java.util.ArrayList<>();
            for (double d : v) l.add(d);
            m.put("lm", l);
        }
        return LabJson.write(new StringBuilder(), m).toString();
    }

    private static java.util.List<Object> list(float[] v) {
        java.util.List<Object> l = new java.util.ArrayList<>();
        for (float f : v) l.add(f);
        return l;
    }

    /** The colour after a colour filter. */
    public static int filter(int color, ColorFilter f) {
        if (f instanceof ColorMatrixColorFilter) {
            float[] m = ((ColorMatrixColorFilter) f).labMatrix;
            int out = 0;
            for (int row = 0; row < 4; row++) {
                float v = m[row * 5] * (color >> 16 & 255) + m[row * 5 + 1] * (color >> 8 & 255) + m[row * 5 + 2] * (color & 255) + m[row * 5 + 3] * (color >>> 24) + m[row * 5 + 4];
                out |= Math.max(0, Math.min(255, Math.round(v))) << (row == 0 ? 16 : row == 1 ? 8 : row == 2 ? 0 : 24);
            }
            return out;
        }
        if (!(f instanceof PorterDuffColorFilter)) return color;
        int c = ((PorterDuffColorFilter) f).labColor;
        float sa = (c >>> 24) / 255f, da = (color >>> 24) / 255f;
        switch (((PorterDuffColorFilter) f).labMode) {
            case CLEAR: return 0;
            case DST: return color;
            case SRC: return c;
            case SRC_IN: return (Math.round(255 * sa * da) << 24) | (c & 0xFFFFFF);
            case MULTIPLY: {
                int out = Math.round(255 * sa * da) << 24;
                for (int s = 0; s <= 16; s += 8) out |= Math.round((c >> s & 255) * (color >> s & 255) / 255f) << s;
                return out;
            }
            default: {
                // SRC_ATOP and the rest: the filter colour over the colour, where there is one.
                int out = color & 0xFF000000;
                for (int s = 0; s <= 16; s += 8) out |= Math.round((c >> s & 255) * sa + (color >> s & 255) * (1 - sa)) << s;
                return out;
            }
        }
    }

    /* ---------- text widths ---------- */

    /** Advance widths of Roboto Regular for the characters 32 to 126, in 1/2048 of the text size. */
    private static final int[] WIDTHS = {
        507, 527, 655, 1261, 1150, 1500, 1273, 357, 700, 712, 882, 1161, 402, 565, 539, 844,
        1150, 1150, 1150, 1150, 1150, 1150, 1150, 1150, 1150, 1150, 496, 433, 1041, 1124, 1070, 967,
        1839, 1336, 1275, 1333, 1343, 1164, 1132, 1395, 1460, 557, 1130, 1284, 1102, 1788, 1460, 1408,
        1292, 1408, 1261, 1215, 1222, 1328, 1303, 1817, 1284, 1230, 1226, 543, 840, 543, 856, 924,
        633, 1114, 1149, 1072, 1155, 1085, 711, 1149, 1128, 497, 489, 1038, 497, 1795, 1130, 1168,
        1149, 1164, 694, 1056, 669, 1129, 992, 1538, 1015, 969, 1015, 693, 499, 693, 1393
    };

    /** Width of one character in 1/2048 of the text size. */
    public static float advance(int cp, String family, boolean bold) {
        if (family != null && family.contains("mono")) return 1229;
        float w;
        int c = cp;
        if (c > 126) {
            String base = java.text.Normalizer.normalize(new String(Character.toChars(c)), java.text.Normalizer.Form.NFD);
            c = c == 0x131 ? 'i' : base.codePointAt(0);
        }
        if (c < 32) return 0;
        if (c <= 126) w = WIDTHS[c - 32];
        else if (Character.getType(c) == Character.NON_SPACING_MARK) return 0;
        else if (c >= 0x1F000 || c >= 0x2600 && c < 0x27C0) return 2550;
        else if (c >= 0x2E80) return 2048;
        else w = 1150;
        if (family != null && family.contains("serif") && !family.contains("sans")) w *= 1.04f;
        return bold ? w * 1.025f : w;
    }
}
