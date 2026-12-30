package android.graphics;

import com.lab.LabFormat;

public class Color {
    public static final int BLACK = 0xFF000000;
    public static final int DKGRAY = 0xFF444444;
    public static final int GRAY = 0xFF888888;
    public static final int LTGRAY = 0xFFCCCCCC;
    public static final int WHITE = 0xFFFFFFFF;
    public static final int RED = 0xFFFF0000;
    public static final int GREEN = 0xFF00FF00;
    public static final int BLUE = 0xFF0000FF;
    public static final int YELLOW = 0xFFFFFF00;
    public static final int CYAN = 0xFF00FFFF;
    public static final int MAGENTA = 0xFFFF00FF;
    public static final int TRANSPARENT = 0;

    private static final String[] NAMES = {"black", "darkgray", "gray", "lightgray", "white", "red", "green", "blue", "yellow", "cyan", "magenta", "grey", "darkgrey", "lightgrey"};
    private static final int[] VALUES = {BLACK, DKGRAY, GRAY, LTGRAY, WHITE, RED, GREEN, BLUE, YELLOW, CYAN, MAGENTA, GRAY, DKGRAY, LTGRAY};

    public static int parseColor(String colorString) {
        if (colorString != null && (colorString.length() == 7 || colorString.length() == 9)) {
            Integer c = LabFormat.parseColor(colorString);
            if (c != null) return c;
        }
        for (int i = 0; i < NAMES.length; i++) if (NAMES[i].equalsIgnoreCase(colorString)) return VALUES[i];
        throw new IllegalArgumentException("Unknown color");
    }

    public static int rgb(int red, int green, int blue) { return argb(255, red, green, blue); }
    public static int argb(int alpha, int red, int green, int blue) { return (alpha << 24) | (red << 16) | (green << 8) | blue; }
    public static int alpha(int color) { return color >>> 24; }
    public static int red(int color) { return (color >> 16) & 0xFF; }
    public static int green(int color) { return (color >> 8) & 0xFF; }
    public static int blue(int color) { return color & 0xFF; }

    public static int HSVToColor(int alpha, float[] hsv) { return HSVToColor(hsv) & 0xFFFFFF | alpha << 24; }
    public static void RGBToHSV(int red, int green, int blue, float[] hsv) { colorToHSV(rgb(red, green, blue), hsv); }
    public static float luminance(int color) { return 0.2126f * linear(red(color)) + 0.7152f * linear(green(color)) + 0.0722f * linear(blue(color)); }
    private static float linear(int c) { double v = c / 255.0; return (float) (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); }

    public static int HSVToColor(float[] hsv) {
        float h = (hsv[0] % 360 + 360) % 360 / 60, v = hsv[2], c = v * hsv[1], x = c * (1 - Math.abs(h % 2 - 1)), m = v - c;
        float r = h < 1 || h >= 5 ? c : h < 2 || h >= 4 ? x : 0;
        float g = h >= 1 && h < 3 ? c : h < 4 ? x : 0;
        float b = h >= 3 && h < 5 ? c : h >= 2 ? x : 0;
        return rgb(Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255));
    }

    public static void colorToHSV(int color, float[] hsv) {
        float r = red(color) / 255f, g = green(color) / 255f, b = blue(color) / 255f;
        float max = Math.max(r, Math.max(g, b)), d = max - Math.min(r, Math.min(g, b));
        float h = d == 0 ? 0 : max == r ? (g - b) / d : max == g ? 2 + (b - r) / d : 4 + (r - g) / d;
        hsv[0] = (h * 60 + 360) % 360;
        hsv[1] = max == 0 ? 0 : d / max;
        hsv[2] = max;
    }
}
