package android.widget;

import android.content.Context;
import android.util.AttributeSet;

import java.util.Calendar;

public class DatePicker extends FrameLayout {
    private int year, month, day;
    private long min = Long.MIN_VALUE, max = Long.MAX_VALUE;
    private OnDateChangedListener listener;

    public interface OnDateChangedListener {
        void onDateChanged(DatePicker view, int year, int monthOfYear, int dayOfMonth);
    }

    public DatePicker() {
        this(null, null);
    }

    public DatePicker(Context context) {
        this(context, null);
    }

    public DatePicker(Context context, AttributeSet attrs) {
        super(context, attrs);
        Calendar c = Calendar.getInstance();
        set(c.get(Calendar.YEAR), c.get(Calendar.MONTH), c.get(Calendar.DAY_OF_MONTH));
    }

    public DatePicker(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }
    public DatePicker(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    /** month is zero-based, as everywhere in Android. */
    private void set(int y, int m, int d) {
        year = y;
        month = m;
        day = d;
        labAttr("android:year", String.valueOf(y));
        labAttr("android:month", String.valueOf(m));
        labAttr("android:dayOfMonth", String.valueOf(d));
    }

    public void labPick(int y, int m, int d) {
        Calendar c = new java.util.GregorianCalendar(y, m, d);
        if (c.getTimeInMillis() + 86_399_999L < min || c.getTimeInMillis() > max) return;
        updateDate(c.get(Calendar.YEAR), c.get(Calendar.MONTH), c.get(Calendar.DAY_OF_MONTH));
    }

    public void init(int year, int monthOfYear, int dayOfMonth, OnDateChangedListener l) {
        set(year, monthOfYear, dayOfMonth);
        listener = l;
    }

    public void updateDate(int y, int m, int d) {
        if (y == year && m == month && d == day) return;
        set(y, m, d);
        if (listener != null) listener.onDateChanged(this, y, m, d);
    }

    public void setOnDateChangedListener(OnDateChangedListener l) { listener = l; }
    public int getYear() { return year; }
    public int getMonth() { return month; }
    public int getDayOfMonth() { return day; }
    public void setMinDate(long minDate) { min = minDate; labAttr("android:minDate", String.valueOf(minDate)); }
    public void setMaxDate(long maxDate) { max = maxDate; labAttr("android:maxDate", String.valueOf(maxDate)); }
}
