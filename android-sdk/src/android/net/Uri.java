package android.net;

import android.os.Parcel;
import android.os.Parcelable;

import java.nio.charset.StandardCharsets;

public abstract class Uri implements Parcelable, Comparable<Uri> {
    public static final Uri EMPTY = parse("");

    private static final class Text extends Uri {
        private final String s;

        Text(String s) {
            this.s = s;
        }

        @Override public String toString() { return s; }
    }

    public static Uri parse(String uriString) {
        if (uriString == null) throw new NullPointerException("uriString");
        return new Text(uriString);
    }

    public static Uri fromParts(String scheme, String ssp, String fragment) {
        return parse(scheme + ":" + encode(ssp) + (fragment == null ? "" : "#" + encode(fragment)));
    }

    public static String encode(String s) {
        if (s == null) return null;
        StringBuilder sb = new StringBuilder();
        for (byte b : s.getBytes(StandardCharsets.UTF_8)) {
            char c = (char) (b & 0xFF);
            if (c < 128 && (Character.isLetterOrDigit(c) || "_-!.~'()*".indexOf(c) >= 0)) sb.append(c);
            else sb.append(String.format("%%%02X", (int) c));
        }
        return sb.toString();
    }

    public static String decode(String s) {
        try {
            return s == null ? null : java.net.URLDecoder.decode(s.replace("+", "%2B"), "UTF-8");
        } catch (java.io.UnsupportedEncodingException e) {
            return s;
        }
    }

    public String getScheme() {
        int i = toString().indexOf(':');
        return i < 0 ? null : toString().substring(0, i);
    }

    public String getSchemeSpecificPart() {
        String s = toString();
        int h = s.indexOf('#');
        return decode(s.substring(s.indexOf(':') + 1, h < 0 ? s.length() : h));
    }

    public String getHost() {
        String a = authority();
        return a == null ? null : a.replaceAll("^.*@", "").replaceAll(":\\d+$", "");
    }

    public String getAuthority() { return authority(); }

    private String authority() {
        String s = toString();
        int i = s.indexOf("://");
        return i < 0 ? null : s.substring(i + 3).split("[/?#]", 2)[0];
    }

    public String getPath() {
        String s = toString();
        int i = s.indexOf("://");
        if (i < 0) return s.indexOf(':') >= 0 ? null : s.split("[?#]", 2)[0];
        String rest = s.substring(i + 3).split("[?#]", 2)[0];
        int p = rest.indexOf('/');
        return p < 0 ? "" : decode(rest.substring(p));
    }

    public String getLastPathSegment() {
        String p = getPath();
        return p == null || p.isEmpty() ? null : p.substring(p.replaceAll("/$", "").lastIndexOf('/') + 1).replace("/", "");
    }

    public String getQueryParameter(String key) {
        String s = toString();
        int q = s.indexOf('?');
        if (q < 0) return null;
        for (String part : s.substring(q + 1).split("#", 2)[0].split("&")) {
            String[] kv = part.split("=", 2);
            if (decode(kv[0]).equals(key)) return kv.length > 1 ? decode(kv[1].replace("+", " ")) : "";
        }
        return null;
    }

    @Override public abstract String toString();
    @Override public boolean equals(Object o) { return o instanceof Uri && o.toString().equals(toString()); }
    @Override public int hashCode() { return toString().hashCode(); }
    @Override public int compareTo(Uri o) { return toString().compareTo(o.toString()); }
    @Override public int describeContents() { return 0; }
    @Override public void writeToParcel(Parcel dest, int flags) { dest.writeParcelable(this, flags); }
}
