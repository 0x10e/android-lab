package com.lab;

import android.view.Gravity;

import java.util.Locale;

/** Converts between runtime values and XML attribute notation. */
public final class LabFormat {
    /** 1080 x 2400 px at 420 dpi, like the default Android Studio emulator. */
    public static final float DENSITY = 2.625f;
    /** Of the device chosen for the virtual phone, held upright. */
    public static int SCREEN_W = 1080;
    public static int SCREEN_H = 2400;

    private static final Object[][] GRAVITY = {
        {"fill", Gravity.FILL}, {"center", Gravity.CENTER},
        {"fill_horizontal", Gravity.FILL_HORIZONTAL}, {"fill_vertical", Gravity.FILL_VERTICAL},
        {"start", Gravity.START}, {"end", Gravity.END}, {"left", Gravity.LEFT}, {"right", Gravity.RIGHT},
        {"top", Gravity.TOP}, {"bottom", Gravity.BOTTOM},
        {"center_horizontal", Gravity.CENTER_HORIZONTAL}, {"center_vertical", Gravity.CENTER_VERTICAL}
    };

    private static final Object[][] INPUT = {
        {"none", 0}, {"text", 1}, {"textCapCharacters", 0x1001}, {"textCapWords", 0x2001}, {"textCapSentences", 0x4001},
        {"textAutoCorrect", 0x8001}, {"textAutoComplete", 0x10001}, {"textMultiLine", 0x20001}, {"textImeMultiLine", 0x40001},
        {"textNoSuggestions", 0x80001}, {"textUri", 0x11}, {"textEmailAddress", 0x21}, {"textEmailSubject", 0x31},
        {"textShortMessage", 0x41}, {"textLongMessage", 0x51}, {"textPersonName", 0x61}, {"textPostalAddress", 0x71},
        {"textPassword", 0x81}, {"textVisiblePassword", 0x91}, {"textWebPassword", 0xe1}, {"number", 2}, {"numberSigned", 0x1002},
        {"numberDecimal", 0x2002}, {"numberPassword", 0x12}, {"phone", 3}, {"datetime", 4}, {"date", 0x14}, {"time", 0x24}
    };

    private LabFormat() {}

    public static String color(int c) {
        return String.format(Locale.ROOT, "#%08X", c);
    }

    /** #RGB, #ARGB, #RRGGBB and #AARRGGBB; null when it is not a colour. */
    public static Integer parseColor(String s) {
        if (s == null || !s.startsWith("#")) return null;
        String h = s.substring(1).trim();
        if (h.length() == 3 || h.length() == 4) {
            StringBuilder sb = new StringBuilder();
            for (char ch : h.toCharArray()) sb.append(ch).append(ch);
            h = sb.toString();
        }
        if (h.length() == 6) h = "FF" + h;
        if (h.length() != 8) return null;
        try {
            return (int) Long.parseLong(h, 16);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    public static String number(float v) {
        String s = String.format(Locale.ROOT, "%.2f", v);
        return s.replaceAll("0+$", "").replaceAll("\\.$", "");
    }

    /** Four decimals, for scales and alpha values that are animated. */
    public static String fine(float v) {
        String s = String.format(Locale.ROOT, "%.4f", v);
        return s.replaceAll("0+$", "").replaceAll("\\.$", "");
    }

    public static String dp(float px) {
        return number(px / DENSITY) + "dp";
    }

    /** "16dp", "18sp", "10px", "2mm" ... in pixels; def when it cannot be read. */
    public static float px(String s, float def) {
        if (s == null) return def;
        int e = s.length();
        while (e > 0 && Character.isLetter(s.charAt(e - 1))) e--;
        float v;
        try {
            v = Float.parseFloat(s.substring(0, e).trim());
        } catch (NumberFormatException x) {
            return def;
        }
        switch (s.substring(e)) {
            case "px": return v;
            case "pt": return v * DENSITY * 160 / 72;
            case "in": return v * DENSITY * 160;
            case "mm": return v * DENSITY * 160 / 25.4f;
            default: return v * DENSITY;
        }
    }

    /** match_parent, wrap_content or a dimension. */
    public static String size(int v) {
        return v == -1 ? "match_parent" : v == -2 ? "wrap_content" : dp(v);
    }

    public static int parseSize(String s, int def) {
        if (s == null) return def;
        if (s.equals("match_parent") || s.equals("fill_parent")) return -1;
        if (s.equals("wrap_content")) return -2;
        return Math.round(px(s, def));
    }

    public static int parseGravity(String s, int def) {
        if (s == null || s.isEmpty()) return def;
        int g = 0;
        for (String part : s.split("\\|"))
            for (Object[] e : GRAVITY) if (e[0].equals(part.trim())) g |= (Integer) e[1];
        return g;
    }

    public static String gravity(int g) {
        StringBuilder sb = new StringBuilder();
        for (Object[] e : GRAVITY) if ((Integer) e[1] == g) return (String) e[0];
        int h = g & Gravity.RELATIVE_HORIZONTAL_GRAVITY_MASK;
        int v = g & Gravity.VERTICAL_GRAVITY_MASK;
        for (int part : new int[]{v, h})
            for (Object[] e : GRAVITY)
                if (part != 0 && (Integer) e[1] == part) sb.append(sb.length() > 0 ? "|" : "").append(e[0]);
        return sb.toString();
    }

    public static int parseInputType(String s) {
        int t = 0;
        if (s != null)
            for (String part : s.split("\\|"))
                for (Object[] e : INPUT) if (e[0].equals(part.trim())) t |= (Integer) e[1];
        return t;
    }

    public static String inputType(int t) {
        for (Object[] e : INPUT) if ((Integer) e[1] == t) return (String) e[0];
        StringBuilder sb = new StringBuilder();
        int cls = t & 0xF;
        // Variation first, then the flags.
        for (Object[] e : INPUT) if ((Integer) e[1] == (t & 0xFFF)) sb.append(e[0]);
        for (Object[] e : INPUT) {
            int v = (Integer) e[1];
            if ((v & 0xF) == cls && (v & 0xFFF000) != 0 && (t & v & 0xFFF000) != 0) sb.append(sb.length() > 0 ? "|" : "").append(e[0]);
        }
        return sb.toString();
    }

    /** aapt escapes in literal attribute values: \n, \t, \', \", \@ and unicode escapes. */
    public static String unescape(String s) {
        if (s == null || s.indexOf('\\') < 0) return s;
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c != '\\' || i + 1 >= s.length()) { sb.append(c); continue; }
            c = s.charAt(++i);
            if (c == 'n') sb.append('\n');
            else if (c == 't') sb.append('\t');
            else if (c == 'u' && i + 4 < s.length() && s.substring(i + 1, i + 5).matches("[0-9a-fA-F]{4}")) {
                sb.append((char) Integer.parseInt(s.substring(i + 1, i + 5), 16));
                i += 4;
            } else sb.append(c);
        }
        return sb.toString();
    }
}
