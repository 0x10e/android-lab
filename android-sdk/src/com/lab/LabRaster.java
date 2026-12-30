package com.lab;

import android.graphics.BitmapShader;
import android.graphics.Color;
import android.graphics.DashPathEffect;
import android.graphics.Paint;
import android.graphics.Shader;

import java.awt.AlphaComposite;
import java.awt.BasicStroke;
import java.awt.Composite;
import java.awt.Font;
import java.awt.Graphics2D;
import java.awt.LinearGradientPaint;
import java.awt.MultipleGradientPaint;
import java.awt.RadialGradientPaint;
import java.awt.RenderingHints;
import java.awt.Shape;
import java.awt.TexturePaint;
import java.awt.font.GlyphVector;
import java.awt.geom.AffineTransform;
import java.awt.geom.Area;
import java.awt.geom.Rectangle2D;
import java.awt.image.BufferedImage;
import java.util.ArrayList;
import java.util.List;

/** Draws into the pixels of a Bitmap. */
public final class LabRaster {
    private static final class Layer {
        Graphics2D g;
        BufferedImage image;
        /** Set when the layer has its own pixels. */
        Paint paint;
    }

    private final List<Layer> stack = new ArrayList<>();
    private Layer now = new Layer();

    public LabRaster(BufferedImage image) {
        now.image = image;
        now.g = hints(image.createGraphics());
    }

    private static Graphics2D hints(Graphics2D g) {
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g.setRenderingHint(RenderingHints.KEY_STROKE_CONTROL, RenderingHints.VALUE_STROKE_PURE);
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        return g;
    }

    public void save(Paint layer) {
        Layer n = new Layer();
        n.image = now.image;
        n.g = (Graphics2D) now.g.create();
        if (layer != null) {
            n.paint = new Paint(layer);
            n.image = new BufferedImage(now.image.getWidth(), now.image.getHeight(), BufferedImage.TYPE_INT_ARGB);
            n.g = hints(n.image.createGraphics());
            n.g.setTransform(now.g.getTransform());
            n.g.setClip(now.g.getClip());
        }
        stack.add(now);
        now = n;
    }

    public void restore() {
        Layer done = now;
        now = stack.remove(stack.size() - 1);
        done.g.dispose();
        if (done.paint == null) return;
        AffineTransform t = now.g.getTransform();
        now.g.setTransform(new AffineTransform());
        now.g.setComposite(composite(done.paint));
        now.g.drawImage(done.image, 0, 0, null);
        now.g.setTransform(t);
    }

    public void transform(AffineTransform t) { now.g.transform(t); }
    public void setTransform(AffineTransform t) { now.g.setTransform(t); }

    public void clip(Shape s, boolean out) {
        if (!out) { now.g.clip(s); return; }
        Shape old = now.g.getClip();
        Area a = new Area(old != null ? old : new Rectangle2D.Float(-1e5f, -1e5f, 2e5f, 2e5f));
        a.subtract(new Area(s));
        now.g.setClip(a);
    }

    private static Composite composite(Paint p) {
        int rule = AlphaComposite.SRC_OVER;
        if (p != null) switch (p.labMode()) {
            case CLEAR: rule = AlphaComposite.CLEAR; break;
            case SRC: rule = AlphaComposite.SRC; break;
            case DST: rule = AlphaComposite.DST; break;
            case DST_OVER: rule = AlphaComposite.DST_OVER; break;
            case SRC_IN: rule = AlphaComposite.SRC_IN; break;
            case DST_IN: rule = AlphaComposite.DST_IN; break;
            case SRC_OUT: rule = AlphaComposite.SRC_OUT; break;
            case DST_OUT: rule = AlphaComposite.DST_OUT; break;
            case SRC_ATOP: rule = AlphaComposite.SRC_ATOP; break;
            case DST_ATOP: rule = AlphaComposite.DST_ATOP; break;
            case XOR: rule = AlphaComposite.XOR; break;
            case SRC_OVER: break;
            default: LabRuntime.warn("PorterDuff.Mode." + p.labMode() + " is drawn as SRC_OVER in a Bitmap on the virtual phone / sanal telefonda Bitmap üzerinde SRC_OVER gibi çizilir.");
        }
        return AlphaComposite.getInstance(rule, 1f);
    }

    private static java.awt.Color color(int argb) { return new java.awt.Color(argb, true); }

