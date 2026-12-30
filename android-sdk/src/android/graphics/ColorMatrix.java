package android.graphics;

public class ColorMatrix {
    private final float[] m = new float[20];

    public ColorMatrix() { reset(); }
    public ColorMatrix(float[] src) { set(src); }
    public ColorMatrix(ColorMatrix src) { set(src.m); }
    public final float[] getArray() { return m; }
    public void set(float[] src) { System.arraycopy(src, 0, m, 0, 20); }
    public void set(ColorMatrix src) { set(src.m); }
    public void reset() { java.util.Arrays.fill(m, 0); m[0] = m[6] = m[12] = m[18] = 1; }
    public void setScale(float r, float g, float b, float a) { reset(); m[0] = r; m[6] = g; m[12] = b; m[18] = a; }

    public void setSaturation(float sat) {
        reset();
        float inv = 1 - sat, r = 0.213f * inv, g = 0.715f * inv, b = 0.072f * inv;
        m[0] = r + sat; m[1] = g; m[2] = b;
        m[5] = r; m[6] = g + sat; m[7] = b;
        m[10] = r; m[11] = g; m[12] = b + sat;
    }

    public void setConcat(ColorMatrix a, ColorMatrix b) {
        float[] x = a.m.clone(), y = b.m.clone();
        for (int row = 0; row < 4; row++) for (int col = 0; col < 5; col++) {
            float s = col == 4 ? x[row * 5 + 4] : 0;
            for (int k = 0; k < 4; k++) s += x[row * 5 + k] * y[k * 5 + col];
            m[row * 5 + col] = s;
        }
    }

    public void preConcat(ColorMatrix prematrix) { setConcat(this, prematrix); }
    public void postConcat(ColorMatrix postmatrix) { setConcat(postmatrix, this); }
}
