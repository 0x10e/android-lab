package android.app;

import com.lab.LabRuntime;

import java.util.ArrayList;
import java.util.List;

public class ActivityManager {
    public static class MemoryInfo {
        public long availMem = 3L << 30;
        public long totalMem = 6L << 30;
        public long threshold = 200L << 20;
        public boolean lowMemory;
    }

    public static class RunningAppProcessInfo {
        public static final int IMPORTANCE_FOREGROUND = 100;
        public static final int IMPORTANCE_VISIBLE = 200;
        public static final int IMPORTANCE_SERVICE = 300;
        public static final int IMPORTANCE_CACHED = 400;
        public String processName;
        public int pid;
        public int uid = 10000;
        public int importance;
        public String[] pkgList;
    }

    public boolean isLowRamDevice() { return false; }
    public int getMemoryClass() { return 256; }
    public int getLargeMemoryClass() { return 512; }
    public void getMemoryInfo(MemoryInfo outInfo) { }

    public List<RunningAppProcessInfo> getRunningAppProcesses() {
        RunningAppProcessInfo i = new RunningAppProcessInfo();
        i.processName = LabRuntime.packageName;
        i.pid = android.os.Process.myPid();
        i.pkgList = new String[]{LabRuntime.packageName};
        i.importance = LabRuntime.background ? RunningAppProcessInfo.IMPORTANCE_CACHED : RunningAppProcessInfo.IMPORTANCE_FOREGROUND;
        List<RunningAppProcessInfo> out = new ArrayList<>();
        out.add(i);
        return out;
    }
}
