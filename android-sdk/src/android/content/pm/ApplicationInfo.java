package android.content.pm;

public class ApplicationInfo extends PackageItemInfo {
    public static final int FLAG_SYSTEM = 1;
    public static final int FLAG_DEBUGGABLE = 2;
    public String processName;
    public String className;
    public String dataDir;
    public String sourceDir;
    public int flags = FLAG_DEBUGGABLE;
    public int uid = 10000;
    public int targetSdkVersion;
    public int minSdkVersion;
    public boolean enabled = true;
}
