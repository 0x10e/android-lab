package android.view;

import android.animation.Animator;
import android.animation.TimeInterpolator;

/** Applies the final values at once; listeners and end actions run after the duration. */
public class ViewPropertyAnimator {
    private final View view;
    private long duration = 300;
    private long delay;
    private boolean scheduled;
    private boolean cancelled;
    private Runnable endAction;
    private Animator.AnimatorListener listener;

    public ViewPropertyAnimator(View view) {
        this.view = view;
    }

    private ViewPropertyAnimator run(Runnable change) {
        change.run();
        start();
        return this;
    }

    public void start() {
        if (scheduled) return;
        scheduled = true;
        view.post(() -> {
            if (listener != null) listener.onAnimationStart(null);
            view.postDelayed(() -> {
                if (cancelled) return;
                if (listener != null) listener.onAnimationEnd(null);
                if (endAction != null) endAction.run();
            }, delay + duration);
        });
    }

    public void cancel() {
        cancelled = true;
        if (listener != null) listener.onAnimationCancel(null);
    }

    public ViewPropertyAnimator alpha(float v) { return run(() -> view.setAlpha(v)); }
    public ViewPropertyAnimator alphaBy(float v) { return alpha(view.getAlpha() + v); }
    public ViewPropertyAnimator rotation(float v) { return run(() -> view.setRotation(v)); }
    public ViewPropertyAnimator rotationBy(float v) { return rotation(view.getRotation() + v); }
    public ViewPropertyAnimator rotationX(float v) { return run(() -> view.setRotationX(v)); }
    public ViewPropertyAnimator rotationY(float v) { return run(() -> view.setRotationY(v)); }
    public ViewPropertyAnimator scaleX(float v) { return run(() -> view.setScaleX(v)); }
    public ViewPropertyAnimator scaleXBy(float v) { return scaleX(view.getScaleX() + v); }
    public ViewPropertyAnimator scaleY(float v) { return run(() -> view.setScaleY(v)); }
    public ViewPropertyAnimator scaleYBy(float v) { return scaleY(view.getScaleY() + v); }
    public ViewPropertyAnimator translationX(float v) { return run(() -> view.setTranslationX(v)); }
    public ViewPropertyAnimator translationXBy(float v) { return translationX(view.getTranslationX() + v); }
    public ViewPropertyAnimator translationY(float v) { return run(() -> view.setTranslationY(v)); }
    public ViewPropertyAnimator translationYBy(float v) { return translationY(view.getTranslationY() + v); }
    public ViewPropertyAnimator x(float v) { return run(() -> view.setX(v)); }
    public ViewPropertyAnimator xBy(float v) { return x(view.getX() + v); }
    public ViewPropertyAnimator y(float v) { return run(() -> view.setY(v)); }
    public ViewPropertyAnimator yBy(float v) { return y(view.getY() + v); }
    public ViewPropertyAnimator setDuration(long v) { duration = v; return this; }
    public long getDuration() { return duration; }
    public ViewPropertyAnimator setStartDelay(long v) { delay = v; return this; }
    public ViewPropertyAnimator setInterpolator(TimeInterpolator interpolator) { return this; }
    public ViewPropertyAnimator setListener(Animator.AnimatorListener l) { listener = l; return this; }
    public ViewPropertyAnimator withEndAction(Runnable r) { endAction = r; return this; }
    public ViewPropertyAnimator withStartAction(Runnable r) { view.post(r); return this; }
}
