package android.graphics;

import java.awt.geom.AffineTransform;
import java.awt.geom.NoninvertibleTransformException;

/** Moves, turns and scales drawings. Perspective is not supported. */
public class Matrix {
    public static final int MSCALE_X = 0;
    public static final int MSKEW_X = 1;
    public static final int MTRANS_X = 2;
    public static final int MSKEW_Y = 3;
    public static final int MSCALE_Y = 4;
    public static final int MTRANS_Y = 5;
    public static final int MPERSP_0 = 6;
    public static final int MPERSP_1 = 7;
    public static final int MPERSP_2 = 8;

    public enum ScaleToFit { FILL, START, CENTER, END }

    private final AffineTransform t = new AffineTransform();

    public Matrix() { }
    public Matrix(Matrix src) { set(src); }

    public final AffineTransform labTransform() { return t; }

    private static AffineTransform around(AffineTransform a, float px, float py) {
        AffineTransform r = AffineTransform.getTranslateInstance(px, py);
        r.concatenate(a);
        r.translate(-px, -py);
        return r;
    }

    private static AffineTransform turn(float degrees) { return AffineTransform.getRotateInstance(Math.toRadians(degrees)); }

    public boolean isIdentity() { return t.isIdentity(); }
    public boolean isAffine() { return true; }
    public void set(Matrix src) { if (src == null) t.setToIdentity(); else t.setTransform(src.t); }
    public void reset() { t.setToIdentity(); }

    public void setTranslate(float dx, float dy) { t.setToTranslation(dx, dy); }
    public void setScale(float sx, float sy) { t.setToScale(sx, sy); }
    public void setScale(float sx, float sy, float px, float py) { t.setTransform(around(AffineTransform.getScaleInstance(sx, sy), px, py)); }
    public void setRotate(float degrees) { t.setTransform(turn(degrees)); }
    public void setRotate(float degrees, float px, float py) { t.setTransform(around(turn(degrees), px, py)); }
    public void setSkew(float kx, float ky) { t.setToShear(kx, ky); }
    public boolean setConcat(Matrix a, Matrix b) { AffineTransform r = new AffineTransform(a.t); r.concatenate(b.t); t.setTransform(r); return true; }

    public boolean preTranslate(float dx, float dy) { t.translate(dx, dy); return true; }
    public boolean preScale(float sx, float sy) { t.scale(sx, sy); return true; }
    public boolean preScale(float sx, float sy, float px, float py) { t.concatenate(around(AffineTransform.getScaleInstance(sx, sy), px, py)); return true; }
    public boolean preRotate(float degrees) { t.concatenate(turn(degrees)); return true; }
    public boolean preRotate(float degrees, float px, float py) { t.concatenate(around(turn(degrees), px, py)); return true; }
    public boolean preSkew(float kx, float ky) { t.shear(kx, ky); return true; }
    public boolean preConcat(Matrix other) { t.concatenate(other.t); return true; }

    public boolean postTranslate(float dx, float dy) { t.preConcatenate(AffineTransform.getTranslateInstance(dx, dy)); return true; }
    public boolean postScale(float sx, float sy) { t.preConcatenate(AffineTransform.getScaleInstance(sx, sy)); return true; }
    public boolean postScale(float sx, float sy, float px, float py) { t.preConcatenate(around(AffineTransform.getScaleInstance(sx, sy), px, py)); return true; }
    public boolean postRotate(float degrees) { t.preConcatenate(turn(degrees)); return true; }
    public boolean postRotate(float degrees, float px, float py) { t.preConcatenate(around(turn(degrees), px, py)); return true; }
    public boolean postSkew(float kx, float ky) { t.preConcatenate(AffineTransform.getShearInstance(kx, ky)); return true; }
    public boolean postConcat(Matrix other) { t.preConcatenate(other.t); return true; }

    public boolean setRectToRect(RectF src, RectF dst, ScaleToFit stf) {
        if (src.isEmpty()) { reset(); return false; }
        float sx = dst.width() / src.width(), sy = dst.height() / src.height();
        float dx = 0, dy = 0;
        if (stf != ScaleToFit.FILL) {
            float s = Math.min(sx, sy);
            float part = stf == ScaleToFit.START ? 0 : stf == ScaleToFit.CENTER ? 0.5f : 1;
            dx = (dst.width() - src.width() * s) * part;
            dy = (dst.height() - src.height() * s) * part;
            sx = sy = s;
        }
        t.setTransform(sx, 0, 0, sy, dst.left + dx - src.left * sx, dst.top + dy - src.top * sy);
        return true;
    }

    public boolean invert(Matrix inverse) {
        try {
            inverse.t.setTransform(t.createInverse());
            return true;
        } catch (NoninvertibleTransformException e) {
            return false;
        }
    }

    public void mapPoints(float[] pts) { t.transform(pts, 0, pts, 0, pts.length / 2); }
    public void mapPoints(float[] dst, float[] src) { t.transform(src, 0, dst, 0, src.length / 2); }

    public boolean mapRect(RectF dst, RectF src) {
        float[] p = {src.left, src.top, src.right, src.top, src.right, src.bottom, src.left, src.bottom};
        mapPoints(p);
        dst.set(Math.min(Math.min(p[0], p[2]), Math.min(p[4], p[6])), Math.min(Math.min(p[1], p[3]), Math.min(p[5], p[7])),
            Math.max(Math.max(p[0], p[2]), Math.max(p[4], p[6])), Math.max(Math.max(p[1], p[3]), Math.max(p[5], p[7])));
        return t.getShearX() == 0 && t.getShearY() == 0;
    }

    public boolean mapRect(RectF rect) { return mapRect(rect, new RectF(rect)); }
    public float mapRadius(float radius) { return radius * (float) Math.sqrt(Math.abs(t.getDeterminant())); }

    public void getValues(float[] v) {
        v[0] = (float) t.getScaleX(); v[1] = (float) t.getShearX(); v[2] = (float) t.getTranslateX();
        v[3] = (float) t.getShearY(); v[4] = (float) t.getScaleY(); v[5] = (float) t.getTranslateY();
        v[6] = 0; v[7] = 0; v[8] = 1;
    }

    public void setValues(float[] v) { t.setTransform(v[0], v[3], v[1], v[4], v[2], v[5]); }
    @Override public boolean equals(Object o) { return o instanceof Matrix && ((Matrix) o).t.equals(t); }
    @Override public int hashCode() { return t.hashCode(); }
}
