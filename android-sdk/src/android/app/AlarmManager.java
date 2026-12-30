package android.app;

import android.os.Handler;
import com.lab.LabAlarms;

public class AlarmManager {
    public static final int RTC_WAKEUP = 0;
    public static final int RTC = 1;
    public static final int ELAPSED_REALTIME_WAKEUP = 2;
    public static final int ELAPSED_REALTIME = 3;
    public static final long INTERVAL_FIFTEEN_MINUTES = 900000;
    public static final long INTERVAL_HALF_HOUR = 1800000;
    public static final long INTERVAL_HOUR = 3600000;
    public static final long INTERVAL_HALF_DAY = 43200000;
    public static final long INTERVAL_DAY = 86400000;
    public static final String ACTION_NEXT_ALARM_CLOCK_CHANGED = "android.app.action.NEXT_ALARM_CLOCK_CHANGED";
    public static final String ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED = "android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED";

    public interface OnAlarmListener { void onAlarm(); }

    public static final class AlarmClockInfo {
        private final long time;
        private final PendingIntent show;
        public AlarmClockInfo(long triggerTime, PendingIntent showIntent) { time = triggerTime; show = showIntent; }
        public long getTriggerTime() { return time; }
        public PendingIntent getShowIntent() { return show; }
    }

    public void set(int type, long triggerAtMillis, PendingIntent operation) { LabAlarms.set(type, triggerAtMillis, 0, operation, false, null); }
    public void set(int type, long triggerAtMillis, String tag, OnAlarmListener listener, Handler targetHandler) { LabAlarms.set(type, triggerAtMillis, 0, listener, false, null); }
    public void setAndAllowWhileIdle(int type, long triggerAtMillis, PendingIntent operation) { set(type, triggerAtMillis, operation); }
    public void setWindow(int type, long windowStartMillis, long windowLengthMillis, PendingIntent operation) { set(type, windowStartMillis, operation); }
    public void setWindow(int type, long windowStartMillis, long windowLengthMillis, String tag, OnAlarmListener listener, Handler targetHandler) { set(type, windowStartMillis, tag, listener, targetHandler); }
    public void setExact(int type, long triggerAtMillis, PendingIntent operation) { LabAlarms.set(type, triggerAtMillis, 0, operation, true, null); }
    public void setExact(int type, long triggerAtMillis, String tag, OnAlarmListener listener, Handler targetHandler) { LabAlarms.set(type, triggerAtMillis, 0, listener, false, null); }
    public void setExactAndAllowWhileIdle(int type, long triggerAtMillis, PendingIntent operation) { setExact(type, triggerAtMillis, operation); }
    public void setAlarmClock(AlarmClockInfo info, PendingIntent operation) { LabAlarms.set(RTC_WAKEUP, info.getTriggerTime(), 0, operation, true, info); }
    public void setRepeating(int type, long triggerAtMillis, long intervalMillis, PendingIntent operation) { LabAlarms.set(type, triggerAtMillis, intervalMillis, operation, false, null); }
    public void setInexactRepeating(int type, long triggerAtMillis, long intervalMillis, PendingIntent operation) { LabAlarms.set(type, triggerAtMillis, intervalMillis, operation, false, null); }
    public void cancel(PendingIntent operation) { LabAlarms.cancel(operation); }
    public void cancel(OnAlarmListener listener) { LabAlarms.cancel(listener); }
    public void cancelAll() { LabAlarms.cancel(null); }
    public boolean canScheduleExactAlarms() { return LabAlarms.exactAllowed(); }
    public AlarmClockInfo getNextAlarmClock() { return LabAlarms.nextClock(); }
}
