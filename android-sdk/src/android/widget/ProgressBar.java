package android.widget;

import android.content.Context;
import android.content.res.ColorStateList;
import android.util.AttributeSet;
import android.view.View;
import com.lab.LabAttrs;
import com.lab.LabFormat;

public class ProgressBar extends View {
    private int min = 0;
    private int max = 100;
    private int progress = 0;
    private int secondary = 0;
    private boolean indeterminate;

    public ProgressBar() {
        this(null, null);
    }

    public ProgressBar(Context context) {
        this(context, null);
    }

    public ProgressBar(Context context, AttributeSet attrs) {
        super(context, attrs);
        LabAttrs a = LabAttrs.of(attrs);
        if (a == null) return;
        max = Math.max(1, a.integer("android:max", 100));
        min = a.integer("android:min", 0);
        progress = clamp(a.integer("android:progress", min));
        secondary = a.integer("android:secondaryProgress", 0);
        indeterminate = a.bool("android:indeterminate", false);
    }

    public ProgressBar(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    public ProgressBar(Context context, AttributeSet attrs, int defStyleAttr) {
        this(context, attrs);
    }

    private int clamp(int p) {
        return Math.max(min, Math.min(max, p));
    }

    public int getMax() {
        return max;
    }

    public void setMax(int max) {
        this.max = Math.max(1, max);
        labPut("android:max", String.valueOf(this.max));
        if (progress > this.max) setProgress(this.max);
    }

    public int getMin() { return min; }

    public void setMin(int min) {
        this.min = min;
        labPut("android:min", String.valueOf(min));
        if (progress < min) setProgress(min);
    }

    public int getProgress() {
        return progress;
    }

    /** Allowed from any thread, like on Android. */
    public void setProgress(int progress) {
        labProgress(progress, false);
    }

    public void setProgress(int progress, boolean animate) { setProgress(progress); }
    public final void incrementProgressBy(int diff) { setProgress(progress + diff); }

    /** True when the value changed. */
    boolean labProgress(int value, boolean fromUser) {
        int next = clamp(value);
        if (next == progress) return false;
        progress = next;
        labPut("android:progress", String.valueOf(next));
        return true;
    }

    public int getSecondaryProgress() { return secondary; }
    public void setSecondaryProgress(int p) { secondary = p; labPut("android:secondaryProgress", String.valueOf(p)); }
    public boolean isIndeterminate() { return indeterminate; }
    public void setIndeterminate(boolean on) { indeterminate = on; labAttr("android:indeterminate", String.valueOf(on)); }
    public void setProgressTintList(ColorStateList tint) { labAttr("android:progressTint", tint == null ? null : LabFormat.color(tint.getDefaultColor())); }

    @Override
    public Object labSaveState() {
        return progress;
    }

    @Override
    public void labRestoreState(Object state) {
        if (state instanceof Integer) setProgress((Integer) state);
    }
}
