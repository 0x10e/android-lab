package android.graphics.drawable;

import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.PixelFormat;
import android.graphics.Rect;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

public class LayerDrawable extends Drawable {
    private final Named file;
    private final List<Drawable> layers = new ArrayList<>();
    private final List<int[]> insets = new ArrayList<>();

    LayerDrawable(String ref, Map<String, Object> m) {
        file = new Named(ref, m);
        for (Object layer : com.lab.LabJson.list(m.get("layers"))) add(labParse(com.lab.LabRuntime.res.resolve(String.valueOf(layer))));
    }

    public LayerDrawable(Drawable[] layers) {
        file = null;
        for (Drawable d : layers) add(d);
    }

    private void add(Drawable d) {
        layers.add(d);
        insets.add(new int[4]);
    }

    @Override public String labXml() { return file == null ? null : file.labXml(); }
    public int getNumberOfLayers() { return layers.size(); }
    public Drawable getDrawable(int index) { return layers.get(index); }
    public void setDrawable(int index, Drawable drawable) { layers.set(index, drawable); invalidateSelf(); }
    public void setLayerInset(int index, int l, int t, int r, int b) { insets.set(index, new int[]{l, t, r, b}); invalidateSelf(); }
    /** Ids of the layers are not kept. */
    public Drawable findDrawableByLayerId(int id) { return layers.isEmpty() ? null : layers.get(0); }

    @Override
    public void draw(Canvas canvas) {
        if (file != null) {
            file.setBounds(getBounds());
            file.draw(canvas);
            return;
        }
        Rect b = getBounds();
        for (int i = 0; i < layers.size(); i++) {
            int[] in = insets.get(i);
            layers.get(i).setBounds(b.left + in[0], b.top + in[1], b.right - in[2], b.bottom - in[3]);
            layers.get(i).draw(canvas);
        }
    }

    @Override public void setAlpha(int alpha) { for (Drawable d : all()) d.setAlpha(alpha); invalidateSelf(); }
    @Override public void setColorFilter(ColorFilter filter) { for (Drawable d : all()) d.setColorFilter(filter); invalidateSelf(); }
    private List<Drawable> all() { return file != null ? Arrays.<Drawable>asList(file) : layers; }
    @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    @Override public int getIntrinsicWidth() { return file != null ? file.getIntrinsicWidth() : layers.stream().mapToInt(Drawable::getIntrinsicWidth).max().orElse(-1); }
    @Override public int getIntrinsicHeight() { return file != null ? file.getIntrinsicHeight() : layers.stream().mapToInt(Drawable::getIntrinsicHeight).max().orElse(-1); }
}
