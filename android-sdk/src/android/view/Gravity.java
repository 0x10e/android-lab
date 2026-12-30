package android.view;

import android.graphics.Rect;

public class Gravity {
    public static final int NO_GRAVITY = 0;
    public static final int CENTER_HORIZONTAL = 1;
    public static final int LEFT = 3;
    public static final int RIGHT = 5;
    public static final int FILL_HORIZONTAL = 7;
    public static final int HORIZONTAL_GRAVITY_MASK = 7;
    public static final int CENTER_VERTICAL = 16;
    public static final int CENTER = 17;
    public static final int TOP = 48;
    public static final int BOTTOM = 80;
    public static final int FILL_VERTICAL = 112;
    public static final int VERTICAL_GRAVITY_MASK = 112;
    public static final int FILL = 119;
    public static final int START = 8388611;
    public static final int END = 8388613;
    public static final int RELATIVE_HORIZONTAL_GRAVITY_MASK = 8388615;
    public static final int RELATIVE_LAYOUT_DIRECTION = 8388608;

    /** Places a box of w x h inside the container. */
    public static void apply(int gravity, int w, int h, Rect container, Rect outRect) { apply(gravity, w, h, container, 0, 0, outRect); }

    public static void apply(int gravity, int w, int h, Rect container, int xAdj, int yAdj, Rect outRect) {
        int x = gravity & HORIZONTAL_GRAVITY_MASK, y = gravity & VERTICAL_GRAVITY_MASK;
        if (x == FILL_HORIZONTAL) w = container.width();
        if (y == FILL_VERTICAL) h = container.height();
        int left = x == LEFT || x == FILL_HORIZONTAL ? container.left + xAdj : x == RIGHT ? container.right - w - xAdj : container.left + (container.width() - w) / 2 + xAdj;
        int top = y == TOP || y == FILL_VERTICAL ? container.top + yAdj : y == BOTTOM ? container.bottom - h - yAdj : container.top + (container.height() - h) / 2 + yAdj;
        outRect.set(left, top, left + w, top + h);
    }

    public static void apply(int gravity, int w, int h, Rect container, Rect outRect, int layoutDirection) { apply(gravity, w, h, container, outRect); }
    public static int getAbsoluteGravity(int gravity, int layoutDirection) { return gravity & ~RELATIVE_LAYOUT_DIRECTION; }
    public static boolean isHorizontal(int gravity) { return (gravity & RELATIVE_HORIZONTAL_GRAVITY_MASK) != 0; }
    public static boolean isVertical(int gravity) { return (gravity & VERTICAL_GRAVITY_MASK) != 0; }
}
