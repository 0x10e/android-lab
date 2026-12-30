package androidx.core.os;

public final class TraceCompat {
    private TraceCompat() {}
    public static boolean isEnabled() { return false; }
    public static void beginSection(String sectionName) { }
    public static void endSection() { }
}
