package android.widget;

import android.content.Context;
import android.util.AttributeSet;

public class CalendarView extends FrameLayout {
    private long date = System.currentTimeMillis();
    private OnDateChangeListener listener;

    public interface OnDateChangeListener {
        void onSelectedDayChange(CalendarView view, int year, int month, int dayOfMonth);
    }

    public CalendarView() { super(); }
    public CalendarView(Context context) { super(context); }
    public CalendarView(Context context, AttributeSet attrs) { super(context, attrs); }
    public CalendarView(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }
    public CalendarView(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    public void labPick(int year, int month, int day) {
        setDate(new java.util.GregorianCalendar(year, month, day).getTimeInMillis());
        if (listener != null) listener.onSelectedDayChange(this, year, month, day);
    }

    public long getDate() { return date; }
    public void setDate(long date) { this.date = date; labAttr("android:date", String.valueOf(date)); }
    public void setMinDate(long minDate) { }
    public void setMaxDate(long maxDate) { }
    public void setFirstDayOfWeek(int firstDayOfWeek) { }
    public void setOnDateChangeListener(OnDateChangeListener listener) { this.listener = listener; }
}
