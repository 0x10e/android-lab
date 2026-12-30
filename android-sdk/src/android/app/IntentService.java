package android.app;

import android.content.Intent;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.IBinder;

/** Handles one intent after another on its own thread, then stops. */
@Deprecated
public abstract class IntentService extends Service {
    private final String name;
    private boolean redelivery;
    private HandlerThread thread;
    private Handler handler;

    public IntentService(String name) { this.name = name; }
    public void setIntentRedelivery(boolean enabled) { redelivery = enabled; }

    @Override
    public void onCreate() {
        super.onCreate();
        thread = new HandlerThread("IntentService[" + name + "]");
        thread.start();
        handler = new Handler(thread.getLooper());
    }

    @Override
    public void onStart(Intent intent, int startId) {
        handler.post(() -> {
            onHandleIntent(intent);
            stopSelf(startId);
        });
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        onStart(intent, startId);
        return redelivery ? START_REDELIVER_INTENT : START_NOT_STICKY;
    }

    @Override public void onDestroy() { thread.quit(); }
    @Override public IBinder onBind(Intent intent) { return null; }
    protected abstract void onHandleIntent(Intent intent);
}
