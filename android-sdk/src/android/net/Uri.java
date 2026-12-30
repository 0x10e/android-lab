package android.net;

import android.os.Parcel;
import android.os.Parcelable;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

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

    public static Uri fromFile(File file) {
        if (file == null) throw new NullPointerException("file");
        String path = file.getAbsolutePath().replace(File.separatorChar, '/');
        return parse("file://" + (path.startsWith("/") ? "" : "/") + encode(path, "/"));
    }

    public static Uri fromParts(String scheme, String ssp, String fragment) {
        return parse(scheme + ":" + encode(ssp) + (fragment == null ? "" : "#" + encode(fragment)));
    }

    public static Uri withAppendedPath(Uri baseUri, String pathSegment) { return baseUri.buildUpon().appendEncodedPath(pathSegment).build(); }

    public static String encode(String s) { return encode(s, null); }

    public static String encode(String s, String allow) {
        if (s == null) return null;
        StringBuilder sb = new StringBuilder();
        for (byte b : s.getBytes(StandardCharsets.UTF_8)) {
            char c = (char) (b & 0xFF);
            if (c < 128 && (Character.isLetterOrDigit(c) || "_-!.~'()*".indexOf(c) >= 0 || allow != null && allow.indexOf(c) >= 0)) sb.append(c);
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

    /* ---------- parts ---------- */

    private String beforeFragment() { return toString().split("#", 2)[0]; }

    public String getScheme() {
        int i = toString().indexOf(':');
        return i < 0 ? null : toString().substring(0, i);
    }

    public String getEncodedSchemeSpecificPart() {
        String s = beforeFragment();
        return s.substring(s.indexOf(':') + 1);
    }

    public String getSchemeSpecificPart() { return decode(getEncodedSchemeSpecificPart()); }
    public boolean isHierarchical() { return isRelative() || getEncodedSchemeSpecificPart().startsWith("/"); }
    public boolean isOpaque() { return !isHierarchical(); }
    public boolean isRelative() { return getScheme() == null; }
    public boolean isAbsolute() { return !isRelative(); }

    public String getEncodedAuthority() {
        String s = getEncodedSchemeSpecificPart();
        return s.startsWith("//") ? s.substring(2).split("[/?]", 2)[0] : null;
    }

    public String getAuthority() { return decode(getEncodedAuthority()); }

    public String getUserInfo() {
        String a = getEncodedAuthority();
        return a == null || a.lastIndexOf('@') < 0 ? null : decode(a.substring(0, a.lastIndexOf('@')));
    }

    public String getEncodedUserInfo() { return encode(getUserInfo(), ":"); }

    public String getHost() {
        String a = getEncodedAuthority();
        return a == null ? null : decode(a.substring(a.lastIndexOf('@') + 1).replaceAll(":\\d*$", ""));
    }

    public int getPort() {
        String a = getEncodedAuthority();
        return a == null || !a.matches(".*:\\d+") ? -1 : Integer.parseInt(a.substring(a.lastIndexOf(':') + 1));
    }

    public String getEncodedPath() {
        if (isOpaque()) return null;
        String s = getEncodedSchemeSpecificPart().split("\\?", 2)[0];
        return s.startsWith("//") ? s.substring(2 + getEncodedAuthority().length()) : s;
    }

    public String getPath() { return decode(getEncodedPath()); }

    public List<String> getPathSegments() {
        List<String> out = new ArrayList<>();
        String p = getEncodedPath();
        if (p != null) for (String s : p.split("/")) if (!s.isEmpty()) out.add(decode(s));
        return Collections.unmodifiableList(out);
    }

    public String getLastPathSegment() {
        if (isOpaque()) return null;
        List<String> p = getPathSegments();
        return p.isEmpty() ? null : p.get(p.size() - 1);
    }

    public String getEncodedQuery() {
        String s = beforeFragment();
        int q = s.indexOf('?');
        return q < 0 || isOpaque() ? null : s.substring(q + 1);
    }

    public String getQuery() { return decode(getEncodedQuery()); }

    public String getEncodedFragment() {
        int h = toString().indexOf('#');
        return h < 0 ? null : toString().substring(h + 1);
    }

    public String getFragment() { return decode(getEncodedFragment()); }

    public List<String> getQueryParameters(String key) {
        if (isOpaque()) throw new UnsupportedOperationException("This isn't a hierarchical URI.");
        if (key == null) throw new NullPointerException("key");
        List<String> out = new ArrayList<>();
        String q = getEncodedQuery();
        if (q != null) {
            for (String part : q.split("&")) {
                String[] kv = part.split("=", 2);
                if (decode(kv[0]).equals(key)) out.add(kv.length > 1 ? decode(kv[1].replace("+", " ")) : "");
            }
        }
        return out;
    }

    public String getQueryParameter(String key) {
        List<String> all = getQueryParameters(key);
        return all.isEmpty() ? null : all.get(0);
    }

    public boolean getBooleanQueryParameter(String key, boolean defaultValue) {
        String v = getQueryParameter(key);
        return v == null ? defaultValue : !v.equalsIgnoreCase("false") && !v.equals("0");
    }

    public Set<String> getQueryParameterNames() {
        if (isOpaque()) throw new UnsupportedOperationException("This isn't a hierarchical URI.");
        Set<String> out = new LinkedHashSet<>();
        String q = getEncodedQuery();
        if (q != null) for (String part : q.split("&")) if (!part.isEmpty()) out.add(decode(part.split("=", 2)[0]));
        return out;
    }

    public Uri normalizeScheme() {
        String scheme = getScheme();
        return scheme == null ? this : parse(scheme.toLowerCase(java.util.Locale.ROOT) + toString().substring(scheme.length()));
    }

    public Builder buildUpon() {
        Builder b = new Builder().scheme(getScheme());
        if (isOpaque()) return b.encodedOpaquePart(getEncodedSchemeSpecificPart()).encodedFragment(getEncodedFragment());
        return b.encodedAuthority(getEncodedAuthority()).encodedPath(getEncodedPath()).encodedQuery(getEncodedQuery()).encodedFragment(getEncodedFragment());
    }

    public static final class Builder {
        private String scheme;
        private String opaque;
        private String authority;
        private String path;
        private String query;
        private String fragment;

        public Builder scheme(String scheme) { this.scheme = scheme; return this; }
        public Builder opaquePart(String part) { return encodedOpaquePart(encode(part)); }
        public Builder encodedOpaquePart(String part) { opaque = part; return this; }
        public Builder authority(String authority) { return encodedAuthority(encode(authority, "@:")); }
        public Builder encodedAuthority(String authority) { opaque = null; this.authority = authority; return this; }
        public Builder path(String path) { return encodedPath(encode(path, "/")); }
        public Builder encodedPath(String path) { opaque = null; this.path = path; return this; }
        public Builder appendPath(String segment) { return appendEncodedPath(encode(segment)); }

        public Builder appendEncodedPath(String segment) {
            String p = path == null ? "" : path;
            return encodedPath(p.isEmpty() ? "/" + segment : p.endsWith("/") ? p + segment : p + "/" + segment);
        }

        public Builder query(String query) { return encodedQuery(encode(query, "=&")); }
        public Builder encodedQuery(String query) { opaque = null; this.query = query; return this; }
        public Builder clearQuery() { return encodedQuery(null); }

        public Builder appendQueryParameter(String key, String value) {
            String one = encode(key) + "=" + encode(String.valueOf(value));
            return encodedQuery(query == null || query.isEmpty() ? one : query + "&" + one);
        }

        public Builder fragment(String fragment) { return encodedFragment(encode(fragment)); }
        public Builder encodedFragment(String fragment) { this.fragment = fragment; return this; }

        public Uri build() {
            StringBuilder sb = new StringBuilder();
            if (scheme != null) sb.append(scheme).append(':');
            if (opaque != null) {
                if (scheme == null) throw new UnsupportedOperationException("An opaque URI must have a scheme.");
                sb.append(opaque);
            } else {
                if (authority != null) sb.append("//").append(authority);
                String p = path == null ? "" : path;
                if (!p.isEmpty() && !p.startsWith("/") && (scheme != null || authority != null)) p = "/" + p;
                sb.append(p);
                if (query != null) sb.append('?').append(query);
            }
            if (fragment != null) sb.append('#').append(fragment);
            return parse(sb.toString());
        }

        @Override public String toString() { return build().toString(); }
    }

    @Override public abstract String toString();
    @Override public boolean equals(Object o) { return o instanceof Uri && o.toString().equals(toString()); }
    @Override public int hashCode() { return toString().hashCode(); }
    @Override public int compareTo(Uri o) { return toString().compareTo(o.toString()); }
    @Override public int describeContents() { return 0; }
    @Override public void writeToParcel(Parcel dest, int flags) { dest.writeParcelable(this, flags); }

    public static final Parcelable.Creator<Uri> CREATOR = new Parcelable.Creator<Uri>() {
        @Override public Uri createFromParcel(Parcel in) { return in.readParcelable(null); }
        @Override public Uri[] newArray(int size) { return new Uri[size]; }
    };
}
