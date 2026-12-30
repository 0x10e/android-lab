package android.content;

import android.app.ActivityManager;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.content.res.Resources;
import android.content.res.TypedArray;
import android.database.sqlite.SQLiteDatabase;
import android.graphics.drawable.Drawable;
import android.media.AudioManager;
import android.net.ConnectivityManager;
import android.os.BatteryManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.PowerManager;
import android.os.Vibrator;
import android.util.AttributeSet;
import android.view.Display;
import android.view.LayoutInflater;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import com.lab.LabBackground;
import com.lab.LabHost;
import com.lab.LabPermissions;
import com.lab.LabRuntime;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;

public abstract class Context {
    public static final int MODE_PRIVATE = 0;
    public static final int MODE_APPEND = 32768;
    public static final int MODE_ENABLE_WRITE_AHEAD_LOGGING = 8;
    public static final String LAYOUT_INFLATER_SERVICE = "layout_inflater";
    public static final String VIBRATOR_SERVICE = "vibrator";
    public static final String CLIPBOARD_SERVICE = "clipboard";
    public static final String INPUT_METHOD_SERVICE = "input_method";
    public static final String WINDOW_SERVICE = "window";
    public static final String AUDIO_SERVICE = "audio";
    public static final String NOTIFICATION_SERVICE = "notification";
    public static final String ALARM_SERVICE = "alarm";
    public static final String POWER_SERVICE = "power";
    public static final String BATTERY_SERVICE = "batterymanager";
    public static final String CONNECTIVITY_SERVICE = "connectivity";
    public static final String ACTIVITY_SERVICE = "activity";
    public static final String VIBRATOR_MANAGER_SERVICE = "vibrator_manager";
    public static final String SENSOR_SERVICE = "sensor";
    public static final String LOCATION_SERVICE = "location";
    public static final String WIFI_SERVICE = "wifi";
    public static final String TELEPHONY_SERVICE = "phone";
    public static final String JOB_SCHEDULER_SERVICE = "jobscheduler";
    public static final String KEYGUARD_SERVICE = "keyguard";
    public static final String DOWNLOAD_SERVICE = "download";
    public static final String CAMERA_SERVICE = "camera";
    public static final int BIND_AUTO_CREATE = 1;
    public static final int BIND_DEBUG_UNBIND = 2;
    public static final int BIND_NOT_FOREGROUND = 4;
    public static final int BIND_ABOVE_CLIENT = 8;
    public static final int BIND_IMPORTANT = 64;
    public static final int RECEIVER_VISIBLE_TO_INSTANT_APPS = 1;
    public static final int RECEIVER_EXPORTED = 2;
    public static final int RECEIVER_NOT_EXPORTED = 4;
    public static final int CONTEXT_IGNORE_SECURITY = 2;

    private static ClipboardManager clipboard;

    public Context getApplicationContext() {
        return LabRuntime.active ? LabRuntime.application() : this;
    }

    public SharedPreferences getSharedPreferences(String name, int mode) {
        if (!LabRuntime.active) return LabHost.getSharedPreferences(name);
        return new SharedPreferences.InMemory(LabRuntime.prefStore(name == null ? "null" : name));
    }

    /* ---------- private files and databases ---------- */

    private static File folder(String name) {
        File f = new File(LabRuntime.dataDir(), name);
        f.mkdirs();
        return f;
    }

    private static File child(File folder, String name) {
        if (name.indexOf('/') >= 0 || name.indexOf(File.separatorChar) >= 0) throw new IllegalArgumentException("File " + name + " contains a path separator");
        return new File(folder, name);
    }

    public File getDataDir() { return LabRuntime.dataDir(); }
    public File getFilesDir() { return folder("files"); }
    public File getCacheDir() { return folder("cache"); }
    public File getNoBackupFilesDir() { return folder("no_backup"); }
    public File getExternalCacheDir() { return folder("external/cache"); }
    public File getExternalFilesDir(String type) { return folder("external/files" + (type == null ? "" : "/" + type)); }
    public File getDir(String name, int mode) { return folder("app_" + name); }
    public File getFileStreamPath(String name) { return child(getFilesDir(), name); }
    public FileInputStream openFileInput(String name) throws FileNotFoundException { return new FileInputStream(getFileStreamPath(name)); }
    public FileOutputStream openFileOutput(String name, int mode) throws FileNotFoundException { return new FileOutputStream(getFileStreamPath(name), (mode & MODE_APPEND) != 0); }
    public boolean deleteFile(String name) { return getFileStreamPath(name).delete(); }
    public String[] fileList() { return getFilesDir().list(); }

