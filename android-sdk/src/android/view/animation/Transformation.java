package android.view.animation;

import android.graphics.Matrix;

public class Transformation {
    public static final int TYPE_IDENTITY = 0;
    public static final int TYPE_ALPHA = 1;
    public static final int TYPE_MATRIX = 2;
    public static final int TYPE_BOTH = 3;

    protected Matrix mMatrix = new Matrix();
    protected float mAlpha = 1;

    public void clear() { mMatrix.reset(); mAlpha = 1; }
    public Matrix getMatrix() { return mMatrix; }
    public void setAlpha(float alpha) { mAlpha = alpha; }
    public float getAlpha() { return mAlpha; }
    public void set(Transformation t) { mAlpha = t.mAlpha; mMatrix.set(t.mMatrix); }
    public void compose(Transformation t) { mAlpha *= t.mAlpha; mMatrix.preConcat(t.mMatrix); }
}
