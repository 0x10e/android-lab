package android.widget;

import android.content.Context;
import android.util.AttributeSet;

import java.util.Calendar;

public class TimePicker extends FrameLayout {
    private int hour, minute;
    private boolean is24 = true;
    private OnTimeChangedListener listener;

    public interface OnTimeChangedListener {
        void onTimeChanged(TimePicker view, int hourOfDay, int minute);
    }

    public TimePicker() {
        this(null, null);
    }

    public TimePicker(Context context) {
        this(context, null);
    }

    public TimePicker(Context context, AttributeSet attrs) {
        super(context, attrs);
        Calendar c = Calendar.getInstance();
        set(c.get(Calendar.HOUR_OF_DAY), c.get(Calendar.MINUTE));
    }

    public TimePicker(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }
    public TimePicker(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    private void set(int h, int m) {
        boolean changed = h != hour || m != minute;
        hour = h;
        minute = m;
        labAttr("android:hour", String.valueOf(h));
        labAttr("android:minute", String.valueOf(m));
        if (changed && listener != null) listener.onTimeChanged(this, h, m);
    }

    public void labPick(int h, int m) { set(h, m); }
    public int getHour() { return hour; }
    public int getMinute() { return minute; }
    public void setHour(int hour) { set(hour, minute); }
    public void setMinute(int minute) { set(hour, minute); }
    public Integer getCurrentHour() { return hour; }
    public Integer getCurrentMinute() { return minute; }
    public void setCurrentHour(Integer currentHour) { set(currentHour, minute); }
    public void setCurrentMinute(Integer currentMinute) { set(hour, currentMinute); }
    public boolean is24HourView() { return is24; }
    public void setIs24HourView(Boolean is24HourView) { is24 = is24HourView; labAttr("android:is24HourView", String.valueOf(is24HourView)); }
    public void setOnTimeChangedListener(OnTimeChangedListener l) { listener = l; }
}