    /** The colour, gradient or picture a shape is filled with. */
    private static java.awt.Paint ink(Paint p) {
        Shader s = p.getShader();
        int own = LabPen.filter(p.getColor(), p.getColorFilter());
        if (s == null) return color(own);
        if (s instanceof BitmapShader) {
            BufferedImage img = ((BitmapShader) s).labBitmap.labPixels();
            Rectangle2D at = new Rectangle2D.Float(0, 0, img.getWidth(), img.getHeight());
            if (s.labLocal() != null) at = s.labLocal().labTransform().createTransformedShape(at).getBounds2D();
            return new TexturePaint(img, at);
        }
        List<Object> v = s.labStops();
        List<Object> at = LabJson.list(v.get(1)), cs = LabJson.list(v.get(3)), ps = LabJson.list(v.get(4));
        float[] f = new float[cs.size()];
        java.awt.Color[] c = new java.awt.Color[f.length];
        for (int i = 0; i < f.length; i++) {
            int argb = (Integer) cs.get(i);
            c[i] = color(((argb >>> 24) * (p.getColor() >>> 24) / 255 << 24) | (argb & 0xFFFFFF));
            f[i] = Math.max(i == 0 ? 0 : Math.nextUp(f[i - 1]), Math.min(1 - (f.length - 1 - i) * 1e-5f, (Float) ps.get(i)));
        }
        MultipleGradientPaint.CycleMethod cycle = v.get(2).equals("repeat") ? MultipleGradientPaint.CycleMethod.REPEAT : v.get(2).equals("mirror") ? MultipleGradientPaint.CycleMethod.REFLECT : MultipleGradientPaint.CycleMethod.NO_CYCLE;
        AffineTransform local = s.labLocal() == null ? new AffineTransform() : s.labLocal().labTransform();
        java.awt.geom.Point2D a = new java.awt.geom.Point2D.Float((Float) at.get(0), (Float) at.get(1));
        if (v.get(0).equals("radial")) return new RadialGradientPaint(a, (Float) at.get(2), a, f, c, cycle, MultipleGradientPaint.ColorSpaceType.SRGB, local);
        if (v.get(0).equals("linear")) {
            java.awt.geom.Point2D b = new java.awt.geom.Point2D.Float((Float) at.get(2), (Float) at.get(3));
            return a.equals(b) ? c[c.length - 1] : new LinearGradientPaint(a, b, f, c, cycle, MultipleGradientPaint.ColorSpaceType.SRGB, local);
        }
        LabRuntime.warn("SweepGradient is drawn in one colour in a Bitmap on the virtual phone / sanal telefonda Bitmap üzerinde tek renk çizilir.");
        return c[0];
    }

