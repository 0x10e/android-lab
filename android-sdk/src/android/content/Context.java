package android.content;

import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.content.res.Resources;
import android.database.sqlite.SQLiteDatabase;
import android.graphics.drawable.Drawable;
import android.media.AudioManager;
import android.os.Bundle;
import android.os.Vibrator;
import android.view.Display;
import android.view.LayoutInflater;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import com.lab.LabHost;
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

    public int checkSelfPermission(String permission) {
        return PackageManager.PERMISSION_GRANTED;
    }

    public Object getSystemService(String name) {
        switch (name) {
            case LAYOUT_INFLATER_SERVICE: return LayoutInflater.from(this);
            case VIBRATOR_SERVICE: return Vibrator.labCreate();
            case INPUT_METHOD_SERVICE: return new InputMethodManager();
            case AUDIO_SERVICE: return new AudioManager();
            case WINDOW_SERVICE: return (WindowManager) Display::new;
            case CLIPBOARD_SERVICE:
                if (clipboard == null) clipboard = new ClipboardManager();
                return clipboard;
            default:
                LabRuntime.warn("getSystemService(\"" + name + "\") sanal telefonda desteklenmiyor (null döner).");
                return null;
        }
    }

    public final <T> T getSystemService(Class<T> serviceClass) {
        for (String s : new String[]{LAYOUT_INFLATER_SERVICE, VIBRATOR_SERVICE, INPUT_METHOD_SERVICE, AUDIO_SERVICE, WINDOW_SERVICE, CLIPBOARD_SERVICE}) {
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
