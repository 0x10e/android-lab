package android.util;

public class Base64 {
    public static final int DEFAULT = 0;
    public static final int NO_PADDING = 1;
    public static final int NO_WRAP = 2;
    public static final int CRLF = 4;
    public static final int URL_SAFE = 8;
    public static final int NO_CLOSE = 16;

    private Base64() {}

    public static byte[] encode(byte[] input, int flags) {
        java.util.Base64.Encoder e;
        if ((flags & NO_WRAP) != 0) e = (flags & URL_SAFE) != 0 ? java.util.Base64.getUrlEncoder() : java.util.Base64.getEncoder();
        else e = java.util.Base64.getMimeEncoder(76, (flags & CRLF) != 0 ? new byte[]{'\r', '\n'} : new byte[]{'\n'});
        if ((flags & NO_PADDING) != 0) e = e.withoutPadding();
        String s = new String(e.encode(input), java.nio.charset.StandardCharsets.US_ASCII);
        if ((flags & NO_WRAP) == 0) {
            if ((flags & URL_SAFE) != 0) s = s.replace('+', '-').replace('/', '_');
            if (!s.isEmpty()) s += (flags & CRLF) != 0 ? "\r\n" : "\n";
        }
        return s.getBytes(java.nio.charset.StandardCharsets.US_ASCII);
    }

    public static byte[] encode(byte[] input, int offset, int len, int flags) { return encode(java.util.Arrays.copyOfRange(input, offset, offset + len), flags); }
    public static String encodeToString(byte[] input, int flags) { return new String(encode(input, flags), java.nio.charset.StandardCharsets.US_ASCII); }
    public static String encodeToString(byte[] input, int offset, int len, int flags) { return new String(encode(input, offset, len, flags), java.nio.charset.StandardCharsets.US_ASCII); }

    public static byte[] decode(String str, int flags) {
        String s = str.replaceAll("\\s", "");
        if ((flags & URL_SAFE) != 0) s = s.replace('-', '+').replace('_', '/');
        try {
            return java.util.Base64.getDecoder().decode(s);
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("bad base-64");
        }
    }

    public static byte[] decode(byte[] input, int flags) { return decode(new String(input, java.nio.charset.StandardCharsets.US_ASCII), flags); }
}
