package android.widget;

import android.content.Context;
import android.util.AttributeSet;

public class Switch extends CompoundButton {
    public Switch() { super(); }
    public Switch(Context context) { super(context); }
    public Switch(Context context, AttributeSet attrs) { super(context, attrs); }
    public Switch(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }
    public Switch(Context context, AttributeSet attrs, int defStyleAttr) { super(context, attrs); }

    public void setTextOn(CharSequence textOn) { labAttr("android:textOn", textOn == null ? null : textOn.toString()); }
    public void setTextOff(CharSequence textOff) { labAttr("android:textOff", textOff == null ? null : textOff.toString()); }
}
