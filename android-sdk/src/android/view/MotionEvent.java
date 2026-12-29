package android.view;

public final class MotionEvent {
    public static final int ACTION_DOWN = 0;
    public static final int ACTION_UP = 1;
    public static final int ACTION_MOVE = 2;
    public static final int ACTION_CANCEL = 3;

    private final long downTime;
    private final long eventTime;
    private final int action;
    private final float x;
    private final float y;

    private MotionEvent(long downTime, long eventTime, int action, float x, float y) {
        this.downTime = downTime;
        this.eventTime = eventTime;
        this.action = action;
        this.x = x;
        this.y = y;
    }

    public static MotionEvent obtain(long downTime, long eventTime, int action, float x, float y, int metaState) {
        return new MotionEvent(downTime, eventTime, action, x, y);
    }

    public final int getAction() { return action; }
    public final int getActionMasked() { return action; }
    public final float getX() { return x; }
    public final float getY() { return y; }
    public final float getRawX() { return x; }
    public final float getRawY() { return y; }
    public final long getDownTime() { return downTime; }
    public final long getEventTime() { return eventTime; }
    public final int getPointerCount() { return 1; }
}
