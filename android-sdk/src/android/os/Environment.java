package android.os;

import com.lab.LabRuntime;

import java.io.File;

/** The shared storage of the virtual phone is a folder of the app. */
public class Environment {
    public static final String MEDIA_MOUNTED = "mounted";
    public static final String MEDIA_MOUNTED_READ_ONLY = "mounted_ro";
    public static final String MEDIA_UNMOUNTED = "unmounted";
    public static String DIRECTORY_MUSIC = "Music";
    public static String DIRECTORY_ALARMS = "Alarms";
    public static String DIRECTORY_NOTIFICATIONS = "Notifications";
    public static String DIRECTORY_PICTURES = "Pictures";
    public static String DIRECTORY_MOVIES = "Movies";
    public static String DIRECTORY_DOWNLOADS = "Download";
    public static String DIRECTORY_DCIM = "DCIM";
    public static String DIRECTORY_DOCUMENTS = "Documents";

    private static File folder(String name) {
        File f = new File(LabRuntime.dataDir(), "sdcard" + (name == null || name.isEmpty() ? "" : "/" + name));
        f.mkdirs();
        return f;
    }

    public static String getExternalStorageState() { return MEDIA_MOUNTED; }
    public static String getExternalStorageState(File path) { return MEDIA_MOUNTED; }
    public static File getExternalStorageDirectory() { return folder(null); }
    public static File getExternalStoragePublicDirectory(String type) { return folder(type); }
    public static File getDataDirectory() { return LabRuntime.dataDir(); }
    public static File getDownloadCacheDirectory() { return folder("cache"); }
    public static File getRootDirectory() { return folder("system"); }
    public static boolean isExternalStorageLegacy() { return false; }
    public static boolean isExternalStorageManager() { return false; }
    public static boolean isExternalStorageEmulated() { return true; }
    public static boolean isExternalStorageRemovable() { return false; }
}
