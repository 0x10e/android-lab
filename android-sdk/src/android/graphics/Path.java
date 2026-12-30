package android.graphics;

import com.lab.LabPen;

import java.awt.geom.AffineTransform;
import java.awt.geom.Arc2D;
import java.awt.geom.Area;
import java.awt.geom.Ellipse2D;
import java.awt.geom.Path2D;
import java.awt.geom.PathIterator;
import java.awt.geom.Point2D;
import java.awt.geom.Rectangle2D;
import java.awt.geom.RoundRectangle2D;

public class Path {
    public enum FillType { WINDING, EVEN_ODD, INVERSE_WINDING, INVERSE_EVEN_ODD }
    public enum Direction { CW, CCW }
    public enum Op { DIFFERENCE, INTERSECT, UNION, XOR, REVERSE_DIFFERENCE }

    private final Path2D.Float p = new Path2D.Float();
    private FillType fill = FillType.WINDING;

    public Path() { }
    public Path(Path src) { if (src != null) set(src); }

    public final Path2D labShape() { return p; }
    /** The path in the notation of SVG, which the browser draws. */
    public final String labData() { return LabPen.data(p); }

    public void set(Path src) {
        Path2D copy = new Path2D.Float(src.p);
        p.reset();
        p.append(copy, false);
        setFillType(src.fill);
    }

    public void reset() { p.reset(); setFillType(FillType.WINDING); }
    public void rewind() { p.reset(); }
    public boolean isEmpty() { return p.getCurrentPoint() == null; }
    public FillType getFillType() { return fill; }

    public void setFillType(FillType ft) {
        fill = ft;
        p.setWindingRule(ft == FillType.EVEN_ODD || ft == FillType.INVERSE_EVEN_ODD ? Path2D.WIND_EVEN_ODD : Path2D.WIND_NON_ZERO);
    }

    private Point2D at() {
        Point2D c = p.getCurrentPoint();
        if (c != null) return c;
        p.moveTo(0, 0);
        return p.getCurrentPoint();
    }

    public void moveTo(float x, float y) { p.moveTo(x, y); }
    public void lineTo(float x, float y) { at(); p.lineTo(x, y); }
    public void quadTo(float x1, float y1, float x2, float y2) { at(); p.quadTo(x1, y1, x2, y2); }
    public void cubicTo(float x1, float y1, float x2, float y2, float x3, float y3) { at(); p.curveTo(x1, y1, x2, y2, x3, y3); }
    public void rMoveTo(float dx, float dy) { Point2D c = at(); p.moveTo(c.getX() + dx, c.getY() + dy); }
    public void rLineTo(float dx, float dy) { Point2D c = at(); p.lineTo(c.getX() + dx, c.getY() + dy); }
    public void rQuadTo(float x1, float y1, float x2, float y2) { Point2D c = at(); p.quadTo(c.getX() + x1, c.getY() + y1, c.getX() + x2, c.getY() + y2); }
    public void rCubicTo(float x1, float y1, float x2, float y2, float x3, float y3) { Point2D c = at(); p.curveTo(c.getX() + x1, c.getY() + y1, c.getX() + x2, c.getY() + y2, c.getX() + x3, c.getY() + y3); }
    public void close() { if (!isEmpty()) p.closePath(); }

    /** Java counts angles against the clock, Android with it. */
    private static Arc2D arc(float l, float t, float r, float b, float start, float sweep) {
        return new Arc2D.Float(l, t, r - l, b - t, -start, -Math.max(-359.99f, Math.min(359.99f, sweep)), Arc2D.OPEN);
    }

    public void arcTo(RectF oval, float startAngle, float sweepAngle) { arcTo(oval, startAngle, sweepAngle, false); }
    public void arcTo(RectF o, float startAngle, float sweepAngle, boolean forceMoveTo) { arcTo(o.left, o.top, o.right, o.bottom, startAngle, sweepAngle, forceMoveTo); }
    public void arcTo(float l, float t, float r, float b, float startAngle, float sweepAngle, boolean forceMoveTo) { p.append(arc(l, t, r, b, startAngle, sweepAngle), !forceMoveTo && !isEmpty()); }
    public void addArc(RectF o, float startAngle, float sweepAngle) { addArc(o.left, o.top, o.right, o.bottom, startAngle, sweepAngle); }

