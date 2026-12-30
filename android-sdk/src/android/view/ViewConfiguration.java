package android.view;

import android.content.Context;

public class ViewConfiguration {
    private static final ViewConfiguration ONE = new ViewConfiguration();

    public static ViewConfiguration get(Context context) { return ONE; }
    public static int getLongPressTimeout() { return 400; }
    public static int getTapTimeout() { return 100; }
    public static int getDoubleTapTimeout() { return 300; }
    public static int getPressedStateDuration() { return 64; }
    public int getScaledTouchSlop() { return 21; }
    public int getScaledDoubleTapSlop() { return 263; }
    public int getScaledPagingTouchSlop() { return 42; }
    public int getScaledMinimumFlingVelocity() { return 131; }
    public int getScaledMaximumFlingVelocity() { return 21000; }
    public int getScaledEdgeSlop() { return 32; }
}
