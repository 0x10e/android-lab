package android.content;

import android.net.Uri;

public class ContentUris {
    public static long parseId(Uri contentUri) {
        String last = contentUri.getLastPathSegment();
        return last == null ? -1 : Long.parseLong(last);
    }

    public static Uri withAppendedId(Uri contentUri, long id) { return Uri.withAppendedPath(contentUri, Long.toString(id)); }
    public static Uri.Builder appendId(Uri.Builder builder, long id) { return builder.appendEncodedPath(String.valueOf(id)); }
    public static Uri removeId(Uri contentUri) { String s = contentUri.toString(); return Uri.parse(s.substring(0, s.lastIndexOf('/'))); }
}
