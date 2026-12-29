package android.text;

import java.util.Arrays;

public class TextUtils {
    public enum TruncateAt { START, MIDDLE, END, MARQUEE }

    public static boolean isEmpty(CharSequence str) { return str == null || str.length() == 0; }
    public static int getTrimmedLength(CharSequence s) { return s.toString().trim().length(); }

    public static boolean equals(CharSequence a, CharSequence b) {
        return a == b || a != null && b != null && a.toString().equals(b.toString());
    }

    public static boolean isDigitsOnly(CharSequence str) {
        for (int i = 0; i < str.length(); i++) if (!Character.isDigit(str.charAt(i))) return false;
        return true;
    }

    public static String join(CharSequence delimiter, Object[] tokens) {
        return join(delimiter, Arrays.asList(tokens));
    }

    public static String join(CharSequence delimiter, Iterable<?> tokens) {
        StringBuilder sb = new StringBuilder();
        for (Object t : tokens) sb.append(sb.length() > 0 ? delimiter : "").append(t);
        return sb.toString();
    }
}
