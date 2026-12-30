package android.app;

import android.content.ComponentCallbacks2;
import android.content.ContextWrapper;
import android.content.res.Configuration;
import android.os.Bundle;

import java.util.ArrayList;
import java.util.List;

public class Application extends ContextWrapper implements ComponentCallbacks2 {
    public interface ActivityLifecycleCallbacks {
        default void onActivityPreCreated(Activity activity, Bundle savedInstanceState) { }
        void onActivityCreated(Activity activity, Bundle savedInstanceState);
        void onActivityStarted(Activity activity);
        void onActivityResumed(Activity activity);
        void onActivityPaused(Activity activity);
        void onActivityStopped(Activity activity);
        void onActivitySaveInstanceState(Activity activity, Bundle outState);
        void onActivityDestroyed(Activity activity);
    }

    private final List<ActivityLifecycleCallbacks> callbacks = new ArrayList<>();

    public Application() { super(null); }

    public final void labStart() { if (getBaseContext() == null) attachBaseContext(new android.content.ContextWrapper(null)); }

    public void onCreate() { }
    public void onTerminate() { }
    @Override public void onConfigurationChanged(Configuration newConfig) { }
    @Override public void onLowMemory() { }
    @Override public void onTrimMemory(int level) { }
    public static String getProcessName() { return com.lab.LabRuntime.packageName; }
    public void registerActivityLifecycleCallbacks(ActivityLifecycleCallbacks callback) { callbacks.add(callback); }
    public void unregisterActivityLifecycleCallbacks(ActivityLifecycleCallbacks callback) { callbacks.remove(callback); }

    public final void labStage(Activity a, String stage, Bundle b) {
        for (ActivityLifecycleCallbacks c : new ArrayList<>(callbacks)) {
            switch (stage) {
                case "onCreate": c.onActivityCreated(a, b); break;
                case "onStart": c.onActivityStarted(a); break;
                case "onResume": c.onActivityResumed(a); break;
                case "onPause": c.onActivityPaused(a); break;
                case "onStop": c.onActivityStopped(a); break;
                case "onDestroy": c.onActivityDestroyed(a); break;
                case "save": c.onActivitySaveInstanceState(a, b); break;
                default: break;
            }
        }
    }
}
