package android.content.pm;

import com.lab.LabRuntime;

public abstract class PackageManager {
    public static final int PERMISSION_GRANTED = 0;
    public static final int PERMISSION_DENIED = -1;
    public static final int GET_ACTIVITIES = 1;
    public static final int GET_META_DATA = 128;
    public static final int GET_PERMISSIONS = 4096;
    public static final int COMPONENT_ENABLED_STATE_DEFAULT = 0;
    public static final int COMPONENT_ENABLED_STATE_ENABLED = 1;
    public static final int COMPONENT_ENABLED_STATE_DISABLED = 2;
    public static final int DONT_KILL_APP = 1;
    public static final String FEATURE_CAMERA = "android.hardware.camera";
    public static final String FEATURE_CAMERA_ANY = "android.hardware.camera.any";

    public static class NameNotFoundException extends android.util.AndroidException {
        public NameNotFoundException() { }
        public NameNotFoundException(String name) { super(name); }
    }

    public abstract boolean hasSystemFeature(String featureName);

    public PackageInfo getPackageInfo(String packageName, int flags) throws NameNotFoundException {
        PackageInfo i = new PackageInfo();
        i.applicationInfo = getApplicationInfo(packageName, flags);
        i.packageName = packageName;
        i.versionCode = LabRuntime.versionCode;
        i.versionName = LabRuntime.versionName;
        return i;
    }

    public ApplicationInfo getApplicationInfo(String packageName, int flags) throws NameNotFoundException {
        if (!LabRuntime.packageName.equals(packageName)) throw new NameNotFoundException(packageName);
        return LabRuntime.application().getApplicationInfo();
    }

    public android.content.res.Resources getResourcesForApplication(String packageName) throws NameNotFoundException {
        if (packageName.equals(LabRuntime.packageName)) return android.content.res.Resources.getSystem();
        throw new NameNotFoundException(packageName);
    }

    public CharSequence getApplicationLabel(ApplicationInfo info) { return LabRuntime.appName; }
    public int checkPermission(String permName, String packageName) { return com.lab.LabPermissions.check(permName); }
    public void setComponentEnabledSetting(android.content.ComponentName componentName, int newState, int flags) { com.lab.LabBackground.enable(componentName.getClassName(), newState != COMPONENT_ENABLED_STATE_DISABLED); }
    public android.content.Intent getLaunchIntentForPackage(String packageName) { return packageName.equals(LabRuntime.packageName) ? LabRuntime.launchIntent() : null; }

    public static PackageManager labGet() {
        return new PackageManager() {
            @Override public boolean hasSystemFeature(String featureName) { return false; }
        };
    }
}
