package android.graphics.drawable;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffColorFilter;
import android.graphics.Rect;
import com.lab.LabFormat;
import com.lab.LabJson;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** A picture "name.9.png": the black lines on its edges say which part stretches and where the content goes. */
public class NinePatchDrawable extends Drawable {
    private final Paint paint = new Paint(Paint.FILTER_BITMAP_FLAG | Paint.DITHER_FLAG);
    private final Rect padding = new Rect();
    private final float scale;
    private final Bitmap bitmap;
    /** Edges of the pieces in the picture; every second piece stretches. */
    private final int[] columns, rows;

    NinePatchDrawable(int id, Map<String, Object> m) {
        BitmapFactory.Options o = new BitmapFactory.Options();
        o.inScaled = false;
        Bitmap whole = BitmapFactory.decodeResource(null, id, o);
        int density = LabJson.integer(m.get("density"), 160);
        scale = density <= 0 ? 1 : LabFormat.DENSITY * 160 / density;
        int w = whole.getWidth() - 2, h = whole.getHeight() - 2;
        bitmap = Bitmap.createBitmap(whole, 1, 1, w, h);
        columns = lines(whole, w, true, 0);
        rows = lines(whole, h, false, 0);
        int[] x = lines(whole, w, true, h + 1), y = lines(whole, h, false, w + 1);
        // Without lines at the bottom and on the right, the content goes into the part that stretches.
        if (x.length == 1) x = columns;
        if (y.length == 1) y = rows;
        if (x.length > 2 && y.length > 2) padding.set(px(x[1]), px(y[1]), px(w - x[x.length - 2 + x.length % 2]), px(h - y[y.length - 2 + y.length % 2]));
    }

    private int px(int size) { return Math.round(size * scale); }

    /** Where the colour of the edge changes, from 0 to the size; the piece after an odd number of changes is black. */
    private static int[] lines(Bitmap b, int size, boolean across, int at) {
        List<Integer> out = new ArrayList<>();
        out.add(0);
        boolean black = false;
        for (int i = 0; i < size; i++) {
            boolean now = (across ? b.getPixel(i + 1, at) : b.getPixel(at, i + 1)) == 0xFF000000;
            if (now != black) out.add(i);
            black = now;
        }
        if (out.size() > 1) out.add(size);
        return out.stream().mapToInt(Integer::intValue).toArray();
    }

    /** The edges on the screen: fixed pieces keep their size, the others share the rest. */
    private float[] spread(int[] cut, int natural, int from, int to) {
        if (cut.length < 2) return new float[]{from, to};
        float fixed = 0, loose = 0;
        for (int i = 1; i < cut.length; i++) if (i % 2 == 1) fixed += cut[i] - cut[i - 1]; else loose += cut[i] - cut[i - 1];
        float k = fixed * scale > to - from ? (to - from) / fixed : scale;
        float rest = loose == 0 ? 0 : Math.max(0, to - from - fixed * k) / loose;
        float[] out = new float[cut.length];
        out[0] = from;
        for (int i = 1; i < cut.length; i++) out[i] = out[i - 1] + (cut[i] - cut[i - 1]) * (i % 2 == 1 ? k : rest);
        return out;
    }

    @Override
    public void draw(Canvas canvas) {
        Rect b = getBounds();
        if (b.isEmpty()) return;
        int[] cx = columns.length < 2 ? new int[]{0, bitmap.getWidth()} : columns, cy = rows.length < 2 ? new int[]{0, bitmap.getHeight()} : rows;
        float[] x = spread(columns, bitmap.getWidth(), b.left, b.right), y = spread(rows, bitmap.getHeight(), b.top, b.bottom);
        Paint p = new Paint(paint);
        if (labTint != null) p.setColorFilter(new PorterDuffColorFilter(labTint, PorterDuff.Mode.SRC_IN));
        for (int r = 1; r < cy.length; r++) for (int c = 1; c < cx.length; c++) {
            // Whole pixels, so no line shows between two pieces.
            Rect to = new Rect(Math.round(x[c - 1]), Math.round(y[r - 1]), Math.round(x[c]), Math.round(y[r]));
            if (cx[c] > cx[c - 1] && cy[r] > cy[r - 1] && !to.isEmpty()) canvas.drawBitmap(bitmap, new Rect(cx[c - 1], cy[r - 1], cx[c], cy[r]), to, p);
        }
    }

    public Paint getPaint() { return paint; }
    @Override public boolean getPadding(Rect out) { out.set(padding); return (padding.left | padding.top | padding.right | padding.bottom) != 0; }
    @Override public void setAlpha(int alpha) { paint.setAlpha(alpha); invalidateSelf(); }
    @Override public int getAlpha() { return paint.getAlpha(); }
    @Override public void setColorFilter(ColorFilter filter) { paint.setColorFilter(filter); invalidateSelf(); }
    @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    @Override public int getIntrinsicWidth() { return px(bitmap.getWidth()); }
    @Override public int getIntrinsicHeight() { return px(bitmap.getHeight()); }
}
