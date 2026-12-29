package android.content.pm;

public abstract class PackageManager {
    public static final int PERMISSION_GRANTED = 0;
    public static final int PERMISSION_DENIED = -1;
    public static final String FEATURE_CAMERA = "android.hardware.camera";
    public static final String FEATURE_CAMERA_ANY = "android.hardware.camera.any";

    public abstract boolean hasSystemFeature(String featureName);

    public static PackageManager labGet() {
        return new PackageManager() {
            @Override public boolean hasSystemFeature(String featureName) { return false; }
        };
    }
}
