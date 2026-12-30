package android.content;

import android.net.Uri;

import java.util.ArrayList;
import java.util.List;

public class UriMatcher {
    public static final int NO_MATCH = -1;

    private final int root;
    private final List<String[]> patterns = new ArrayList<>();
    private final List<Integer> codes = new ArrayList<>();

    public UriMatcher(int code) { root = code; }

    public void addURI(String authority, String path, int code) {
        if (code < 0) throw new IllegalArgumentException("code " + code + " is invalid: it must be positive");
        String p = path == null ? "" : path.replaceFirst("^/", "");
        patterns.add((p.isEmpty() ? authority : authority + "/" + p).split("/"));
        codes.add(code);
    }

    public int match(Uri uri) {
        List<String> path = uri.getPathSegments();
        if (path.isEmpty() && uri.getAuthority() == null) return root;
        next:
        for (int i = 0; i < codes.size(); i++) {
            String[] p = patterns.get(i);
            if (p.length != path.size() + 1 || !p[0].equals(uri.getAuthority())) continue;
            for (int k = 1; k < p.length; k++) {
                String s = path.get(k - 1);
                if (!p[k].equals("*") && !p[k].equals(s) && !(p[k].equals("#") && s.matches("\\d+"))) continue next;
            }
            return codes.get(i);
        }
        return NO_MATCH;
    }
}
