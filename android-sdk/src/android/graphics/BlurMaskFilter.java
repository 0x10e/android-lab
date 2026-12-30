package android.graphics;

public class BlurMaskFilter extends MaskFilter {
    public enum Blur { NORMAL, SOLID, OUTER, INNER }

    public final float labRadius;

    public BlurMaskFilter(float radius, Blur style) {
        if (radius <= 0) throw new IllegalArgumentException("Radius must be greater than zero");
        labRadius = radius;
    }
}
