package com.lab;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Minimal JSON reader and ASCII-only JSON writer. */
public final class LabJson {
    private final String s;
    private int i;

    private LabJson(String s) {
        this.s = s;
    }

    /** Objects become LinkedHashMap, arrays ArrayList, numbers Long or Double. */
    public static Object parse(String text) {
        LabJson p = new LabJson(text);
        Object v = p.value();
        p.space();
        if (p.i != p.s.length()) throw p.error();
        return v;
    }

    @SuppressWarnings("unchecked")
    public static Map<String, Object> map(Object o) {
        return o instanceof Map ? (Map<String, Object>) o : new LinkedHashMap<>();
    }

    @SuppressWarnings("unchecked")
    public static List<Object> list(Object o) {
        return o instanceof List ? (List<Object>) o : new ArrayList<>();
    }

    public static String str(Object o) {
        return o == null ? "" : String.valueOf(o);
    }

    public static int integer(Object o, int def) {
        if (o instanceof Number) return ((Number) o).intValue();
        try {
            return o == null ? def : (int) Double.parseDouble(o.toString().trim());
        } catch (NumberFormatException e) {
            return def;
        }
    }

    private IllegalArgumentException error() {
        return new IllegalArgumentException("JSON, position " + i);
    }

    private void space() {
        while (i < s.length() && s.charAt(i) <= ' ') i++;
    }

    private Object value() {
        space();
        if (i >= s.length()) throw error();
        char c = s.charAt(i);
        if (c == '"') return string();
        if (c == '{') {
            Map<String, Object> m = new LinkedHashMap<>();
            i++;
            space();
            if (s.charAt(i) == '}') { i++; return m; }
            while (true) {
                space();
                String k = string();
                space();
                if (s.charAt(i++) != ':') throw error();
                m.put(k, value());
                space();
                char e = s.charAt(i++);
                if (e == '}') return m;
                if (e != ',') throw error();
            }
        }
        if (c == '[') {
            List<Object> a = new ArrayList<>();
            i++;
            space();
            if (s.charAt(i) == ']') { i++; return a; }
            while (true) {
                a.add(value());
                space();
                char e = s.charAt(i++);
                if (e == ']') return a;
                if (e != ',') throw error();
            }
        }
        if (s.startsWith("true", i)) { i += 4; return Boolean.TRUE; }
        if (s.startsWith("false", i)) { i += 5; return Boolean.FALSE; }
        if (s.startsWith("null", i)) { i += 4; return null; }
        int st = i;
        while (i < s.length() && "+-.eE0123456789".indexOf(s.charAt(i)) >= 0) i++;
        String n = s.substring(st, i);
        try {
            if (n.indexOf('.') < 0 && n.indexOf('e') < 0 && n.indexOf('E') < 0) return Long.parseLong(n);
            return Double.parseDouble(n);
        } catch (NumberFormatException e) {
            throw error();
        }
    }

    private String string() {
        if (s.charAt(i) != '"') throw error();
        i++;
        StringBuilder sb = new StringBuilder();
        while (true) {
            char c = s.charAt(i++);
            if (c == '"') return sb.toString();
            if (c != '\\') { sb.append(c); continue; }
            c = s.charAt(i++);
            switch (c) {
                case 'n': sb.append('\n'); break;
                case 't': sb.append('\t'); break;
                case 'r': sb.append('\r'); break;
                case 'b': sb.append('\b'); break;
                case 'f': sb.append('\f'); break;
                case 'u': sb.append((char) Integer.parseInt(s.substring(i, i + 4), 16)); i += 4; break;
                default: sb.append(c);
            }
        }
    }

    /** Writes a quoted string, or null. */
    public static StringBuilder quote(StringBuilder sb, CharSequence v) {
        if (v == null) return sb.append("null");
        return sb.append('"').append(LabHost.escapeJson(v.toString())).append('"');
    }

    /** Appends "key": and leaves the value to the caller. */
    public static StringBuilder key(StringBuilder sb, String k) {
        char last = sb.length() == 0 ? '{' : sb.charAt(sb.length() - 1);
        if (last != '{' && last != '[') sb.append(',');
        return quote(sb, k).append(':');
    }

    /** Writes maps, collections, strings, numbers and booleans. */
    public static StringBuilder write(StringBuilder sb, Object o) {
        if (o == null || o instanceof Boolean || o instanceof Integer) return sb.append(o);
        if (o instanceof Long) {
            long l = (Long) o;
            // JavaScript numbers are exact only up to 2^53.
            return Math.abs(l) > 9007199254740991L ? quote(sb, o.toString()) : sb.append(l);
        }
        if (o instanceof Number) {
            double d = ((Number) o).doubleValue();
            return Double.isNaN(d) || Double.isInfinite(d) ? quote(sb, o.toString()) : sb.append(o);
        }
        if (o instanceof Map) {
            sb.append('{');
            for (Map.Entry<?, ?> e : ((Map<?, ?>) o).entrySet()) write(key(sb, String.valueOf(e.getKey())), e.getValue());
            return sb.append('}');
        }
        if (o instanceof Collection) {
            sb.append('[');
            boolean first = true;
            for (Object x : (Collection<?>) o) {
                if (!first) sb.append(',');
                first = false;
                write(sb, x);
            }
            return sb.append(']');
        }
        return quote(sb, o.toString());
    }
}
