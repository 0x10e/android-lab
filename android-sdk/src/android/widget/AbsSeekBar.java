package android.widget;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.drawable.Drawable;
import android.util.AttributeSet;
import com.lab.LabFormat;

public abstract class AbsSeekBar extends ProgressBar {
    public AbsSeekBar() { this(null, null); }
    public AbsSeekBar(Context context) { this(context, null); }

    public AbsSeekBar(Context context, AttributeSet attrs) {
        super(context, attrs);
        setFocusable(true);
    }

    public void setThumb(Drawable thumb) { }
    public void setThumbTintList(ColorStateList tint) { labAttr("android:thumbTint", tint == null ? null : LabFormat.color(tint.getDefaultColor())); }
}
