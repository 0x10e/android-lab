package android.widget;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.ColorMatrixColorFilter;
import android.graphics.Matrix;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffColorFilter;
import android.graphics.RectF;
import android.graphics.drawable.BitmapDrawable;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.util.AttributeSet;
import android.view.View;
import com.lab.LabAttrs;
import com.lab.LabFormat;
import com.lab.LabPen;
import com.lab.LabRuntime;

import java.util.Locale;
import java.util.Map;

public class ImageView extends View {
    public enum ScaleType { MATRIX, FIT_XY, FIT_START, FIT_CENTER, FIT_END, CENTER, CENTER_CROP, CENTER_INSIDE }

    private int imageResource = 0;
    private Drawable drawable;
    private ScaleType scaleType = ScaleType.FIT_CENTER;
    private Matrix matrix;
    private ColorFilter filter;

    public ImageView() {
        this(null, null);
    }

    public ImageView(Context context) {
        this(context, null);
    }

    public ImageView(Context context, AttributeSet attrs) {
        super(context, attrs);
        LabAttrs a = LabAttrs.of(attrs);
        if (a == null) return;
        String src = a.has("android:src") ? a.get("android:src") : a.get("app:srcCompat");
        Drawable d = Drawable.labParse(src);
        // Subclasses such as CircleImageView take their picture from this call.
        if (d != null) setImageDrawable(d);
        imageResource = LabRuntime.res.idOf(src, 0);
        if (a.has("android:scaleType"))
            for (ScaleType t : ScaleType.values()) if (xml(t).equals(a.get("android:scaleType"))) scaleType = t;
    }

