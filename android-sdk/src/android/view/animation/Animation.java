package android.view.animation;

import android.content.Context;
import android.os.SystemClock;
import android.util.AttributeSet;
import com.lab.LabAttrs;
import com.lab.LabRuntime;

/** Changes how a view is drawn for a while; the view itself stays where it is. */
public abstract class Animation implements Cloneable {
    public static final int INFINITE = -1;
    public static final int RESTART = 1;
    public static final int REVERSE = 2;
    public static final int START_ON_FIRST_FRAME = -1;
    public static final int ABSOLUTE = 0;
    public static final int RELATIVE_TO_SELF = 1;
    public static final int RELATIVE_TO_PARENT = 2;
    public static final int ZORDER_NORMAL = 0;
    public static final int ZORDER_TOP = 1;
    public static final int ZORDER_BOTTOM = -1;

    private long duration, startOffset, startTime = START_ON_FIRST_FRAME;
    private int repeatCount, repeated, repeatMode = RESTART;
    private boolean fillAfter, fillBefore = true, fillEnabled, started, ended, initialized;
    private Interpolator interpolator = new AccelerateDecelerateInterpolator();
    private AnimationListener listener;

    public interface AnimationListener {
        void onAnimationStart(Animation animation);
        void onAnimationEnd(Animation animation);
        void onAnimationRepeat(Animation animation);
    }

    public Animation() { }
    public Animation(Context context, AttributeSet attrs) { labRead(LabAttrs.of(attrs)); }

    final Animation labRead(LabAttrs a) {
        if (a == null) return this;
        duration = a.integer("android:duration", (int) duration);
        startOffset = a.integer("android:startOffset", 0);
        fillAfter = a.bool("android:fillAfter", false);
        fillBefore = a.bool("android:fillBefore", true);
        fillEnabled = a.bool("android:fillEnabled", false);
        repeatCount = "infinite".equals(a.get("android:repeatCount")) ? INFINITE : a.integer("android:repeatCount", 0);
        repeatMode = "reverse".equals(a.get("android:repeatMode")) ? REVERSE : RESTART;
        if (a.has("android:interpolator")) interpolator = AnimationUtils.labInterpolator(a.get("android:interpolator"));
        return this;
    }

    /** "50%" is a part of the view, "50%p" of its parent, everything else a length. */
    static float resolveSize(int type, float value, int size, int parentSize) { return type == RELATIVE_TO_SELF ? size * value : type == RELATIVE_TO_PARENT ? parentSize * value : value; }

    public void reset() { initialized = started = ended = false; repeated = 0; startTime = START_ON_FIRST_FRAME; }
    public boolean isInitialized() { return initialized; }
    public void initialize(int width, int height, int parentWidth, int parentHeight) { reset(); initialized = true; }

    public void cancel() {
        if (started && !ended) { ended = true; if (listener != null) listener.onAnimationEnd(this); }
        startTime = Long.MIN_VALUE;
    }

    /** Taken off the view before its end. */
    public final void labDetach() {
        if (started && !ended) { ended = true; if (listener != null) listener.onAnimationEnd(this); }
    }

    public void start() { setStartTime(START_ON_FIRST_FRAME); }
    public void startNow() { setStartTime(SystemClock.uptimeMillis()); }
    public void setStartTime(long startTimeMillis) { startTime = startTimeMillis; started = ended = false; repeated = 0; }
    public long getStartTime() { return startTime; }
    public void setDuration(long durationMillis) { if (durationMillis < 0) throw new IllegalArgumentException("Animation duration cannot be negative"); duration = durationMillis; }
    public long getDuration() { return duration; }
    public void setStartOffset(long startOffset) { this.startOffset = startOffset; }
    public long getStartOffset() { return startOffset; }
    public void setRepeatCount(int repeatCount) { this.repeatCount = repeatCount < 0 ? INFINITE : repeatCount; }
    public int getRepeatCount() { return repeatCount; }
    public void setRepeatMode(int repeatMode) { this.repeatMode = repeatMode; }
    public int getRepeatMode() { return repeatMode; }
    public void setFillAfter(boolean fillAfter) { this.fillAfter = fillAfter; }
    public boolean getFillAfter() { return fillAfter; }
    public void setFillBefore(boolean fillBefore) { this.fillBefore = fillBefore; }
    public boolean getFillBefore() { return fillBefore; }
    public void setFillEnabled(boolean fillEnabled) { this.fillEnabled = fillEnabled; }
    public boolean isFillEnabled() { return fillEnabled; }
    public void setInterpolator(Interpolator i) { interpolator = i; }
    public void setInterpolator(Context context, int resID) { interpolator = AnimationUtils.loadInterpolator(context, resID); }
    public Interpolator getInterpolator() { return interpolator; }
    public void setZAdjustment(int zAdjustment) { }
    public void setAnimationListener(AnimationListener l) { listener = l; }
    public final AnimationListener labListener() { return listener; }
    public boolean hasStarted() { return started; }
    public boolean hasEnded() { return ended; }
    public long computeDurationHint() { return (startOffset + duration) * (repeatCount + 1); }
    public boolean willChangeTransformationMatrix() { return true; }
    public boolean willChangeBounds() { return true; }

    protected void applyTransformation(float interpolatedTime, Transformation t) { }

    /** False when the animation is over. */
    public boolean getTransformation(long now, Transformation out) {
        if (startTime == START_ON_FIRST_FRAME) startTime = now;
        float at = duration == 0 ? (now < startTime + startOffset ? 0 : 1) : (now - startTime - startOffset) / (float) duration;
        boolean expired = at >= 1 || startTime == Long.MIN_VALUE;
        if (!fillEnabled) at = Math.max(0, Math.min(1, at));
        if ((at >= 0 || fillBefore) && (at <= 1 || fillAfter)) {
            if (!started && now >= startTime + startOffset) {
                started = true;
                if (listener != null) listener.onAnimationStart(this);
            }
            at = Math.max(0, Math.min(1, at));
            if (repeatMode == REVERSE && repeated % 2 == 1) at = 1 - at;
            applyTransformation(interpolator == null ? at : interpolator.getInterpolation(at), out);
        }
        if (!expired) return true;
        if (repeated == repeatCount || startTime == Long.MIN_VALUE) {
            if (!ended) {
                ended = true;
                // Like on Android the listener hears about it after this frame.
                if (listener != null) LabRuntime.handler().post(() -> { if (listener != null) listener.onAnimationEnd(this); });
            }
            return false;
        }
        repeated++;
        startTime = START_ON_FIRST_FRAME;
        if (listener != null) listener.onAnimationRepeat(this);
        return true;
    }

    @Override
    protected Animation clone() throws CloneNotSupportedException { return (Animation) super.clone(); }
}
