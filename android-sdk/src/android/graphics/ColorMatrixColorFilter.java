package android.graphics;

public class ColorMatrixColorFilter extends ColorFilter {
    public final float[] labMatrix;

    public ColorMatrixColorFilter(ColorMatrix matrix) { this(matrix.getArray()); }
    public ColorMatrixColorFilter(float[] array) { labMatrix = array.clone(); }
}
