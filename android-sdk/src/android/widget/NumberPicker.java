package android.widget;

import android.content.Context;
import android.util.AttributeSet;

/** The renderer gets android:min, android:max and android:value. */
public class NumberPicker extends LinearLayout {
    private int min, max, value;
    private String[] displayed;
    private OnValueChangeListener listener;

    public interface OnValueChangeListener {
        void onValueChange(NumberPicker picker, int oldVal, int newVal);
    }

    public NumberPicker() { super(); }
    public NumberPicker(Context context) { super(context); }
    public NumberPicker(Context context, AttributeSet attrs) { super(context, attrs); }
    public NumberPicker(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }
    public NumberPicker(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    private void set(int v) {
        value = Math.max(min, Math.min(max, v));
        labAttr("android:value", String.valueOf(value));
    }

    public void labPick(int v) {
        int old = value;
        set(v);
        if (old != value && listener != null) listener.onValueChange(this, old, value);
    }

    public int getValue() { return value; }
    public void setValue(int value) { set(value); }
    public int getMinValue() { return min; }
    public void setMinValue(int minValue) { min = minValue; labAttr("android:min", String.valueOf(min)); set(value); }
    public int getMaxValue() { return max; }
    public void setMaxValue(int maxValue) { max = maxValue; labAttr("android:max", String.valueOf(max)); set(value); }
    public String[] getDisplayedValues() { return displayed; }
    public void setDisplayedValues(String[] displayedValues) { displayed = displayedValues; }
    public void setWrapSelectorWheel(boolean wrapSelectorWheel) { }
    public void setOnValueChangedListener(OnValueChangeListener l) { listener = l; }
}
