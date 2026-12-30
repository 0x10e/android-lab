package android.graphics;

import java.util.List;

public class SweepGradient extends Shader {
    private final List<Object> stops;

    public SweepGradient(float cx, float cy, int[] colors, float[] positions) { stops = stops("sweep", new float[]{cx, cy}, TileMode.CLAMP, colors, positions); }
    public SweepGradient(float cx, float cy, int color0, int color1) { this(cx, cy, new int[]{color0, color1}, null); }
    @Override public List<Object> labStops() { return stops; }
}