    public ImageView(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    public ImageView(Context context, AttributeSet attrs, int defStyleAttr) {
        this(context, attrs);
    }

    private static String xml(ScaleType t) {
        StringBuilder sb = new StringBuilder();
        for (String p : t.name().toLowerCase(Locale.ROOT).split("_")) sb.append(sb.length() == 0 ? p : p.substring(0, 1).toUpperCase(Locale.ROOT) + p.substring(1));
        return sb.toString();
    }

    public void setImageResource(int resId) {
        this.imageResource = resId;
        if (!LabRuntime.active) return;
        String ref = resId == 0 ? null : LabRuntime.res.visual(resId);
        take(Drawable.labParse(ref));
    }

    public int getImageResource() {
        return imageResource;
    }

    public void setImageDrawable(Drawable drawable) {
        imageResource = 0;
        take(drawable);
    }

    private void take(Drawable d) {
        if (drawable != d) {
            if (drawable != null) drawable.setCallback(null);
            drawable = d;
            if (d != null) d.setCallback(this);
        }
        labAttr("app:srcCompat", null);
        String xml = d == null ? null : d.labXml();
        labAttr("android:src", xml);
        invalidate();
    }

    @Override public void invalidateDrawable(Drawable who) { if (who == drawable) take(who); else super.invalidateDrawable(who); }

    public void setImageBitmap(Bitmap bm) { setImageDrawable(bm == null ? null : new BitmapDrawable(getResources(), bm)); }

    /** A picture that was drawn on after setImageBitmap() has a new name. */
    @Override
    public void labExtra(Map<String, Object> out) {
        if (drawable == null) return;
        String xml = drawable.labXml();
        if (drawable instanceof BitmapDrawable && xml != null) out.put("src", xml);
        if (drawable.getIntrinsicWidth() > 0 && !(drawable instanceof Drawable.Named)) out.put("natural", java.util.Arrays.<Object>asList(drawable.getIntrinsicWidth() / LabFormat.DENSITY, drawable.getIntrinsicHeight() / LabFormat.DENSITY));
        if (scaleType == ScaleType.MATRIX && matrix != null) {
            double[] m = new double[6];
            matrix.labTransform().getMatrix(m);
            java.util.List<Object> l = new java.util.ArrayList<>();
            for (int i = 0; i < 6; i++) l.add(i < 4 ? m[i] : m[i] / LabFormat.DENSITY);
            out.put("matrix", l);
        }
        if (filter instanceof ColorMatrixColorFilter) {
            java.util.List<Object> l = new java.util.ArrayList<>();
            for (float f : ((ColorMatrixColorFilter) filter).labMatrix) l.add(f);
            out.put("colors", l);
        }
    }

    private Matrix placing() {
        Matrix m = new Matrix();
        float dw = drawable.getIntrinsicWidth(), dh = drawable.getIntrinsicHeight();
        float w = getWidth() - labPadding(true), h = getHeight() - labPadding(false);
        if (dw <= 0 || dh <= 0) return m;
        switch (scaleType) {
            case MATRIX: if (matrix != null) m.set(matrix); return m;
            case CENTER: m.setTranslate(Math.round((w - dw) / 2), Math.round((h - dh) / 2)); return m;
            case CENTER_CROP: { float k = Math.max(w / dw, h / dh); m.setScale(k, k); m.postTranslate((w - dw * k) / 2, (h - dh * k) / 2); return m; }
            case CENTER_INSIDE: { float k = Math.min(1, Math.min(w / dw, h / dh)); m.setScale(k, k); m.postTranslate((w - dw * k) / 2, (h - dh * k) / 2); return m; }
            default: m.setRectToRect(new RectF(0, 0, dw, dh), new RectF(0, 0, w, h), scaleType == ScaleType.FIT_XY ? Matrix.ScaleToFit.FILL : scaleType == ScaleType.FIT_START ? Matrix.ScaleToFit.START : scaleType == ScaleType.FIT_END ? Matrix.ScaleToFit.END : Matrix.ScaleToFit.CENTER); return m;
        }
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        if (drawable == null || canvas.labRecording() && drawable.labXml() != null) return;
        canvas.save();
        canvas.clipRect(getPaddingLeft(), getPaddingTop(), getWidth() - getPaddingRight(), getHeight() - getPaddingBottom());
        canvas.translate(getPaddingLeft(), getPaddingTop());
        if (drawable.getIntrinsicWidth() > 0) {
            drawable.setBounds(0, 0, drawable.getIntrinsicWidth(), drawable.getIntrinsicHeight());
            canvas.concat(placing());
        } else drawable.setBounds(0, 0, getWidth() - labPadding(true), getHeight() - labPadding(false));
        drawable.draw(canvas);
        canvas.restore();
    }

    @Override
    protected String labDrawing(int w, int h) {
        String own = super.labDrawing(w, h);
        if (own != null || drawable == null || drawable.labXml() != null) return own;
        LabPen pen = new LabPen();
        onDraw(Canvas.labRecord(pen, w, h));
        return pen.json(w, h);
    }

    @Override
    protected int labWrap(boolean horizontal) {
        int own = drawable == null ? 0 : Math.max(0, horizontal ? drawable.getIntrinsicWidth() : drawable.getIntrinsicHeight());
        return Math.max(super.labWrap(horizontal), own + labPadding(horizontal));
    }

    public Drawable getDrawable() { return drawable; }
    public void setImageURI(Uri uri) {
        String path = uri == null ? null : uri.getPath();
        Bitmap b = path == null ? null : BitmapFactory.decodeFile(path);
        if (uri != null && b == null) LabRuntime.log("W", "ImageView", "Unable to open content: " + uri);
        setImageBitmap(b);
    }

    public Matrix getImageMatrix() { return drawable == null ? new Matrix() : placing(); }
    public void setImageMatrix(Matrix matrix) { this.matrix = matrix == null ? null : new Matrix(matrix); invalidate(); }
    public void setScaleType(ScaleType scaleType) { this.scaleType = scaleType; labAttr("android:scaleType", xml(scaleType)); }
    public ScaleType getScaleType() { return scaleType; }
    public final void setColorFilter(int color) { setColorFilter(color, PorterDuff.Mode.SRC_ATOP); }
    public final void setColorFilter(int color, PorterDuff.Mode mode) { setColorFilter(new PorterDuffColorFilter(color, mode)); }
    public final void clearColorFilter() { setColorFilter((ColorFilter) null); }
    public ColorFilter getColorFilter() { return filter; }

    public void setColorFilter(ColorFilter cf) {
        filter = cf;
        labAttr("android:tint", cf instanceof PorterDuffColorFilter ? LabFormat.color(((PorterDuffColorFilter) cf).labColor) : null);
        labAttr("lab:tintMode", cf instanceof PorterDuffColorFilter ? ((PorterDuffColorFilter) cf).labMode.name() : null);
        invalidate();
    }
    public void setImageTintList(ColorStateList tint) { labAttr("android:tint", tint == null ? null : LabFormat.color(tint.getDefaultColor())); }
    public void setAdjustViewBounds(boolean adjustViewBounds) { labAttr("android:adjustViewBounds", String.valueOf(adjustViewBounds)); }
    public void setImageAlpha(int alpha) { setAlpha(alpha / 255f); }
    public void setMaxWidth(int maxWidth) { labAttr("android:maxWidth", LabFormat.dp(maxWidth)); }
    public void setMaxHeight(int maxHeight) { labAttr("android:maxHeight", LabFormat.dp(maxHeight)); }
}
