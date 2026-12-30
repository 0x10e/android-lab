package android.util;

import com.lab.LabHost;
import com.lab.LabRuntime;

public final class Log {
    public static final int VERBOSE = 2;
    public static final int DEBUG = 3;
    public static final int INFO = 4;
    public static final int WARN = 5;
    public static final int ERROR = 6;
    public static final int ASSERT = 7;

    private static int write(String level, String tag, String msg, Throwable tr) {
        String text = tr == null ? msg : (msg == null ? "" : msg + "\n") + getStackTraceString(tr);
        if (LabRuntime.active) LabRuntime.log(level, tag, text);
        else LabHost.recordLog(level, tag, text);
        return 0;
    }

    public static String getStackTraceString(Throwable tr) {
        if (tr == null) return "";
        StringBuilder sb = new StringBuilder(tr.toString());
        for (StackTraceElement e : tr.getStackTrace()) if (!e.getClassName().startsWith("com.lab.Lab")) sb.append("\n\tat ").append(e);
        return sb.toString();
    }

    public static boolean isLoggable(String tag, int level) { return level >= INFO; }
    public static int v(String tag, String msg) { return write("V", tag, msg, null); }
    public static int v(String tag, String msg, Throwable tr) { return write("V", tag, msg, tr); }
    public static int d(String tag, String msg) { return write("D", tag, msg, null); }
    public static int d(String tag, String msg, Throwable tr) { return write("D", tag, msg, tr); }
    public static int i(String tag, String msg) { return write("I", tag, msg, null); }
    public static int i(String tag, String msg, Throwable tr) { return write("I", tag, msg, tr); }
    public static int w(String tag, String msg) { return write("W", tag, msg, null); }
    public static int w(String tag, String msg, Throwable tr) { return write("W", tag, msg, tr); }
    public static int w(String tag, Throwable tr) { return write("W", tag, null, tr); }
    public static int e(String tag, String msg) { return write("E", tag, msg, null); }
    public static int e(String tag, String msg, Throwable tr) { return write("E", tag, msg, tr); }
    public static int println(int priority, String tag, String msg) { return write(priority >= ASSERT ? "E" : "VDIWE".substring(Math.max(0, priority - 2), Math.max(1, priority - 1)), tag, msg, null); }
    public static int wtf(String tag, Throwable tr) { return write("E", tag, null, tr); }
    public static int wtf(String tag, String msg, Throwable tr) { return write("E", tag, msg, tr); }
    public static int wtf(String tag, String msg) { return write("E", tag, msg, null); }
}
