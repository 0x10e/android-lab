package android.widget;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.drawable.Drawable;
import android.net.Uri;
import android.util.AttributeSet;
import android.view.View;
import com.lab.LabAttrs;
import com.lab.LabFormat;
import com.lab.LabRuntime;

import java.util.Locale;

public class ImageView extends View {
    public enum ScaleType { MATRIX, FIT_XY, FIT_START, FIT_CENTER, FIT_END, CENTER, CENTER_CROP, CENTER_INSIDE }

    private int imageResource = 0;
    private Drawable drawable;
    private ScaleType scaleType = ScaleType.FIT_CENTER;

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
        drawable = Drawable.labParse(src);
        imageResource = LabRuntime.res.idOf(src, 0);
        if (a.has("android:scaleType"))
            for (ScaleType t : ScaleType.values()) if (xml(t).equals(a.get("android:scaleType"))) scaleType = t;
    }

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
        drawable = Drawable.labParse(ref);
        labAttr("app:srcCompat", null);
        labAttr("android:src", ref);
    }

    public int getImageResource() {
        return imageResource;
    }

    public void setImageDrawable(Drawable drawable) {
        this.drawable = drawable;
        labAttr("app:srcCompat", null);
        labAttr("android:src", drawable == null ? null : drawable.labXml());
    }

    public Drawable getDrawable() { return drawable; }
    public void setImageURI(Uri uri) { labAttr("android:src", uri == null ? null : uri.toString()); }
    public void setScaleType(ScaleType scaleType) { this.scaleType = scaleType; labAttr("android:scaleType", xml(scaleType)); }
    public ScaleType getScaleType() { return scaleType; }
    public final void setColorFilter(int color) { labAttr("android:tint", LabFormat.color(color)); }
    public final void clearColorFilter() { labAttr("android:tint", null); }
    public void setImageTintList(ColorStateList tint) { labAttr("android:tint", tint == null ? null : LabFormat.color(tint.getDefaultColor())); }
    public void setAdjustViewBounds(boolean adjustViewBounds) { labAttr("android:adjustViewBounds", String.valueOf(adjustViewBounds)); }
    public void setImageAlpha(int alpha) { setAlpha(alpha / 255f); }
}
