package android.net;

public class TrafficStats {
    public static final int UNSUPPORTED = -1;
    public static void setThreadStatsTag(int tag) { }
    public static int getThreadStatsTag() { return -1; }
    public static void clearThreadStatsTag() { }
    public static long getTotalRxBytes() { return 0; }
    public static long getTotalTxBytes() { return 0; }
}
