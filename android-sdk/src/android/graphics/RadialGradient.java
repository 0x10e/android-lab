package android.graphics;

import java.util.List;

public class RadialGradient extends Shader {
    private final List<Object> stops;

    public RadialGradient(float centerX, float centerY, float radius, int[] colors, float[] stopsAt, TileMode tileMode) {
        if (radius <= 0) throw new IllegalArgumentException("ending radius must be > 0");
        stops = stops("radial", new float[]{centerX, centerY, radius}, tileMode, colors, stopsAt);
    }

    public RadialGradient(float centerX, float centerY, float radius, int centerColor, int edgeColor, TileMode tileMode) { this(centerX, centerY, radius, new int[]{centerColor, edgeColor}, null, tileMode); }
    @Override public List<Object> labStops() { return stops; }
}
