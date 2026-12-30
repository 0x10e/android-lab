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
        boolean first = true;
        for (Object t : tokens) {
            if (!first) sb.append(delimiter);
            first = false;
            sb.append(t);
        }
        return sb.toString();
    }

    public static String[] split(String text, String expression) { return text.length() == 0 ? new String[0] : text.split(expression, -1); }
    public static String[] split(String text, java.util.regex.Pattern pattern) { return text.length() == 0 ? new String[0] : pattern.split(text, -1); }
    public static CharSequence concat(CharSequence... text) { return join("", text); }
    public static int indexOf(CharSequence s, char ch) { return s.toString().indexOf(ch); }
    public static CharSequence replace(CharSequence template, String[] sources, CharSequence[] destinations) { String s = template.toString(); for (int i = 0; i < sources.length; i++) s = s.replace(sources[i], destinations[i]); return s; }

    public static String htmlEncode(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("'", "&#39;").replace("\"", "&quot;");
    }
}
