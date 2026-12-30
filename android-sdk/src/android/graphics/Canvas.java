package android.graphics;

import com.lab.LabPen;
import com.lab.LabRaster;

import java.awt.Shape;
import java.awt.geom.AffineTransform;
import java.awt.geom.Arc2D;
import java.awt.geom.Ellipse2D;
import java.awt.geom.Line2D;
import java.awt.geom.Path2D;
import java.awt.geom.Point2D;
import java.awt.geom.Rectangle2D;
import java.awt.geom.RoundRectangle2D;
import java.util.ArrayList;
import java.util.List;

/** Draws into a bitmap, or records the drawing of a view for the browser. */
public class Canvas {
    public static final int ALL_SAVE_FLAG = 31;

    /** Of the canvas that a view is drawn on; null when a bitmap is behind it. */
    private LabPen pen;
    private LabRaster raster;
    private Bitmap bitmap;
    private boolean marked;
    private int width;
    private int height;

    private static final class State {
        AffineTransform matrix = new AffineTransform();
        Rectangle2D clip;
    }

    private final List<State> saved = new ArrayList<>();
    private State now = new State();

    public Canvas() { }

    public Canvas(Bitmap bitmap) {
        if (bitmap == null) throw new NullPointerException("Attempt to invoke virtual method 'boolean android.graphics.Bitmap.isMutable()' on a null object reference");
        setBitmap(bitmap);
    }

    public static Canvas labRecord(LabPen pen, int width, int height) {
        Canvas c = new Canvas();
        c.pen = pen;
        c.size(width, height);
        return c;
    }

    private void size(int w, int h) {
        width = w;
        height = h;
        saved.clear();
        now = new State();
        now.clip = new Rectangle2D.Float(0, 0, w, h);
    }

    public void setBitmap(Bitmap b) {
        bitmap = b;
        raster = null;
        if (b == null) return;
        b.labAlive("Canvas: trying to use a recycled bitmap");
        if (!b.isMutable()) throw new IllegalStateException("Immutable bitmap passed to Canvas constructor");
        size(b.getWidth(), b.getHeight());
        raster = new LabRaster(b.labPixels());
    }

    public final boolean labRecording() { return pen != null; }

    /** The text or picture of the widget itself, or the children, come here: between what is drawn before and after it. */
    public final void labContent() {
        if (pen == null || marked) return;
        marked = true;
        pen.op("=").end();
    }

    private boolean raster() {
        if (raster == null) return false;
        bitmap.labChanged();
        return true;
    }

    private boolean off() { return pen == null || pen.full(); }

    public int getWidth() { return width; }
    public int getHeight() { return height; }
    public int getDensity() { return 420; }
    public int getMaximumBitmapWidth() { return 32766; }
    public int getMaximumBitmapHeight() { return 32766; }
    public boolean isHardwareAccelerated() { return pen != null; }
    public boolean isOpaque() { return false; }

    /* ---------- state ---------- */

    public int save() {
        if (raster != null) raster.save(null);
        else if (!off()) pen.op("s").end();
        return push();
    }

    private int push() {
        saved.add(now);
        State n = new State();
        n.matrix = new AffineTransform(now.matrix);
        n.clip = now.clip;
        now = n;
        return saved.size();
    }

    public int save(int saveFlags) { return save(); }

    public int saveLayer(RectF bounds, Paint paint) {
        if (raster != null) raster.save(paint == null ? new Paint() : paint);
        else if (!off()) pen.op("sl").add(paint).end();
        return push();
    }

    public int saveLayer(RectF bounds, Paint paint, int saveFlags) { return saveLayer(bounds, paint); }
    public int saveLayer(float l, float t, float r, float b, Paint paint) { return saveLayer(null, paint); }
    public int saveLayer(float l, float t, float r, float b, Paint paint, int saveFlags) { return saveLayer(null, paint); }

    public int saveLayerAlpha(RectF bounds, int alpha) {
        Paint p = new Paint();
        p.setAlpha(alpha);
        return saveLayer(bounds, p);
    }

    public int saveLayerAlpha(float l, float t, float r, float b, int alpha) { return saveLayerAlpha(null, alpha); }

    public void restore() {
        if (saved.isEmpty()) throw new IllegalStateException("Underflow in restore - more restores than saves");
        now = saved.remove(saved.size() - 1);
        if (raster != null) { bitmap.labChanged(); raster.restore(); }
        else if (!off()) pen.op("R").end();
    }

    public int getSaveCount() { return saved.size() + 1; }

    public void restoreToCount(int saveCount) {
        if (saveCount < 1) throw new IllegalArgumentException("Underflow in restoreToCount - more restores than saves");
        while (getSaveCount() > saveCount) restore();
    }

