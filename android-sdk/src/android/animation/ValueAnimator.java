package android.animation;

import android.view.animation.AccelerateDecelerateInterpolator;
import android.view.animation.LinearInterpolator;
import com.lab.LabFrames;

import java.util.ArrayList;

public class ValueAnimator extends Animator implements LabFrames.Frame {
    public static final int RESTART = 1;
    public static final int REVERSE = 2;
    public static final int INFINITE = -1;

    public interface AnimatorUpdateListener {
        void onAnimationUpdate(ValueAnimator animation);
    }

    private PropertyValuesHolder[] values = new PropertyValuesHolder[0];
    private ArrayList<AnimatorUpdateListener> updates;
    private long duration = 300, startDelay;
    private int repeatCount, repeatMode = RESTART;
    private TimeInterpolator interpolator = new AccelerateDecelerateInterpolator();
    private boolean started, running, reversing, ready;
    /** Time of the first frame, without the delay; -1 before it. */
    private long startTime = -1, pausedAt = -1;
    private int iteration;
    private float seek = -1, fraction;

    public ValueAnimator() { }

    public static ValueAnimator ofInt(int... values) { ValueAnimator a = new ValueAnimator(); a.setIntValues(values); return a; }
    public static ValueAnimator ofFloat(float... values) { ValueAnimator a = new ValueAnimator(); a.setFloatValues(values); return a; }
    public static ValueAnimator ofArgb(int... values) { ValueAnimator a = ofInt(values); a.setEvaluator(new ArgbEvaluator()); return a; }
    public static ValueAnimator ofPropertyValuesHolder(PropertyValuesHolder... values) { ValueAnimator a = new ValueAnimator(); a.setValues(values); return a; }

    public static ValueAnimator ofObject(TypeEvaluator<?> evaluator, Object... values) {
        ValueAnimator a = new ValueAnimator();
        a.setValues(PropertyValuesHolder.ofObject("", evaluator, values));
        return a;
    }

    public static boolean areAnimatorsEnabled() { return true; }
    public static long getFrameDelay() { return 16; }

    public void setIntValues(int... v) { if (v.length == 0) return; if (values.length == 0) setValues(PropertyValuesHolder.ofInt("", v)); else values[0].setIntValues(v); ready = false; }
    public void setFloatValues(float... v) { if (v.length == 0) return; if (values.length == 0) setValues(PropertyValuesHolder.ofFloat("", v)); else values[0].setFloatValues(v); ready = false; }
    public void setObjectValues(Object... v) { if (v.length == 0) return; if (values.length == 0) setValues(PropertyValuesHolder.ofObject("", null, v)); else values[0].setObjectValues(v); ready = false; }
    public void setValues(PropertyValuesHolder... values) { this.values = values; ready = false; }
    public PropertyValuesHolder[] getValues() { return values; }
    public void setEvaluator(TypeEvaluator<?> value) { if (value != null && values.length > 0) values[0].setEvaluator(value); }

    @Override public ValueAnimator setDuration(long duration) {
        if (duration < 0) throw new IllegalArgumentException("Animators cannot have negative duration: " + duration);
        this.duration = duration;
        return this;
    }

    @Override public long getDuration() { return duration; }
    @Override public long getTotalDuration() { return repeatCount == INFINITE ? DURATION_INFINITE : startDelay + duration * (repeatCount + 1); }
    @Override public long getStartDelay() { return startDelay; }
    @Override public void setStartDelay(long startDelay) { this.startDelay = Math.max(0, startDelay); }
    public void setRepeatCount(int value) { repeatCount = value; }
    public int getRepeatCount() { return repeatCount; }
    public void setRepeatMode(int value) { repeatMode = value; }
    public int getRepeatMode() { return repeatMode; }
    @Override public void setInterpolator(TimeInterpolator value) { interpolator = value == null ? new LinearInterpolator() : value; }
    @Override public TimeInterpolator getInterpolator() { return interpolator; }
    public void addUpdateListener(AnimatorUpdateListener listener) { if (updates == null) updates = new ArrayList<>(); updates.add(listener); }
    public void removeUpdateListener(AnimatorUpdateListener listener) { if (updates != null) updates.remove(listener); }
    public void removeAllUpdateListeners() { updates = null; }

    public Object getAnimatedValue() { return values.length == 0 ? null : values[0].labNow(); }
    public Object getAnimatedValue(String propertyName) { for (PropertyValuesHolder h : values) if (h.getPropertyName().equals(propertyName)) return h.labNow(); return null; }
    public float getAnimatedFraction() { return fraction; }
    @Override public boolean isRunning() { return running; }
    @Override public boolean isStarted() { return started; }

