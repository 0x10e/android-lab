package android.widget;

import android.content.Context;
import android.util.AttributeSet;

public class RadioButton extends CompoundButton {
    public RadioButton() { super(); }
    public RadioButton(Context context) { super(context); }
    public RadioButton(Context context, AttributeSet attrs) { super(context, attrs); }
    public RadioButton(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }
    public RadioButton(Context context, AttributeSet attrs, int defStyleAttr) { super(context, attrs); }

    /** A selected radio button cannot be switched off by tapping it. */
    @Override
    public void toggle() {
        if (!isChecked()) super.toggle();
    }
}