    private void apply(AffineTransform t) {
        now.matrix.concatenate(t);
        if (raster != null) raster.transform(t);
        else if (!off()) pen.op("x").add(t).end();
    }

    public void translate(float dx, float dy) { apply(AffineTransform.getTranslateInstance(dx, dy)); }
    public void scale(float sx, float sy) { apply(AffineTransform.getScaleInstance(sx, sy)); }
    public final void scale(float sx, float sy, float px, float py) { translate(px, py); scale(sx, sy); translate(-px, -py); }
    public void rotate(float degrees) { apply(AffineTransform.getRotateInstance(Math.toRadians(degrees))); }
    public final void rotate(float degrees, float px, float py) { apply(AffineTransform.getRotateInstance(Math.toRadians(degrees), px, py)); }
    public void skew(float sx, float sy) { apply(AffineTransform.getShearInstance(sx, sy)); }
    public void concat(Matrix matrix) { if (matrix != null) apply(matrix.labTransform()); }

    public void setMatrix(Matrix matrix) {
        now.matrix = matrix == null ? new AffineTransform() : new AffineTransform(matrix.labTransform());
        if (raster != null) raster.setTransform(now.matrix);
        else if (!off()) pen.op("m").add(now.matrix).end();
    }

    public void getMatrix(Matrix ctm) { ctm.set(getMatrix()); }
    public final Matrix getMatrix() { Matrix m = new Matrix(); m.labTransform().setTransform(now.matrix); return m; }

    private boolean clip(Shape s, boolean out) {
        if (!out) now.clip = now.clip == null ? null : now.clip.createIntersection(now.matrix.createTransformedShape(s).getBounds2D());
        if (raster != null) raster.clip(s, out);
        else if (!off()) pen.op(out ? "co" : "cl").add(LabPen.data(s)).end();
        return now.clip == null || !now.clip.isEmpty();
    }

    private static Rectangle2D box(float l, float t, float r, float b) { return new Rectangle2D.Float(Math.min(l, r), Math.min(t, b), Math.abs(r - l), Math.abs(b - t)); }
    public boolean clipRect(float l, float t, float r, float b) { return clip(box(l, t, r, b), false); }
    public boolean clipRect(int l, int t, int r, int b) { return clip(box(l, t, r, b), false); }
    public boolean clipRect(Rect r) { return clipRect(r.left, r.top, r.right, r.bottom); }
    public boolean clipRect(RectF r) { return clipRect(r.left, r.top, r.right, r.bottom); }
    public boolean clipPath(Path path) { return clip(path.labShape(), false); }
    public boolean clipOutRect(float l, float t, float r, float b) { return clip(box(l, t, r, b), true); }
    public boolean clipOutRect(int l, int t, int r, int b) { return clip(box(l, t, r, b), true); }
    public boolean clipOutRect(Rect r) { return clipOutRect(r.left, r.top, r.right, r.bottom); }
    public boolean clipOutRect(RectF r) { return clipOutRect(r.left, r.top, r.right, r.bottom); }
    public boolean clipOutPath(Path path) { return clip(path.labShape(), true); }

    public boolean getClipBounds(Rect bounds) {
        Rectangle2D r = now.clip == null ? new Rectangle2D.Float(0, 0, width, height) : now.clip;
        try {
            r = now.matrix.createInverse().createTransformedShape(r).getBounds2D();
        } catch (java.awt.geom.NoninvertibleTransformException e) {
            r = new Rectangle2D.Float();
        }
        bounds.set((int) Math.floor(r.getMinX()), (int) Math.floor(r.getMinY()), (int) Math.ceil(r.getMaxX()), (int) Math.ceil(r.getMaxY()));
        return !r.isEmpty();
    }

    public final Rect getClipBounds() { Rect r = new Rect(); getClipBounds(r); return r; }
    public boolean quickReject(float l, float t, float r, float b) { return now.clip != null && !now.clip.intersects(now.matrix.createTransformedShape(box(l, t, r, b)).getBounds2D()); }
    public boolean quickReject(RectF r) { return quickReject(r.left, r.top, r.right, r.bottom); }

    /* ---------- shapes ---------- */

    private static void need(Object o, String what) {
        if (o == null) throw new NullPointerException("Attempt to read from a null " + what);
    }

    public void drawColor(int color) { drawColor(color, PorterDuff.Mode.SRC_OVER); }

    public void drawColor(int color, PorterDuff.Mode mode) {
        Paint p = new Paint();
        p.setColor(color);
        if (mode != PorterDuff.Mode.SRC_OVER) p.setXfermode(new PorterDuffXfermode(mode));
        drawPaint(p);
    }