    Object target() { return null; }

    void init() {
        if (ready) return;
        ready = true;
        for (PropertyValuesHolder h : values) h.prepare(target());
    }

    void animateValue(float f) {
        fraction = interpolator.getInterpolation(f);
        for (PropertyValuesHolder h : values) h.compute(fraction);
        if (target() != null) for (PropertyValuesHolder h : values) h.apply(target());
        if (updates != null) for (AnimatorUpdateListener l : new ArrayList<>(updates)) l.onAnimationUpdate(this);
    }

    /** overall counts the repeats: 1.5 is the middle of the second run. */
    private float within(float overall) {
        int i = (int) Math.floor(overall);
        // The end of the last run is 1, not the 0 of another run.
        if (repeatCount != INFINITE && overall >= repeatCount + 1) i = repeatCount;
        float f = Math.max(0, Math.min(1, overall - i));
        boolean back = repeatMode == REVERSE && i % 2 == 1;
        return back != reversing ? 1 - f : f;
    }

    @Override public void start() { start(false); }

    private void start(boolean reverse) {
        LabFrames.check();
        reversing = reverse;
        if (started) LabFrames.remove(this);
        started = true;
        paused = false;
        running = false;
        startTime = -1;
        pausedAt = -1;
        iteration = 0;
        LabFrames.add(this);
        if (startDelay == 0 || seek >= 0 || reverse) {
            begin();
            animateValue(within(Math.max(0, seek)));
        }
    }

    private void begin() {
        init();
        running = true;
        tellStart(reversing);
    }

    public void reverse() {
        if (running) {
            // From where it is now, back to the start.
            float at = within(startTime < 0 ? 0 : (android.os.SystemClock.uptimeMillis() - startTime) / (float) Math.max(1, duration));
            reversing = !reversing;
            iteration = 0;
            startTime = android.os.SystemClock.uptimeMillis() - (long) ((reversing ? 1 - at : at) * duration);
        } else {
            start(true);
        }
    }

    public void setCurrentPlayTime(long playTime) { setCurrentFraction(duration > 0 ? (float) playTime / duration : 1); }

    public void setCurrentFraction(float f) {
        init();
        seek = Math.max(0, f);
        if (running) { startTime = android.os.SystemClock.uptimeMillis() - (long) (seek * duration); seek = -1; }
        animateValue(within(Math.max(0, f)));
    }

    public long getCurrentPlayTime() { return startTime < 0 ? 0 : Math.max(0, android.os.SystemClock.uptimeMillis() - startTime); }

    @Override
    public boolean frame(long now) {
        if (!started) return false;
        if (paused) { if (pausedAt < 0) pausedAt = now; return true; }
        if (pausedAt >= 0) { if (startTime >= 0) startTime += now - pausedAt; pausedAt = -1; }
        if (startTime < 0) startTime = now + (running ? 0 : startDelay) - (seek > 0 ? (long) (seek * duration) : 0);
        if (now < startTime) return true;
        if (!running) begin();
        float overall = duration == 0 ? (repeatCount == INFINITE ? 1 : repeatCount + 1) : (now - startTime) / (float) duration;
        boolean done = repeatCount != INFINITE && overall >= repeatCount + 1;
        if (!done && (int) overall > iteration) {
            iteration = (int) overall;
            tellRepeat();
        }
        animateValue(within(done ? repeatCount + 1 : overall));
        if (done && started) finish();
        return started;
    }

    private void finish() {
        if (!started) return;
        started = false;
        running = false;
        paused = false;
        startTime = -1;
        seek = -1;
        LabFrames.remove(this);
        boolean reverse = reversing;
        reversing = false;
        tellEnd(reverse);
    }

    @Override
    public void cancel() {
        LabFrames.check();
        if (!started) return;
        if (!running) tellStart(reversing);
        tellCancel();
        finish();
    }

    @Override
    public void end() {
        LabFrames.check();
        if (!running) { started = true; begin(); }
        animateValue(within(repeatCount == INFINITE ? 1 : repeatCount + 1));
        finish();
    }

    @Override
    public ValueAnimator clone() {
        ValueAnimator a = (ValueAnimator) super.clone();
        a.values = new PropertyValuesHolder[values.length];
        for (int i = 0; i < values.length; i++) a.values[i] = values[i].clone();
        if (updates != null) a.updates = new ArrayList<>(updates);
        a.started = a.running = a.reversing = a.ready = false;
        a.startTime = -1;
        return a;
    }

    @Override public String toString() { return "ValueAnimator@" + Integer.toHexString(hashCode()); }
}
