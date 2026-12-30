package android.app;

import android.content.ComponentCallbacks2;
import android.content.Context;
import android.content.ContextWrapper;
import android.content.Intent;
import android.content.res.Configuration;
import android.os.IBinder;
import com.lab.LabBackground;
import com.lab.LabRuntime;

public abstract class Service extends ContextWrapper implements ComponentCallbacks2 {
    public static final int START_STICKY_COMPATIBILITY = 0;
    public static final int START_STICKY = 1;
    public static final int START_NOT_STICKY = 2;
    public static final int START_REDELIVER_INTENT = 3;
    public static final int START_FLAG_REDELIVERY = 1;
    public static final int START_FLAG_RETRY = 2;
    public static final int STOP_FOREGROUND_REMOVE = 1;
    public static final int STOP_FOREGROUND_DETACH = 2;

    public LabBackground.Running labRunning;

    public Service() { super(null); }

    public final void labAttach(LabBackground.Running r) {
        labRunning = r;
        attachBaseContext(LabRuntime.application());
    }

    public final Application getApplication() { return LabRuntime.application(); }
    public void onCreate() { }
    @Deprecated public void onStart(Intent intent, int startId) { }
    public int onStartCommand(Intent intent, int flags, int startId) { onStart(intent, startId); return START_STICKY; }
    public void onDestroy() { }
    public abstract IBinder onBind(Intent intent);
    public boolean onUnbind(Intent intent) { return false; }
    public void onRebind(Intent intent) { }
    public void onTaskRemoved(Intent rootIntent) { }
    public void onTimeout(int startId) { }
    @Override public void onConfigurationChanged(Configuration newConfig) { }
    @Override public void onLowMemory() { }
    @Override public void onTrimMemory(int level) { }

    public final void stopSelf() { stopSelf(-1); }
    public final void stopSelf(int startId) { stopSelfResult(startId); }
    public final boolean stopSelfResult(int startId) { return LabBackground.stopSelf(this, startId); }
    public final void startForeground(int id, Notification notification) { LabBackground.foreground(this, id, notification, -1); }
    public final void startForeground(int id, Notification notification, int foregroundServiceType) { LabBackground.foreground(this, id, notification, foregroundServiceType); }
    @Deprecated public final void stopForeground(boolean removeNotification) { stopForeground(removeNotification ? STOP_FOREGROUND_REMOVE : 0); }
    public final void stopForeground(int notificationBehavior) { LabBackground.background(this, notificationBehavior == STOP_FOREGROUND_REMOVE); }
    public final int getForegroundServiceType() { return labRunning == null || labRunning.foreground == 0 ? 0 : labRunning.type; }
}