    private void ready(Paint p) {
        now.g.setComposite(composite(p));
        now.g.setPaint(ink(p));
        now.g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, p.isAntiAlias() ? RenderingHints.VALUE_ANTIALIAS_ON : RenderingHints.VALUE_ANTIALIAS_OFF);
    }

    private static BasicStroke pen(Paint p) {
        int cap = p.getStrokeCap() == Paint.Cap.ROUND ? BasicStroke.CAP_ROUND : p.getStrokeCap() == Paint.Cap.SQUARE ? BasicStroke.CAP_SQUARE : BasicStroke.CAP_BUTT;
        int join = p.getStrokeJoin() == Paint.Join.ROUND ? BasicStroke.JOIN_ROUND : p.getStrokeJoin() == Paint.Join.BEVEL ? BasicStroke.JOIN_BEVEL : BasicStroke.JOIN_MITER;
        float w = Math.max(1, p.getStrokeWidth());
        if (!(p.getPathEffect() instanceof DashPathEffect)) return new BasicStroke(w, cap, join, Math.max(1, p.getStrokeMiter()));
        DashPathEffect d = (DashPathEffect) p.getPathEffect();
        return new BasicStroke(w, cap, join, Math.max(1, p.getStrokeMiter()), d.labIntervals, Math.max(0, d.labPhase));
    }

    /** The shadow has a hard edge here. */
    private void shadow(Paint p, Runnable draw) {
        if (p.labShadow() == null) return;
        Paint s = new Paint(p);
        s.clearShadowLayer();
        s.setShader(null);
        s.setColor(Color.alpha(p.labShadowColor()) == 255 ? (p.labShadowColor() & 0xFFFFFF) | (p.getAlpha() << 24) : p.labShadowColor());
        AffineTransform t = now.g.getTransform();
        now.g.translate(p.labShadow()[1], p.labShadow()[2]);
        ready(s);
        draw.run();
        now.g.setTransform(t);
    }

    public void shape(Shape s, Paint p) {
        if (p.getStyle() != Paint.Style.STROKE) fill(s, p);
        if (p.getStyle() != Paint.Style.FILL) stroke(s, p);
    }

    public void fill(Shape s, Paint p) {
        shadow(p, () -> now.g.fill(s));
        ready(p);
        now.g.fill(s);
    }

    public void stroke(Shape s, Paint p) {
        now.g.setStroke(pen(p));
        shadow(p, () -> now.g.draw(s));
        ready(p);
        now.g.draw(s);
    }

    public void fillAll(Paint p) {
        AffineTransform t = now.g.getTransform();
        ready(p);
        if (p.getShader() == null) now.g.setTransform(new AffineTransform());
        now.g.fill(p.getShader() == null ? new Rectangle2D.Float(0, 0, now.image.getWidth(), now.image.getHeight()) : new Rectangle2D.Float(-1e5f, -1e5f, 2e5f, 2e5f));
        now.g.setTransform(t);
    }

    public void image(BufferedImage img, Rectangle2D src, Rectangle2D dst, Paint p) {
        BufferedImage from = img;
        if (p != null && p.getColorFilter() != null) {
            from = new BufferedImage(img.getWidth(), img.getHeight(), BufferedImage.TYPE_INT_ARGB);
            for (int y = 0; y < img.getHeight(); y++) for (int x = 0; x < img.getWidth(); x++) from.setRGB(x, y, LabPen.filter(img.getRGB(x, y), p.getColorFilter()));
        }
        Composite c = composite(p);
        now.g.setComposite(p == null || p.getAlpha() == 255 ? c : ((AlphaComposite) c).derive(p.getAlpha() / 255f));
        now.g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, p != null && !p.isFilterBitmap() && dst.getWidth() > src.getWidth() * 2 ? RenderingHints.VALUE_INTERPOLATION_NEAREST_NEIGHBOR : RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        AffineTransform t = now.g.getTransform();
        now.g.translate(dst.getX(), dst.getY());
        now.g.scale(dst.getWidth() / src.getWidth(), dst.getHeight() / src.getHeight());
        now.g.drawImage(from, 0, 0, (int) Math.round(src.getWidth()), (int) Math.round(src.getHeight()), (int) src.getMinX(), (int) src.getMinY(), (int) Math.round(src.getMaxX()), (int) Math.round(src.getMaxY()), null);
        now.g.setTransform(t);
    }

    public void text(String text, float x, float y, float width, Paint p) {
        if (text.isEmpty()) return;
        String family = p.getTypeface() == null ? "" : p.getTypeface().labFamily();
        try {
            int style = (p.getTypeface() != null && p.getTypeface().isBold() || p.isFakeBoldText() ? Font.BOLD : 0) | (p.getTypeface() != null && p.getTypeface().isItalic() ? Font.ITALIC : 0);
            Font font = new Font(family.contains("mono") ? Font.MONOSPACED : family.equals("serif") ? Font.SERIF : Font.SANS_SERIF, style, 1).deriveFont(p.getTextSize());
            GlyphVector v = font.createGlyphVector(now.g.getFontRenderContext(), text);
            double natural = v.getLogicalBounds().getWidth();
            AffineTransform t = AffineTransform.getTranslateInstance(x, y);
            if (natural > 0) t.scale(width / natural, 1);
            Area ink = new Area(t.createTransformedShape(v.getOutline()));
            float line = Math.max(1, p.getTextSize() / 18);
            if (p.isUnderlineText()) ink.add(new Area(new Rectangle2D.Float(x, y + p.getTextSize() * 0.11f, width, line)));
            if (p.isStrikeThruText()) ink.add(new Area(new Rectangle2D.Float(x, y - p.getTextSize() * 0.28f, width, line)));
            shape(ink, p);
        } catch (RuntimeException | Error e) {
            LabRuntime.warn("Text cannot be drawn into a Bitmap here: Java has no fonts on this computer / Bu bilgisayarda Java yazı tipi bulamadı, Bitmap üzerine yazı çizilemiyor.");
        }
    }
}
