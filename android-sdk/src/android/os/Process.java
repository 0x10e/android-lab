package android.os;

public class Process {
    public static final int THREAD_PRIORITY_DEFAULT = 0;
    public static final int THREAD_PRIORITY_LOWEST = 19;
    public static final int THREAD_PRIORITY_BACKGROUND = 10;
    public static final int THREAD_PRIORITY_FOREGROUND = -2;
    public static final int THREAD_PRIORITY_DISPLAY = -4;
    public static final int THREAD_PRIORITY_URGENT_DISPLAY = -8;
    public static final int THREAD_PRIORITY_AUDIO = -16;
    public static final int THREAD_PRIORITY_MORE_FAVORABLE = -1;
    public static final int THREAD_PRIORITY_LESS_FAVORABLE = 1;
    public static final int SIGNAL_KILL = 9;
    public static final int SYSTEM_UID = 1000;
    private static final ThreadLocal<Integer> PRIORITY = ThreadLocal.withInitial(() -> 0);

    public static final int myPid() { return (int) ProcessHandle.current().pid(); }
    public static final int myTid() { return (int) Thread.currentThread().getId(); }
    public static final int myUid() { return 10000; }
    public static final void setThreadPriority(int priority) { PRIORITY.set(priority); }
    public static final void setThreadPriority(int tid, int priority) { }
    public static final int getThreadPriority(int tid) { return PRIORITY.get(); }
    public static final void killProcess(int pid) { if (pid == myPid()) System.exit(0); }
    public static final long getElapsedCpuTime() { return SystemClock.uptimeMillis(); }
}