    public void drawARGB(int a, int r, int g, int b) { drawColor(Color.argb(a, r, g, b)); }
    public void drawRGB(int r, int g, int b) { drawColor(Color.rgb(r, g, b)); }

    public void drawPaint(Paint paint) {
        need(paint, "Paint");
        if (raster()) raster.fillAll(paint);
        else if (!off()) pen.op("c").add(paint).end();
    }

    public void drawRect(float l, float t, float r, float b, Paint paint) {
        need(paint, "Paint");
        if (raster()) raster.shape(box(l, t, r, b), paint);
        else if (!off()) pen.op("r").add(l, t, r, b).add(paint).end();
    }

    public void drawRect(RectF r, Paint paint) { drawRect(r.left, r.top, r.right, r.bottom, paint); }
    public void drawRect(Rect r, Paint paint) { drawRect((float) r.left, r.top, r.right, r.bottom, paint); }
    public void drawRoundRect(RectF r, float rx, float ry, Paint paint) { drawRoundRect(r.left, r.top, r.right, r.bottom, rx, ry, paint); }

    public void drawRoundRect(float l, float t, float r, float b, float rx, float ry, Paint paint) {
        need(paint, "Paint");
        if (raster()) raster.shape(new RoundRectangle2D.Float(l, t, r - l, b - t, rx * 2, ry * 2), paint);
        else if (!off()) pen.op("rr").add(l, t, r, b, rx, ry).add(paint).end();
    }

    public void drawOval(float l, float t, float r, float b, Paint paint) {
        need(paint, "Paint");
        if (raster()) raster.shape(new Ellipse2D.Float(l, t, r - l, b - t), paint);
        else if (!off()) pen.op("o").add(l, t, r, b).add(paint).end();
    }

    public void drawOval(RectF r, Paint paint) { drawOval(r.left, r.top, r.right, r.bottom, paint); }
    public void drawCircle(float cx, float cy, float radius, Paint paint) { if (radius > 0) drawOval(cx - radius, cy - radius, cx + radius, cy + radius, paint); else need(paint, "Paint"); }
    public void drawArc(RectF r, float startAngle, float sweepAngle, boolean useCenter, Paint paint) { drawArc(r.left, r.top, r.right, r.bottom, startAngle, sweepAngle, useCenter, paint); }

    public void drawArc(float l, float t, float r, float b, float startAngle, float sweepAngle, boolean useCenter, Paint paint) {
        need(paint, "Paint");
        if (Math.abs(sweepAngle) >= 360) { drawOval(l, t, r, b, paint); return; }
        if (raster()) raster.shape(new Arc2D.Float(l, t, r - l, b - t, -startAngle, -sweepAngle, useCenter ? Arc2D.PIE : Arc2D.OPEN), paint);
        else if (!off()) pen.op("a").add(l, t, r, b, startAngle, sweepAngle, useCenter ? 1 : 0).add(paint).end();
    }

    public void drawLine(float x0, float y0, float x1, float y1, Paint paint) { drawLines(new float[]{x0, y0, x1, y1}, paint); }
    public void drawLines(float[] pts, Paint paint) { drawLines(pts, 0, pts.length, paint); }

    public void drawLines(float[] pts, int offset, int count, Paint paint) {
        need(paint, "Paint");
        for (int i = offset; i + 3 < offset + count; i += 4) {
            if (raster()) raster.stroke(new Line2D.Float(pts[i], pts[i + 1], pts[i + 2], pts[i + 3]), paint);
            else if (!off()) pen.op("l").add(pts[i], pts[i + 1], pts[i + 2], pts[i + 3]).add(paint).end();
        }
    }

    public void drawPoint(float x, float y, Paint paint) { drawPoints(new float[]{x, y}, paint); }
    public void drawPoints(float[] pts, Paint paint) { drawPoints(pts, 0, pts.length, paint); }

    public void drawPoints(float[] pts, int offset, int count, Paint paint) {
        need(paint, "Paint");
        float h = Math.max(1, paint.getStrokeWidth()) / 2;
        for (int i = offset; i + 1 < offset + count; i += 2) {
            Shape dot = paint.getStrokeCap() == Paint.Cap.ROUND ? new Ellipse2D.Float(pts[i] - h, pts[i + 1] - h, h * 2, h * 2) : box(pts[i] - h, pts[i + 1] - h, pts[i] + h, pts[i + 1] + h);
            if (raster()) raster.fill(dot, paint);
            else if (!off()) pen.op("pt").add(pts[i], pts[i + 1], h).add(paint).end();
        }
    }

