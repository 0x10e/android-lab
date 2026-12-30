package androidx.core.util;

public class ObjectsCompat {
    private ObjectsCompat() {}
    public static boolean equals(Object a, Object b) { return java.util.Objects.equals(a, b); }
    public static int hashCode(Object o) { return java.util.Objects.hashCode(o); }
    public static int hash(Object... values) { return java.util.Objects.hash(values); }
    public static String toString(Object o, String nullDefault) { return java.util.Objects.toString(o, nullDefault); }
    public static <T> T requireNonNull(T obj) { return java.util.Objects.requireNonNull(obj); }
    public static <T> T requireNonNull(T obj, String message) { return java.util.Objects.requireNonNull(obj, message); }
}
