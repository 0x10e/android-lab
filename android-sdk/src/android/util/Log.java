package android.util;

import com.lab.LabHost;

public class Log {
    public static int v(String tag, String msg) {
        LabHost.recordLog("V", tag, msg);
        return 0;
    }

    public static int d(String tag, String msg) {
        LabHost.recordLog("D", tag, msg);
        return 0;
    }

    public static int i(String tag, String msg) {
        LabHost.recordLog("I", tag, msg);
        return 0;
    }

    public static int w(String tag, String msg) {
        LabHost.recordLog("W", tag, msg);
        return 0;
    }

    public static int e(String tag, String msg) {
        LabHost.recordLog("E", tag, msg);
        return 0;
    }
}