    public void drawPath(Path path, Paint paint) {
        need(paint, "Paint");
        if (raster()) raster.shape(path.labShape(), paint);
        else if (!off()) pen.op("p").add(path.labData()).add(path.labShape().getWindingRule() == Path2D.WIND_EVEN_ODD ? 1 : 0).add(paint).end();
    }

    /* ---------- text ---------- */

    public void drawText(String text, float x, float y, Paint paint) {
        need(paint, "Paint");
        float w = paint.measureText(text);
        float left = paint.getTextAlign() == Paint.Align.CENTER ? x - w / 2 : paint.getTextAlign() == Paint.Align.RIGHT ? x - w : x;
        if (raster()) raster.text(text, left, y, w, paint);
        else if (!off()) pen.op("t").add(text).add(left, y, w).add(paint).end();
    }

    public void drawText(String text, int start, int end, float x, float y, Paint paint) { drawText(text.substring(start, end), x, y, paint); }
    public void drawText(CharSequence text, int start, int end, float x, float y, Paint paint) { drawText(text.subSequence(start, end).toString(), x, y, paint); }
    public void drawText(char[] text, int index, int count, float x, float y, Paint paint) { drawText(new String(text, index, count), x, y, paint); }

    public void drawTextOnPath(String text, Path path, float hOffset, float vOffset, Paint paint) {
        PathMeasure m = new PathMeasure(path, false);
        float free = m.getLength() - paint.measureText(text);
        float at = hOffset + (paint.getTextAlign() == Paint.Align.CENTER ? free / 2 : paint.getTextAlign() == Paint.Align.RIGHT ? free : 0);
        float[] pos = new float[2], tan = new float[2];
        Paint p = new Paint(paint);
        p.setTextAlign(Paint.Align.CENTER);
        for (int i = 0; i < text.length(); ) {
            String c = new String(Character.toChars(text.codePointAt(i)));
            float w = paint.measureText(c);
            i += c.length();
            at += w;
            if (at - w / 2 < 0 || at - w / 2 > m.getLength() || !m.getPosTan(at - w / 2, pos, tan)) continue;
            save();
            translate(pos[0], pos[1]);
            rotate((float) Math.toDegrees(Math.atan2(tan[1], tan[0])));
            drawText(c, 0, vOffset, p);
            restore();
        }
    }

    /* ---------- pictures ---------- */

    private void image(Bitmap b, Rectangle2D src, Rectangle2D dst, Paint paint) {
        b.labAlive("Canvas: trying to use a recycled bitmap");
        if (raster()) {
            raster.image(b.labPixels(), src, dst, paint);
            return;
        }
        if (off()) return;
        float w = b.getWidth(), h = b.getHeight();
        // The part of the picture as fractions, so that the browser may hold it in another size.
        AffineTransform part = new AffineTransform(src.getWidth() / w, 0, 0, src.getHeight() / h, src.getX() / w, src.getY() / h);
        pen.op("b").add(b.labRef()).add(part).add((float) dst.getMinX(), (float) dst.getMinY(), (float) dst.getMaxX(), (float) dst.getMaxY()).add(paint).end();
    }

    private static Rectangle2D whole(Bitmap b) { return new Rectangle2D.Float(0, 0, b.getWidth(), b.getHeight()); }

    public void drawBitmap(Bitmap bitmap, float left, float top, Paint paint) { image(bitmap, whole(bitmap), new Rectangle2D.Float(left, top, bitmap.getWidth(), bitmap.getHeight()), paint); }
    public void drawBitmap(Bitmap bitmap, Rect src, RectF dst, Paint paint) { image(bitmap, src == null ? whole(bitmap) : box(src.left, src.top, src.right, src.bottom), box(dst.left, dst.top, dst.right, dst.bottom), paint); }
    public void drawBitmap(Bitmap bitmap, Rect src, Rect dst, Paint paint) { drawBitmap(bitmap, src, new RectF(dst), paint); }

    public void drawBitmap(Bitmap bitmap, Matrix matrix, Paint paint) {
        save();
        concat(matrix);
        drawBitmap(bitmap, 0, 0, paint);
        restore();
    }

    /** A drawable that only the browser can draw: a vector or a shape file. */
    public final void labDrawable(String ref, Rect b, int alpha) {
        if (raster != null) {
            com.lab.LabRuntime.warn("A drawable from an XML file cannot be drawn into a Bitmap on the virtual phone / XML drawable sanal telefonda Bitmap üzerine çizilemiyor: " + ref);
            return;
        }
        if (!off()) pen.op("d").add(ref).add(b.left, b.top, b.right, b.bottom, alpha).end();
    }
}
