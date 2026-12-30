package android.graphics;

import java.util.List;

public class LinearGradient extends Shader {
    private final List<Object> stops;

    public LinearGradient(float x0, float y0, float x1, float y1, int[] colors, float[] positions, TileMode tile) { stops = stops("linear", new float[]{x0, y0, x1, y1}, tile, colors, positions); }
    public LinearGradient(float x0, float y0, float x1, float y1, int color0, int color1, TileMode tile) { this(x0, y0, x1, y1, new int[]{color0, color1}, null, tile); }
    @Override public List<Object> labStops() { return stops; }
}
