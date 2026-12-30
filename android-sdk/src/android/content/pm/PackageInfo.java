package android.content.pm;

public class PackageInfo {
    public String packageName;
    public int versionCode;
    public String versionName;
    public ApplicationInfo applicationInfo;
    public String[] requestedPermissions;
    public long firstInstallTime;
    public long lastUpdateTime;

    public long getLongVersionCode() { return versionCode; }
}
