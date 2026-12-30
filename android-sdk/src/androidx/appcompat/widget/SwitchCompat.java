package androidx.appcompat.widget;

import android.content.Context;
import android.util.AttributeSet;
import android.widget.CompoundButton;

public class SwitchCompat extends CompoundButton {
    public SwitchCompat() { super(); }
    public SwitchCompat(Context context) { super(context); }
    public SwitchCompat(Context context, AttributeSet attrs) { super(context, attrs); }
    public SwitchCompat(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }

    public void setTextOn(CharSequence textOn) { labAttr("android:textOn", textOn == null ? null : textOn.toString()); }
    public void setTextOff(CharSequence textOff) { labAttr("android:textOff", textOff == null ? null : textOff.toString()); }
}
