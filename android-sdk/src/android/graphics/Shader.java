package android.graphics;

import java.util.List;

public class Shader {
    public enum TileMode { CLAMP, REPEAT, MIRROR }

    private Matrix local;

    public void setLocalMatrix(Matrix localM) { local = localM == null ? null : new Matrix(localM); }
    public boolean getLocalMatrix(Matrix localM) { if (local == null) return false; localM.set(local); return true; }
    public final Matrix labLocal() { return local; }

    /** kind, x0, y0, x1, y1 or centre and radius, tile mode, colours, positions; null for a bitmap. */
    public List<Object> labStops() { return null; }

    static List<Object> stops(String kind, float[] at, TileMode tile, int[] colors, float[] positions) {
        if (colors.length < 2) throw new IllegalArgumentException("needs >= 2 number of colors");
        if (positions != null && positions.length != colors.length) throw new IllegalArgumentException("color and position arrays must be of equal length");
        List<Object> out = new java.util.ArrayList<>();
        List<Object> c = new java.util.ArrayList<>(), p = new java.util.ArrayList<>(), a = new java.util.ArrayList<>();
        for (float f : at) a.add(f);
        for (int i = 0; i < colors.length; i++) {
            c.add(colors[i]);
            p.add(positions == null ? i / (colors.length - 1f) : positions[i]);
        }
        out.add(kind);
        out.add(a);
        out.add(tile == TileMode.REPEAT ? "repeat" : tile == TileMode.MIRROR ? "mirror" : "clamp");
        out.add(c);
        out.add(p);
        return out;
    }
}
