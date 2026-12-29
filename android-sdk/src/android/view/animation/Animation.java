package android.view.animation;

import com.lab.LabRuntime;

public abstract class Animation {
    public static final int INFINITE = -1;
    public static final int RESTART = 1;
    public static final int REVERSE = 2;

    private long duration = 300;
    private long offset;
    private int repeat;
    private AnimationListener listener;

    public interface AnimationListener {
        void onAnimationStart(Animation animation);
        void onAnimationEnd(Animation animation);
        void onAnimationRepeat(Animation animation);
    }

    public void labStart() {
        LabRuntime.handler().post(() -> {
            if (listener != null) listener.onAnimationStart(this);
            if (repeat < 0) return;
            LabRuntime.handler().postDelayed(() -> {
                if (listener != null) listener.onAnimationEnd(this);
            }, offset + duration * (repeat + 1));
        });
    }

    public void setDuration(long durationMillis) { duration = durationMillis; }
    public long getDuration() { return duration; }
    public void setStartOffset(long startOffset) { offset = startOffset; }
    public void setRepeatCount(int repeatCount) { repeat = repeatCount; }
    public void setRepeatMode(int repeatMode) { }
    public void setFillAfter(boolean fillAfter) { }
    public void setFillBefore(boolean fillBefore) { }
    public void setInterpolator(Interpolator i) { }
    public void setAnimationListener(AnimationListener l) { listener = l; }
    public void cancel() { }
    public void reset() { }
}