    public void addArc(float l, float t, float r, float b, float startAngle, float sweepAngle) {
        if (Math.abs(sweepAngle) >= 360) p.append(new Ellipse2D.Float(l, t, r - l, b - t), false);
        else p.append(arc(l, t, r, b, startAngle, sweepAngle), false);
    }

    public void addRect(RectF r, Direction dir) { addRect(r.left, r.top, r.right, r.bottom, dir); }

    public void addRect(float l, float t, float r, float b, Direction dir) {
        p.moveTo(l, t);
        if (dir == Direction.CCW) { p.lineTo(l, b); p.lineTo(r, b); p.lineTo(r, t); }
        else { p.lineTo(r, t); p.lineTo(r, b); p.lineTo(l, b); }
        p.closePath();
    }

    public void addOval(RectF o, Direction dir) { addOval(o.left, o.top, o.right, o.bottom, dir); }

    public void addOval(float l, float t, float r, float b, Direction dir) {
        p.append(new Arc2D.Float(l, t, r - l, b - t, 0, dir == Direction.CCW ? 360 : -360, Arc2D.OPEN), false);
        p.closePath();
    }

    public void addCircle(float x, float y, float radius, Direction dir) { addOval(x - radius, y - radius, x + radius, y + radius, dir); }
    public void addRoundRect(RectF r, float rx, float ry, Direction dir) { addRoundRect(r.left, r.top, r.right, r.bottom, rx, ry, dir); }
    public void addRoundRect(float l, float t, float r, float b, float rx, float ry, Direction dir) { p.append(new RoundRectangle2D.Float(l, t, r - l, b - t, rx * 2, ry * 2), false); }

    public void addRoundRect(RectF r, float[] radii, Direction dir) {
        if (radii.length < 8) throw new ArrayIndexOutOfBoundsException("radii[] needs 8 values");
        p.append(LabPen.round(r.left, r.top, r.right, r.bottom, radii), false);
    }

    public void addPath(Path src) { p.append(new Path2D.Float(src.p), false); }
    public void addPath(Path src, float dx, float dy) { p.append(src.p.getPathIterator(AffineTransform.getTranslateInstance(dx, dy)), false); }
    public void addPath(Path src, Matrix matrix) { p.append(src.p.getPathIterator(matrix.labTransform()), false); }
    public void offset(float dx, float dy) { p.transform(AffineTransform.getTranslateInstance(dx, dy)); }
    public void transform(Matrix matrix) { p.transform(matrix.labTransform()); }

    public void transform(Matrix matrix, Path dst) {
        if (dst == null) { transform(matrix); return; }
        dst.set(this);
        dst.transform(matrix);
    }

    public void setLastPoint(float dx, float dy) {
        Path2D.Float next = new Path2D.Float(p.getWindingRule());
        float[] c = new float[6];
        for (PathIterator it = p.getPathIterator(null); !it.isDone(); ) {
            int k = it.currentSegment(c);
            it.next();
            int n = k == PathIterator.SEG_CUBICTO ? 4 : k == PathIterator.SEG_QUADTO ? 2 : 0;
            if (it.isDone()) { c[n] = dx; c[n + 1] = dy; }
            if (k == PathIterator.SEG_MOVETO) next.moveTo(c[0], c[1]);
            else if (k == PathIterator.SEG_LINETO) next.lineTo(c[0], c[1]);
            else if (k == PathIterator.SEG_QUADTO) next.quadTo(c[0], c[1], c[2], c[3]);
            else if (k == PathIterator.SEG_CUBICTO) next.curveTo(c[0], c[1], c[2], c[3], c[4], c[5]);
            else next.closePath();
        }
        p.reset();
        p.append(next, false);
    }

    public void computeBounds(RectF bounds, boolean exact) {
        Rectangle2D r = p.getBounds2D();
        bounds.set((float) r.getMinX(), (float) r.getMinY(), (float) r.getMaxX(), (float) r.getMaxY());
    }

    public final boolean op(Path path, Op op) { return op(new Path(this), path, op); }

    public final boolean op(Path path1, Path path2, Op op) {
        Area a = new Area(path1.p), b = new Area(path2.p);
        switch (op) {
            case DIFFERENCE: a.subtract(b); break;
            case INTERSECT: a.intersect(b); break;
            case UNION: a.add(b); break;
            case XOR: a.exclusiveOr(b); break;
            default: b.subtract(a); a = b; break;
        }
        p.reset();
        p.append(a, false);
        return true;
    }
}
