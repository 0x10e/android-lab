package android.os;

public final class SystemClock {
    private static final long START = System.nanoTime();

    public static long uptimeMillis() { return 600_000 + (System.nanoTime() - START) / 1_000_000; }
    public static long elapsedRealtime() { return uptimeMillis(); }
    public static long elapsedRealtimeNanos() { return 600_000_000_000L + System.nanoTime() - START; }
    public static long currentThreadTimeMillis() { return uptimeMillis(); }

    public static void sleep(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }
}
