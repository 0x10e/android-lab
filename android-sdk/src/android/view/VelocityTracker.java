package android.view;

import java.util.ArrayDeque;

/** The speed of a finger over the last tenth of a second. */
public final class VelocityTracker {
    private final ArrayDeque<float[]> points = new ArrayDeque<>();
    private long start;
    private float x, y;

    private VelocityTracker() { }

    public static VelocityTracker obtain() { return new VelocityTracker(); }
    public void recycle() { clear(); }
    public void clear() { points.clear(); }

    public void addMovement(MotionEvent e) {
        if (e.getActionMasked() == MotionEvent.ACTION_DOWN || points.isEmpty()) { clear(); start = e.getEventTime(); }
        points.add(new float[]{e.getEventTime() - start, e.getRawX(), e.getRawY()});
        while (points.size() > 2 && points.getLast()[0] - points.getFirst()[0] > 100) points.removeFirst();
    }

    public void computeCurrentVelocity(int units) { computeCurrentVelocity(units, Float.MAX_VALUE); }

    public void computeCurrentVelocity(int units, float maxVelocity) {
        x = y = 0;
        if (points.size() < 2) return;
        float dt = points.getLast()[0] - points.getFirst()[0];
        if (dt <= 0) return;
        x = Math.max(-maxVelocity, Math.min(maxVelocity, (points.getLast()[1] - points.getFirst()[1]) / dt * units));
        y = Math.max(-maxVelocity, Math.min(maxVelocity, (points.getLast()[2] - points.getFirst()[2]) / dt * units));
    }

    public float getXVelocity() { return x; }
    public float getYVelocity() { return y; }
    public float getXVelocity(int id) { return x; }
    public float getYVelocity(int id) { return y; }
}
