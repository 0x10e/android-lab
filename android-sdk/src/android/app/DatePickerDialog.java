package android.app;

import android.content.Context;
import android.widget.DatePicker;

import java.util.Calendar;
import java.util.Locale;

/** OK reports the date held by the picker; without a "date" event that is the initial one. */
public class DatePickerDialog extends AlertDialog implements DatePicker.OnDateChangedListener {
    private final DatePicker picker;
    private OnDateSetListener listener;

    public interface OnDateSetListener {
        void onDateSet(DatePicker view, int year, int month, int dayOfMonth);
    }

    public DatePickerDialog(Context context) {
        this(context, null, Calendar.getInstance().get(Calendar.YEAR), Calendar.getInstance().get(Calendar.MONTH), Calendar.getInstance().get(Calendar.DAY_OF_MONTH));
    }

    public DatePickerDialog(Context context, OnDateSetListener listener, int year, int month, int dayOfMonth) {
        this(context, 0, listener, year, month, dayOfMonth);
    }

    public DatePickerDialog(Context context, int themeResId, OnDateSetListener listener, int year, int monthOfYear, int dayOfMonth) {
        super(context, themeResId);
        this.listener = listener;
        picker = new DatePicker(context);
        picker.init(year, monthOfYear, dayOfMonth, this);
        setView(picker);
        onDateChanged(picker, year, monthOfYear, dayOfMonth);
        setButton(BUTTON_POSITIVE, "Tamam", (d, w) -> {
            if (this.listener != null) this.listener.onDateSet(picker, picker.getYear(), picker.getMonth(), picker.getDayOfMonth());
        });
        setButton(BUTTON_NEGATIVE, "İptal", null);
    }

    @Override
    public void onDateChanged(DatePicker view, int year, int month, int dayOfMonth) {
        setMessage(String.format(Locale.ROOT, "%02d.%02d.%d", dayOfMonth, month + 1, year));
    }

    public DatePicker getDatePicker() { return picker; }
    public void setOnDateSetListener(OnDateSetListener listener) { this.listener = listener; }
    public void updateDate(int year, int month, int dayOfMonth) { picker.updateDate(year, month, dayOfMonth); }
}
