package android.os;

public final class StrictMode {
    private static volatile ThreadPolicy policy = ThreadPolicy.LAX;
    private static volatile boolean set;

    private StrictMode() {}

    public static void setThreadPolicy(ThreadPolicy p) { policy = p; set = true; }
    public static ThreadPolicy getThreadPolicy() { return policy; }
    public static void setVmPolicy(VmPolicy p) { }
    public static VmPolicy getVmPolicy() { return VmPolicy.LAX; }
    public static void enableDefaults() { }
    public static ThreadPolicy allowThreadDiskReads() { return policy; }
    public static ThreadPolicy allowThreadDiskWrites() { return policy; }
    public static void noteSlowCall(String name) { }

    /** Without a policy of the app, Android stops network calls on the main thread. */
    public static boolean labAllowsNetwork() { return set && !policy.death; }

    public static final class ThreadPolicy {
        public static final ThreadPolicy LAX = new ThreadPolicy(false);
        private final boolean death;
        private ThreadPolicy(boolean death) { this.death = death; }

        public static final class Builder {
            private boolean death;
            public Builder() { }
            public Builder(ThreadPolicy p) { death = p.death; }
            public Builder detectAll() { return this; }
            public Builder permitAll() { death = false; return this; }
            public Builder detectNetwork() { return this; }
            public Builder permitNetwork() { death = false; return this; }
            public Builder detectDiskReads() { return this; }
            public Builder permitDiskReads() { return this; }
            public Builder detectDiskWrites() { return this; }
            public Builder permitDiskWrites() { return this; }
            public Builder detectCustomSlowCalls() { return this; }
            public Builder permitCustomSlowCalls() { return this; }
            public Builder detectUnbufferedIo() { return this; }
            public Builder permitUnbufferedIo() { return this; }
            public Builder detectResourceMismatches() { return this; }
            public Builder permitResourceMismatches() { return this; }
            public Builder penaltyLog() { return this; }
            public Builder penaltyDialog() { return this; }
            public Builder penaltyFlashScreen() { return this; }
            public Builder penaltyDropBox() { return this; }
            public Builder penaltyDeath() { return this; }
            public Builder penaltyDeathOnNetwork() { death = true; return this; }
            public ThreadPolicy build() { return new ThreadPolicy(death); }
        }
    }

    public static final class VmPolicy {
        public static final VmPolicy LAX = new VmPolicy();

        public static final class Builder {
            public Builder() { }
            public Builder(VmPolicy p) { }
            public Builder detectAll() { return this; }
            public Builder detectLeakedClosableObjects() { return this; }
            public Builder detectLeakedSqlLiteObjects() { return this; }
            public Builder detectFileUriExposure() { return this; }
            public Builder penaltyLog() { return this; }
            public Builder penaltyDeath() { return this; }
            public VmPolicy build() { return LAX; }
        }
    }
}
