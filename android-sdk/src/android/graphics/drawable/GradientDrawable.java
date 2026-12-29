package android.graphics.drawable;

import com.lab.LabFormat;

/** Rendered as its fill colour. */
public class GradientDrawable extends Drawable {
    public static final int RECTANGLE = 0;
    public static final int OVAL = 1;

    public enum Orientation { TOP_BOTTOM, TR_BL, RIGHT_LEFT, BR_TL, BOTTOM_TOP, BL_TR, LEFT_RIGHT, TL_BR }

    private int color;

    public GradientDrawable() {
    }

    public GradientDrawable(Orientation orientation, int[] colors) {
        if (colors != null && colors.length > 0) color = colors[0];
    }

    public void setColor(int argb) { color = argb; }
    public void setShape(int shape) { }
    public void setCornerRadius(float radius) { }
    public void setStroke(int width, int color) { }
    @Override public String labXml() { return LabFormat.color(color); }
}
