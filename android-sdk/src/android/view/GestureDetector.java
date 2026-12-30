package android.view;

import android.content.Context;
import android.os.Handler;
import com.lab.LabRuntime;

/** Turns touches into taps, long presses, scrolling and flings. */
public class GestureDetector {
    public interface OnGestureListener {
        boolean onDown(MotionEvent e);
        void onShowPress(MotionEvent e);
        boolean onSingleTapUp(MotionEvent e);
        boolean onScroll(MotionEvent e1, MotionEvent e2, float distanceX, float distanceY);
        void onLongPress(MotionEvent e);
        boolean onFling(MotionEvent e1, MotionEvent e2, float velocityX, float velocityY);
    }

    public interface OnDoubleTapListener {
        boolean onSingleTapConfirmed(MotionEvent e);
        boolean onDoubleTap(MotionEvent e);
        boolean onDoubleTapEvent(MotionEvent e);
    }

    public static class SimpleOnGestureListener implements OnGestureListener, OnDoubleTapListener {
        @Override public boolean onSingleTapUp(MotionEvent e) { return false; }
        @Override public void onLongPress(MotionEvent e) { }
        @Override public boolean onScroll(MotionEvent e1, MotionEvent e2, float distanceX, float distanceY) { return false; }
        @Override public boolean onFling(MotionEvent e1, MotionEvent e2, float velocityX, float velocityY) { return false; }
        @Override public void onShowPress(MotionEvent e) { }
        @Override public boolean onDown(MotionEvent e) { return false; }
        @Override public boolean onDoubleTap(MotionEvent e) { return false; }
        @Override public boolean onDoubleTapEvent(MotionEvent e) { return false; }
        @Override public boolean onSingleTapConfirmed(MotionEvent e) { return false; }
    }

    private final OnGestureListener listener;
    private final Handler handler;
    private OnDoubleTapListener doubleTap;
    private boolean longPress = true;
    private MotionEvent down, lastUp;
    private float lastX, lastY;
    private boolean tapping, pressedLong, second, stillDown, confirmLater;
    private VelocityTracker speed;

    private final Runnable show = new Runnable() { @Override public void run() { listener.onShowPress(down); } };
    private final Runnable hold = new Runnable() {
        @Override
        public void run() {
            confirmLater = false;
            pressedLong = true;
            listener.onLongPress(down);
        }
    };
    private final Runnable confirm = new Runnable() {
        @Override
        public void run() {
            if (doubleTap == null) return;
            if (stillDown) confirmLater = true;
            else doubleTap.onSingleTapConfirmed(down);
        }
    };

    public GestureDetector(Context context, OnGestureListener listener) { this(context, listener, null); }

    public GestureDetector(Context context, OnGestureListener listener, Handler handler) {
        if (listener == null) throw new NullPointerException("OnGestureListener must not be null");
        this.listener = listener;
        this.handler = handler != null ? handler : LabRuntime.handler();
        if (listener instanceof OnDoubleTapListener) doubleTap = (OnDoubleTapListener) listener;
    }

    public void setOnDoubleTapListener(OnDoubleTapListener l) { doubleTap = l; }
    public void setIsLongpressEnabled(boolean on) { longPress = on; }
    public boolean isLongpressEnabled() { return longPress; }

    public boolean onTouchEvent(MotionEvent ev) {
        if (speed == null) speed = VelocityTracker.obtain();
        speed.addMovement(ev);
        boolean used = false;
        switch (ev.getActionMasked()) {
            case MotionEvent.ACTION_DOWN: {
                if (doubleTap != null) {
                    boolean waiting = handler.hasCallbacks(confirm);
                    handler.removeCallbacks(confirm);
                    if (down != null && lastUp != null && waiting && ev.getEventTime() - lastUp.getEventTime() <= ViewConfiguration.getDoubleTapTimeout()
                        && Math.hypot(ev.getX() - down.getX(), ev.getY() - down.getY()) < 263) {
                        second = true;
                        used = doubleTap.onDoubleTap(down) | doubleTap.onDoubleTapEvent(ev);
                    } else {
                        handler.postDelayed(confirm, ViewConfiguration.getDoubleTapTimeout());
                    }
                }
                lastX = ev.getX();
                lastY = ev.getY();
                down = MotionEvent.obtain(ev);
                tapping = stillDown = true;
                pressedLong = confirmLater = false;
                handler.removeCallbacks(hold);
                handler.removeCallbacks(show);
                if (longPress) handler.postDelayed(hold, ViewConfiguration.getLongPressTimeout() + 100);
                handler.postDelayed(show, ViewConfiguration.getTapTimeout());
                return used | listener.onDown(ev);
            }
            case MotionEvent.ACTION_MOVE: {
                if (pressedLong || down == null) return false;
                float dx = lastX - ev.getX(), dy = lastY - ev.getY();
                if (second) return doubleTap.onDoubleTapEvent(ev);
                if (tapping && Math.hypot(ev.getX() - down.getX(), ev.getY() - down.getY()) > 21) {
                    used = listener.onScroll(down, ev, dx, dy);
                    lastX = ev.getX();
                    lastY = ev.getY();
                    tapping = false;
                    clear();
                } else if (!tapping && (Math.abs(dx) >= 1 || Math.abs(dy) >= 1)) {
                    used = listener.onScroll(down, ev, dx, dy);
                    lastX = ev.getX();
                    lastY = ev.getY();
                }
                return used;
            }
            case MotionEvent.ACTION_UP: {
                if (down == null) return false;
                stillDown = false;
                if (second) used = doubleTap.onDoubleTapEvent(ev);
                else if (pressedLong) pressedLong = false;
                else if (tapping) {
                    used = listener.onSingleTapUp(ev);
                    if (confirmLater && doubleTap != null) doubleTap.onSingleTapConfirmed(ev);
                } else {
                    speed.computeCurrentVelocity(1000, 21000);
                    if (Math.abs(speed.getXVelocity()) > 131 || Math.abs(speed.getYVelocity()) > 131) used = listener.onFling(down, ev, speed.getXVelocity(), speed.getYVelocity());
                }
                lastUp = MotionEvent.obtain(ev);
                second = confirmLater = false;
                handler.removeCallbacks(show);
                handler.removeCallbacks(hold);
                return used;
            }
            case MotionEvent.ACTION_CANCEL:
                clear();
                second = stillDown = tapping = pressedLong = false;
                return false;
            default:
                return false;
        }
    }

    private void clear() {
        handler.removeCallbacks(show);
        handler.removeCallbacks(hold);
        handler.removeCallbacks(confirm);
    }
}
