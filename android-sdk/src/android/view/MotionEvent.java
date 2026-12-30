package android.view;

public final class MotionEvent {
    public static final int INVALID_POINTER_ID = -1;
    public static final int ACTION_MASK = 255;
    public static final int ACTION_DOWN = 0;
    public static final int ACTION_UP = 1;
    public static final int ACTION_MOVE = 2;
    public static final int ACTION_CANCEL = 3;
    public static final int ACTION_OUTSIDE = 4;
    public static final int ACTION_POINTER_DOWN = 5;
    public static final int ACTION_POINTER_UP = 6;
    public static final int ACTION_POINTER_INDEX_MASK = 65280;
    public static final int ACTION_POINTER_INDEX_SHIFT = 8;
    public static final int TOOL_TYPE_FINGER = 1;

    private final long downTime;
    private final long eventTime;
    private int action;
    private float x;
    private float y;
    private final float rawX;
    private final float rawY;

    private MotionEvent(long downTime, long eventTime, int action, float x, float y, float rawX, float rawY) {
        this.downTime = downTime;
        this.eventTime = eventTime;
        this.action = action;
        this.x = x;
        this.y = y;
        this.rawX = rawX;
        this.rawY = rawY;
    }

    public static MotionEvent obtain(long downTime, long eventTime, int action, float x, float y, int metaState) { return new MotionEvent(downTime, eventTime, action, x, y, x, y); }
    public static MotionEvent obtain(MotionEvent other) { return new MotionEvent(other.downTime, other.eventTime, other.action, other.x, other.y, other.rawX, other.rawY); }

    /** The same touch as the view with this corner on the screen sees it. */
    public final MotionEvent labAt(float left, float top) { return new MotionEvent(downTime, eventTime, action, rawX - left, rawY - top, rawX, rawY); }

    public final int getAction() { return action; }
    public final void setAction(int action) { this.action = action; }
    public final int getActionMasked() { return action & ACTION_MASK; }
    public final int getActionIndex() { return 0; }
    public final float getX() { return x; }
    public final float getY() { return y; }
    public final float getX(int pointerIndex) { return x; }
    public final float getY(int pointerIndex) { return y; }
    public final float getRawX() { return rawX; }
    public final float getRawY() { return rawY; }
    public final long getDownTime() { return downTime; }
    public final long getEventTime() { return eventTime; }
    /** The virtual phone has one finger: the mouse. */
    public final int getPointerCount() { return 1; }
    public final int getPointerId(int pointerIndex) { return 0; }
    public final int findPointerIndex(int pointerId) { return pointerId == 0 ? 0 : -1; }
    public final int getToolType(int pointerIndex) { return TOOL_TYPE_FINGER; }
    public final int getHistorySize() { return 0; }
    public final float getHistoricalX(int pos) { return x; }
    public final float getHistoricalY(int pos) { return y; }
    public final float getHistoricalX(int pointerIndex, int pos) { return x; }
    public final float getHistoricalY(int pointerIndex, int pos) { return y; }
    public final long getHistoricalEventTime(int pos) { return eventTime; }
    public final float getPressure() { return 1; }
    public final float getPressure(int pointerIndex) { return 1; }
    public final float getSize() { return 0.05f; }
    public final int getMetaState() { return 0; }
    public final int getSource() { return 4098; }
    public final void offsetLocation(float deltaX, float deltaY) { x += deltaX; y += deltaY; }
    public final void setLocation(float x, float y) { this.x = x; this.y = y; }
    public final void recycle() { }

    public static String actionToString(int action) {
        String[] names = {"ACTION_DOWN", "ACTION_UP", "ACTION_MOVE", "ACTION_CANCEL", "ACTION_OUTSIDE"};
        return action >= 0 && action < names.length ? names[action] : String.valueOf(action);
    }

    @Override public String toString() { return "MotionEvent { action=" + actionToString(action) + ", id[0]=0, x[0]=" + x + ", y[0]=" + y + ", eventTime=" + eventTime + ", downTime=" + downTime + " }"; }
}
