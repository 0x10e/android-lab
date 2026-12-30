package android.widget;

import android.content.Context;
import android.util.AttributeSet;
import com.lab.LabAttrs;
import com.lab.LabRuntime;

public abstract class CompoundButton extends Button {
    private boolean checked = false;
    private OnCheckedChangeListener checkedChangeListener;
    private OnCheckedChangeListener groupListener;

    public interface OnCheckedChangeListener {
        void onCheckedChanged(CompoundButton buttonView, boolean isChecked);
    }

    public CompoundButton() {
        this(null, null);
    }

    public CompoundButton(Context context) {
        this(context, null);
    }

    public CompoundButton(Context context, AttributeSet attrs) {
        super(context, attrs);
        LabAttrs a = LabAttrs.of(attrs);
        checked = a != null && a.bool("android:checked", false);
    }

    public CompoundButton(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    public CompoundButton(Context context, AttributeSet attrs, int defStyleAttr) {
        this(context, attrs);
    }

    public boolean isChecked() {
        return checked;
    }

    public void setChecked(boolean checked) {
        boolean changed = (this.checked != checked);
        this.checked = checked;
        labAttr("android:checked", String.valueOf(checked));
        if (!changed) return;
        if (groupListener != null) groupListener.onCheckedChanged(this, checked);
        if (checkedChangeListener != null) checkedChangeListener.onCheckedChanged(this, checked);
    }

    public android.graphics.drawable.Drawable getButtonDrawable() { return null; }

    public void setButtonTintList(android.content.res.ColorStateList tint) { labAttr("android:buttonTint", tint == null ? null : com.lab.LabFormat.color(tint.getDefaultColor())); }

    public void toggle() {
        setChecked(!checked);
    }

    @Override
    public boolean performClick() {
        // LabRunner sends the new state separately.
        if (LabRuntime.active) toggle();
        return super.performClick();
    }

    public void setCheckedSilent(boolean checked) {
        this.checked = checked;
    }

    public void setOnCheckedChangeListener(OnCheckedChangeListener listener) {
        this.checkedChangeListener = listener;
    }

    public OnCheckedChangeListener getOnCheckedChangeListener() {
        return this.checkedChangeListener;
    }

    /** For groups in other packages. */
    public final void labGroup(OnCheckedChangeListener l) {
        groupListener = l;
    }

    final void labGroupListener(OnCheckedChangeListener l) {
        groupListener = l;
    }

    public void triggerCheckedChanged() {
        if (checkedChangeListener != null) {
            checkedChangeListener.onCheckedChanged(this, this.checked);
        }
    }

    @Override
    public Object labSaveState() {
        return checked;
    }

    @Override
    public void labRestoreState(Object state) {
        if (state instanceof Boolean) setChecked((Boolean) state);
    }
}
