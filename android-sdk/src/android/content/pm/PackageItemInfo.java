package android.content.pm;

public class PackageItemInfo {
    public String name;
    public String packageName;
    public CharSequence nonLocalizedLabel;
    public int labelRes;
    public int icon;
    public android.os.Bundle metaData;

    public CharSequence loadLabel(PackageManager pm) { return com.lab.LabRuntime.appName; }
}
