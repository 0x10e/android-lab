package android.os;

public final class PowerManager {
    public static final int PARTIAL_WAKE_LOCK = 1;
    public static final int SCREEN_DIM_WAKE_LOCK = 6;
    public static final int SCREEN_BRIGHT_WAKE_LOCK = 10;
    public static final int FULL_WAKE_LOCK = 26;
    public static final int ACQUIRE_CAUSES_WAKEUP = 268435456;
    public static final int ON_AFTER_RELEASE = 536870912;

    public final class WakeLock {
        private int count;
        private boolean counted = true;

        public void acquire() {
            com.lab.LabPermissions.need(null, "android.permission.WAKE_LOCK", "WakeLock");
            count = counted ? count + 1 : 1;
        }

        public void acquire(long timeout) { acquire(); }

        public void release() {
            if (count <= 0) throw new RuntimeException("WakeLock under-locked");
            count--;
        }

        public void release(int flags) { release(); }
        public boolean isHeld() { return count > 0; }
        public void setReferenceCounted(boolean value) { counted = value; }
    }

    public WakeLock newWakeLock(int levelAndFlags, String tag) { return new WakeLock(); }
    public boolean isInteractive() { return true; }
    @Deprecated public boolean isScreenOn() { return true; }
    public boolean isPowerSaveMode() { return false; }
    public boolean isIgnoringBatteryOptimizations(String packageName) { return false; }
    public boolean isDeviceIdleMode() { return false; }
}