    public File getDatabasePath(String name) { return new File(name).isAbsolute() ? new File(name) : child(folder("databases"), name); }
    public SQLiteDatabase openOrCreateDatabase(String name, int mode, SQLiteDatabase.CursorFactory factory) { return SQLiteDatabase.openOrCreateDatabase(getDatabasePath(name), factory); }
    public boolean deleteDatabase(String name) { return SQLiteDatabase.deleteDatabase(getDatabasePath(name)); }
    public String[] databaseList() { return folder("databases").list((dir, name) -> !name.endsWith("-journal")); }

    public android.content.res.AssetManager getAssets() {
        return getResources().getAssets();
    }

    public Resources getResources() {
        return Resources.getSystem();
    }

    public Resources.Theme getTheme() {
        return getResources().newTheme();
    }

    public final TypedArray obtainStyledAttributes(int[] attrs) { return getTheme().obtainStyledAttributes(attrs); }
    public final TypedArray obtainStyledAttributes(int resid, int[] attrs) { return getTheme().obtainStyledAttributes(resid, attrs); }
    public final TypedArray obtainStyledAttributes(AttributeSet set, int[] attrs) { return getTheme().obtainStyledAttributes(set, attrs, 0, 0); }
    public final TypedArray obtainStyledAttributes(AttributeSet set, int[] attrs, int defStyleAttr, int defStyleRes) { return getTheme().obtainStyledAttributes(set, attrs, defStyleAttr, defStyleRes); }

    public final String getString(int resId) {
        return LabRuntime.active ? getResources().getString(resId) : LabHost.getStringResource(resId);
    }

    public final String getString(int resId, Object... formatArgs) {
        return LabRuntime.active ? getResources().getString(resId, formatArgs) : String.format(LabHost.getStringResource(resId), formatArgs);
    }

    public final CharSequence getText(int resId) {
        return getString(resId);
    }

    public final int getColor(int id) {
        return getResources().getColor(id);
    }

    public final Drawable getDrawable(int id) {
        return getResources().getDrawable(id);
    }

    public final ColorStateList getColorStateList(int id) {
        return getResources().getColorStateList(id);
    }

    public String getPackageName() {
        return LabRuntime.packageName;
    }

    public PackageManager getPackageManager() {
        return PackageManager.labGet();
    }

    public int checkSelfPermission(String permission) { return LabPermissions.check(permission); }
    public int checkCallingOrSelfPermission(String permission) { return LabPermissions.check(permission); }

    public ContentResolver getContentResolver() { return ContentResolver.Lab.ONE; }

    public Context createPackageContext(String packageName, int flags) throws PackageManager.NameNotFoundException {
        if (packageName.equals(getPackageName())) return this;
        throw new PackageManager.NameNotFoundException("Application package " + packageName + " not found");
    }

    public void registerComponentCallbacks(ComponentCallbacks callback) { }
    public void unregisterComponentCallbacks(ComponentCallbacks callback) { }

    public ApplicationInfo getApplicationInfo() {
        ApplicationInfo i = new ApplicationInfo();
        i.packageName = i.processName = getPackageName();
        i.dataDir = LabRuntime.dataDir().getPath();
        i.targetSdkVersion = LabPermissions.target();
        i.nonLocalizedLabel = LabRuntime.appName;
        return i;
    }

    public android.os.Looper getMainLooper() { return android.os.Looper.getMainLooper(); }
    public java.util.concurrent.Executor getMainExecutor() { return LabRuntime.handler()::post; }
    public ClassLoader getClassLoader() { return Context.class.getClassLoader(); }

    /* ---------- services and broadcasts ---------- */

