package android.widget;

import android.content.Context;
import android.util.AttributeSet;
import com.lab.LabAttrs;

public class ToggleButton extends CompoundButton {
    private static final boolean TURKISH = java.util.Locale.getDefault().getLanguage().equals("tr");
    private CharSequence textOn = TURKISH ? "AÇIK" : "ON";
    private CharSequence textOff = TURKISH ? "KAPALI" : "OFF";

    public ToggleButton() {
        this(null, null);
    }

    public ToggleButton(Context context) {
        this(context, null);
    }

    public ToggleButton(Context context, AttributeSet attrs) {
        super(context, attrs);
        LabAttrs a = LabAttrs.of(attrs);
        if (a != null && a.has("android:textOn")) textOn = a.get("android:textOn");
        if (a != null && a.has("android:textOff")) textOff = a.get("android:textOff");
        sync();
    }

    public ToggleButton(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }
    public ToggleButton(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    private void sync() {
        if (textOn != null) setText(isChecked() ? textOn : textOff);
    }

    @Override
    public void setChecked(boolean checked) {
        super.setChecked(checked);
        sync();
    }

    public CharSequence getTextOn() { return textOn; }
    public CharSequence getTextOff() { return textOff; }
    public void setTextOn(CharSequence textOn) { this.textOn = textOn; }
    public void setTextOff(CharSequence textOff) { this.textOff = textOff; }
}
