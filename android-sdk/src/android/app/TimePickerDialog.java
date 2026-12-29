package android.app;

import android.content.Context;
import android.widget.TimePicker;

import java.util.Locale;

/** OK reports the time held by the picker; without a "time" event that is the initial one. */
public class TimePickerDialog extends AlertDialog implements TimePicker.OnTimeChangedListener {
    private final TimePicker picker;

    public interface OnTimeSetListener {
        void onTimeSet(TimePicker view, int hourOfDay, int minute);
    }

    public TimePickerDialog(Context context, OnTimeSetListener listener, int hourOfDay, int minute, boolean is24HourView) {
        this(context, 0, listener, hourOfDay, minute, is24HourView);
    }

    public TimePickerDialog(Context context, int themeResId, OnTimeSetListener listener, int hourOfDay, int minute, boolean is24HourView) {
        super(context, themeResId);
        picker = new TimePicker(context);
        picker.setIs24HourView(is24HourView);
        picker.setHour(hourOfDay);
        picker.setMinute(minute);
        picker.setOnTimeChangedListener(this);
        setView(picker);
        onTimeChanged(picker, hourOfDay, minute);
        setButton(BUTTON_POSITIVE, "Tamam", (d, w) -> {
            if (listener != null) listener.onTimeSet(picker, picker.getHour(), picker.getMinute());
        });
        setButton(BUTTON_NEGATIVE, "İptal", null);
    }

    @Override
    public void onTimeChanged(TimePicker view, int hourOfDay, int minute) {
        setMessage(String.format(Locale.ROOT, "%02d:%02d", hourOfDay, minute));
    }

    public void updateTime(int hourOfDay, int minuteOfHour) {
        picker.setHour(hourOfDay);
        picker.setMinute(minuteOfHour);
    }
}
