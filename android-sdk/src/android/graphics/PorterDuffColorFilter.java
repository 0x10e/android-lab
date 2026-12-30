package android.graphics;

public class PorterDuffColorFilter extends ColorFilter {
    public final int labColor;
    public final PorterDuff.Mode labMode;

    public PorterDuffColorFilter(int color, PorterDuff.Mode mode) {
        labColor = color;
        labMode = mode;
    }
}
