package android.graphics.drawable;

import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import androidx.core.graphics.PathParser;
import com.lab.LabFormat;
import com.lab.LabJson;
import com.lab.LabRuntime;

import java.util.Map;

/** The browser draws it from the file; into a Bitmap it is drawn here. */
public class VectorDrawable extends Drawable.Named {
    private final Map<String, Object> file;

    VectorDrawable(String ref, Map<String, Object> m) {
        super(ref, m);
        file = LabJson.map(m.get("vector"));
    }

    @Override
    public void draw(Canvas canvas) {
        if (canvas.labRecording()) { super.draw(canvas); return; }
        Rect b = getBounds();
        if (b.isEmpty()) return;
        canvas.save();
        canvas.translate(b.left, b.top);
        canvas.scale(b.width() / number(file, "viewportWidth", 24), b.height() / number(file, "viewportHeight", 24));
        Integer tint = labTint != null ? labTint : color(file, "tint");
        children(canvas, file, tint, getAlpha() / 255f * number(file, "alpha", 1));
        canvas.restore();
    }

    private static void children(Canvas canvas, Map<String, Object> parent, Integer tint, float alpha) {
        for (Object o : LabJson.list(parent.get("children"))) {
            Map<String, Object> n = LabJson.map(o);
            String tag = LabJson.str(n.get("tag"));
            if (tag.equals("group")) {
                float px = number(n, "pivotX", 0), py = number(n, "pivotY", 0);
                canvas.save();
                canvas.translate(number(n, "translateX", 0) + px, number(n, "translateY", 0) + py);
                canvas.rotate(number(n, "rotation", 0));
                canvas.scale(number(n, "scaleX", 1), number(n, "scaleY", 1));
                canvas.translate(-px, -py);
                children(canvas, n, tint, alpha);
                canvas.restore();
            } else if (tag.equals("clip-path")) {
                canvas.clipPath(PathParser.createPathFromPathData(text(n, "pathData")));
            } else if (tag.equals("path")) {
                Path path = PathParser.createPathFromPathData(text(n, "pathData"));
                if ("evenOdd".equals(text(n, "fillType"))) path.setFillType(Path.FillType.EVEN_ODD);
                Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);
                if (ink(p, color(n, "fillColor"), tint, alpha * number(n, "fillAlpha", 1))) canvas.drawPath(path, p);
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeWidth(number(n, "strokeWidth", 0));
                String cap = text(n, "strokeLineCap"), join = text(n, "strokeLineJoin");
                p.setStrokeCap("round".equals(cap) ? Paint.Cap.ROUND : "square".equals(cap) ? Paint.Cap.SQUARE : Paint.Cap.BUTT);
                p.setStrokeJoin("round".equals(join) ? Paint.Join.ROUND : "bevel".equals(join) ? Paint.Join.BEVEL : Paint.Join.MITER);
                if (p.getStrokeWidth() > 0 && ink(p, color(n, "strokeColor"), tint, alpha * number(n, "strokeAlpha", 1))) canvas.drawPath(path, p);
            }
        }
    }

    private static boolean ink(Paint p, Integer color, Integer tint, float alpha) {
        if (color == null) return false;
        p.setColor(tint != null ? tint : color);
        p.setAlpha(Math.round((color >>> 24) * (tint != null ? (tint >>> 24) / 255f : 1) * alpha));
        return p.getAlpha() > 0;
    }

    private static String text(Map<String, Object> n, String attr) {
        Object v = n.get("android:" + attr);
        return v == null ? null : LabRuntime.res.resolve(v.toString());
    }

    private static Integer color(Map<String, Object> n, String attr) { return LabFormat.parseColor(text(n, attr)); }

    private static float number(Map<String, Object> n, String attr, float def) {
        try {
            String s = text(n, attr);
            return s == null ? def : Float.parseFloat(s.trim());
        } catch (NumberFormatException e) {
            return def;
        }
    }
}
