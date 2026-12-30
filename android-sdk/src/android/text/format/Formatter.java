package android.text.format;

import android.content.Context;

public final class Formatter {
    private Formatter() {}

    public static String formatFileSize(Context context, long sizeBytes) {
        String[] units = {"B", "kB", "MB", "GB", "TB", "PB"};
        double v = Math.abs((double) sizeBytes);
        int u = 0;
        while (v > 900 && u < units.length - 1) { v /= 1000; u++; }
        String n = u == 0 || v >= 100 ? String.format("%.0f", v) : v < 1 ? String.format("%.2f", v) : v < 10 ? String.format("%.2f", v) : String.format("%.1f", v);
        return (sizeBytes < 0 ? "-" : "") + n + " " + units[u];
    }

    public static String formatShortFileSize(Context context, long sizeBytes) { return formatFileSize(context, sizeBytes); }
}