    public ComponentName startService(Intent service) { return LabBackground.start(service, false); }
    public ComponentName startForegroundService(Intent service) { return LabBackground.start(service, true); }
    public boolean stopService(Intent service) { return LabBackground.stop(service); }
    public boolean bindService(Intent service, ServiceConnection conn, int flags) { return LabBackground.bind(this, service, conn, flags); }
    public void unbindService(ServiceConnection conn) { LabBackground.unbind(conn); }
    public Intent registerReceiver(BroadcastReceiver receiver, IntentFilter filter) { return LabBackground.register(this, receiver, filter, null, 0); }
    public Intent registerReceiver(BroadcastReceiver receiver, IntentFilter filter, int flags) { return LabBackground.register(this, receiver, filter, null, flags); }
    public Intent registerReceiver(BroadcastReceiver receiver, IntentFilter filter, String broadcastPermission, Handler scheduler) { return LabBackground.register(this, receiver, filter, scheduler, 0); }
    public Intent registerReceiver(BroadcastReceiver receiver, IntentFilter filter, String broadcastPermission, Handler scheduler, int flags) { return LabBackground.register(this, receiver, filter, scheduler, flags); }
    public void unregisterReceiver(BroadcastReceiver receiver) { LabBackground.unregister(receiver); }
    public void sendBroadcast(Intent intent) { LabBackground.send(intent, false, null, 0, null, null); }
    public void sendBroadcast(Intent intent, String receiverPermission) { sendBroadcast(intent); }
    public void sendOrderedBroadcast(Intent intent, String receiverPermission) { LabBackground.send(intent, true, null, 0, null, null); }

    public void sendOrderedBroadcast(Intent intent, String receiverPermission, BroadcastReceiver resultReceiver, Handler scheduler, int initialCode, String initialData, Bundle initialExtras) {
        LabBackground.send(intent, true, resultReceiver, initialCode, initialData, initialExtras);
    }

    @Deprecated public void sendStickyBroadcast(Intent intent) { LabBackground.sendSticky(intent); }
    @Deprecated public void removeStickyBroadcast(Intent intent) { LabBackground.removeSticky(intent); }

    public Object getSystemService(String name) {
        switch (name) {
            case LAYOUT_INFLATER_SERVICE: return LayoutInflater.from(this);
            case VIBRATOR_SERVICE: return Vibrator.labCreate();
            case INPUT_METHOD_SERVICE: return new InputMethodManager();
            case AUDIO_SERVICE: return new AudioManager();
            case WINDOW_SERVICE: return (WindowManager) Display::new;
            case NOTIFICATION_SERVICE: return new NotificationManager();
            case ALARM_SERVICE: return new AlarmManager();
            case POWER_SERVICE: return new PowerManager();
            case BATTERY_SERVICE: return new BatteryManager();
            case CONNECTIVITY_SERVICE: return new ConnectivityManager();
            case ACTIVITY_SERVICE: return new ActivityManager();
            case CLIPBOARD_SERVICE:
                if (clipboard == null) clipboard = new ClipboardManager();
                return clipboard;
            default:
                LabRuntime.warn("getSystemService(\"" + name + "\") sanal telefonda desteklenmiyor (null döner).");
                return null;
        }
    }

    public final <T> T getSystemService(Class<T> serviceClass) {
        for (String s : new String[]{LAYOUT_INFLATER_SERVICE, VIBRATOR_SERVICE, INPUT_METHOD_SERVICE, AUDIO_SERVICE, WINDOW_SERVICE, CLIPBOARD_SERVICE,
            NOTIFICATION_SERVICE, ALARM_SERVICE, POWER_SERVICE, BATTERY_SERVICE, CONNECTIVITY_SERVICE, ACTIVITY_SERVICE}) {
            Object o = getSystemService(s);
            if (serviceClass.isInstance(o)) return serviceClass.cast(o);
        }
        LabRuntime.warn("getSystemService(" + serviceClass.getSimpleName() + ".class) sanal telefonda desteklenmiyor (null döner).");
        return null;
    }

    public void startActivity(Intent intent) {
        if (LabRuntime.active) LabRuntime.startActivity(intent, LabRuntime.activityOf(this), -1);
        else LabHost.recordStartActivity(intent);
    }

    public void startActivity(Intent intent, Bundle options) {
        startActivity(intent);
    }
}
