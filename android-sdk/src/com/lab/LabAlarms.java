package com.lab;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.os.SystemClock;

import java.util.ArrayList;
import java.util.List;

/** Alarms of the app. They end with the process. */
public final class LabAlarms {
    private static final class Alarm implements Runnable {
        Object target;
        long due; // uptimeMillis
        long every;
        AlarmManager.AlarmClockInfo clock;

        @Override
        public void run() {
            synchronized (ALARMS) {
                if (!ALARMS.contains(this)) return;
                if (every == 0) ALARMS.remove(this);
            }
            if (every > 0) {
                due += every;
                LabRuntime.handler().postAtTime(this, due);
            }
            if (target instanceof AlarmManager.OnAlarmListener) ((AlarmManager.OnAlarmListener) target).onAlarm();
            else try { LabBackground.alarm(() -> ((PendingIntent) target).send()); } catch (PendingIntent.CanceledException e) { cancel(target); }
        }
    }

    private static final List<Alarm> ALARMS = new ArrayList<>();
    private static final String EXACT = "android.permission.SCHEDULE_EXACT_ALARM";

    private LabAlarms() {}

    static boolean waiting() { synchronized (ALARMS) { return !ALARMS.isEmpty(); } }

    public static boolean exactAllowed() {
        return LabPermissions.target < 31 || LabPermissions.granted(EXACT) || LabPermissions.declared("android.permission.USE_EXACT_ALARM");
    }

    public static void set(int type, long at, long every, Object target, boolean exact, AlarmManager.AlarmClockInfo clock) {
        if (target == null) throw new IllegalArgumentException("Null operation"); // like the system: a missing PendingIntent is a mistake
        if (exact && !exactAllowed())
            throw new SecurityException("Caller " + LabRuntime.packageName + " needs to hold android.permission.SCHEDULE_EXACT_ALARM or android.permission.USE_EXACT_ALARM to set exact alarms.");
        if (every > 0 && every < 60_000) {
            LabRuntime.log("W", "AlarmManager", "Suspiciously short interval " + every + " millis; expanding to 60 seconds");
            LabRuntime.warn("setRepeating(): Android repeats at most once a minute, the interval was raised to 60 seconds / Android en sık dakikada bir tekrarlar, aralık 60 saniyeye çıkarıldı");
            every = 60_000;
        }
        long now = type == AlarmManager.RTC || type == AlarmManager.RTC_WAKEUP ? System.currentTimeMillis() : SystemClock.elapsedRealtime();
        long wait = Math.max(0, at - now);
        if (type >= AlarmManager.ELAPSED_REALTIME_WAKEUP && at > 1_000_000_000_000L) LabRuntime.warn("AlarmManager.ELAPSED_REALTIME needs SystemClock.elapsedRealtime(), not System.currentTimeMillis() / ELAPSED_REALTIME ile SystemClock.elapsedRealtime() kullanılır, System.currentTimeMillis() değil");
        cancel(target);
        Alarm a = new Alarm();
        a.target = target;
        a.every = every;
        a.clock = clock;
        a.due = SystemClock.uptimeMillis() + wait;
        synchronized (ALARMS) { ALARMS.add(a); }
        LabRuntime.handler().postAtTime(a, a.due);
    }

    /** null cancels everything. */
    public static void cancel(Object target) {
        synchronized (ALARMS) {
            for (Alarm a : new ArrayList<>(ALARMS)) {
                if (target != null && a.target != target) continue;
                ALARMS.remove(a);
                LabRuntime.handler().removeCallbacks(a);
            }
        }
    }

    public static AlarmManager.AlarmClockInfo nextClock() {
        Alarm next = null;
        synchronized (ALARMS) { for (Alarm a : ALARMS) if (a.clock != null && (next == null || a.due < next.due)) next = a; }
        return next == null ? null : next.clock;
    }
}
