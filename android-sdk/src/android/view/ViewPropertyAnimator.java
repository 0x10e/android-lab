package android.view;

import android.animation.Animator;
import android.animation.TimeInterpolator;
import android.animation.ValueAnimator;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Consumer;

/** view.animate(): everything set in one go runs as one animation on the next frame. */
public class ViewPropertyAnimator {
    private static final class Change {
        float from;
        float to;
        Consumer<Float> set;
    }

    private final View view;
    private Map<String, Change> waiting = new LinkedHashMap<>();
    /** What runs now, by property: a new value for a property replaces its old animation. */
    private final Map<ValueAnimator, Map<String, Change>> running = new LinkedHashMap<>();
    private long duration = 300;
    private long delay;
    private TimeInterpolator interpolator;
    private Animator.AnimatorListener listener;
    private ValueAnimator.AnimatorUpdateListener updates;
    private Runnable startAction;
    private Runnable endAction;
    private final Runnable begin = this::startNow;

    public ViewPropertyAnimator(View view) { this.view = view; }

    private ViewPropertyAnimator to(String name, float now, float v, Consumer<Float> set) {
        for (Map<String, Change> m : running.values()) m.remove(name);
        Change c = new Change();
        c.from = now;
        c.to = v;
        c.set = set;
        waiting.put(name, c);
        view.removeCallbacks(begin);
        view.post(begin);
        return this;
    }

    public void start() {
        view.removeCallbacks(begin);
        startNow();
    }

    private void startNow() {
        ValueAnimator a = ValueAnimator.ofFloat(1f);
        a.setFloatValues(0f, 1f);
        Map<String, Change> mine = waiting;
        waiting = new LinkedHashMap<>();
        running.put(a, mine);
        a.setDuration(duration);
        a.setStartDelay(delay);
        if (interpolator != null) a.setInterpolator(interpolator);
        final Runnable first = startAction, last = endAction;
        startAction = endAction = null;
        final boolean[] cancelled = new boolean[1];
        a.addUpdateListener(x -> {
            float f = x.getAnimatedFraction();
            for (Change c : mine.values().toArray(new Change[0])) c.set.accept(c.from + (c.to - c.from) * f);
            if (updates != null) updates.onAnimationUpdate(x);
        });
        a.addListener(new Animator.AnimatorListener() {
            @Override
            public void onAnimationStart(Animator x) {
                if (first != null) first.run();
                if (listener != null) listener.onAnimationStart(x);
            }

            @Override
            public void onAnimationEnd(Animator x) {
                running.remove(a);
                if (listener != null) listener.onAnimationEnd(x);
                if (last != null && !cancelled[0]) last.run();
            }

            @Override
            public void onAnimationCancel(Animator x) {
                cancelled[0] = true;
                if (listener != null) listener.onAnimationCancel(x);
            }

            @Override public void onAnimationRepeat(Animator x) { if (listener != null) listener.onAnimationRepeat(x); }
        });
        a.start();
    }

    public void cancel() {
        view.removeCallbacks(begin);
        waiting.clear();
        startAction = endAction = null;
        for (ValueAnimator a : running.keySet().toArray(new ValueAnimator[0])) a.cancel();
    }

    public ViewPropertyAnimator alpha(float v) { return to("alpha", view.getAlpha(), v, view::setAlpha); }
    public ViewPropertyAnimator alphaBy(float v) { return alpha(view.getAlpha() + v); }
    public ViewPropertyAnimator rotation(float v) { return to("rotation", view.getRotation(), v, view::setRotation); }
    public ViewPropertyAnimator rotationBy(float v) { return rotation(view.getRotation() + v); }
    public ViewPropertyAnimator rotationX(float v) { return to("rotationX", view.getRotationX(), v, view::setRotationX); }
    public ViewPropertyAnimator rotationXBy(float v) { return rotationX(view.getRotationX() + v); }
    public ViewPropertyAnimator rotationY(float v) { return to("rotationY", view.getRotationY(), v, view::setRotationY); }
    public ViewPropertyAnimator rotationYBy(float v) { return rotationY(view.getRotationY() + v); }
    public ViewPropertyAnimator scaleX(float v) { return to("scaleX", view.getScaleX(), v, view::setScaleX); }
    public ViewPropertyAnimator scaleXBy(float v) { return scaleX(view.getScaleX() + v); }
    public ViewPropertyAnimator scaleY(float v) { return to("scaleY", view.getScaleY(), v, view::setScaleY); }
    public ViewPropertyAnimator scaleYBy(float v) { return scaleY(view.getScaleY() + v); }
    public ViewPropertyAnimator translationX(float v) { return to("translationX", view.getTranslationX(), v, view::setTranslationX); }
    public ViewPropertyAnimator translationXBy(float v) { return translationX(view.getTranslationX() + v); }
    public ViewPropertyAnimator translationY(float v) { return to("translationY", view.getTranslationY(), v, view::setTranslationY); }
    public ViewPropertyAnimator translationYBy(float v) { return translationY(view.getTranslationY() + v); }
    public ViewPropertyAnimator translationZ(float v) { return to("translationZ", view.getTranslationZ(), v, view::setTranslationZ); }
    public ViewPropertyAnimator x(float v) { return to("translationX", view.getTranslationX(), v - view.getLeft(), view::setTranslationX); }
    public ViewPropertyAnimator xBy(float v) { return translationXBy(v); }
    public ViewPropertyAnimator y(float v) { return to("translationY", view.getTranslationY(), v - view.getTop(), view::setTranslationY); }
    public ViewPropertyAnimator yBy(float v) { return translationYBy(v); }
    public ViewPropertyAnimator z(float v) { return translationZ(v - view.getElevation()); }
    public ViewPropertyAnimator setDuration(long v) { if (v < 0) throw new IllegalArgumentException("Animators cannot have negative duration: " + v); duration = v; return this; }
    public long getDuration() { return duration; }
    public ViewPropertyAnimator setStartDelay(long v) { delay = Math.max(0, v); return this; }
    public long getStartDelay() { return delay; }
    public ViewPropertyAnimator setInterpolator(TimeInterpolator interpolator) { this.interpolator = interpolator; return this; }
    public TimeInterpolator getInterpolator() { return interpolator; }
    public ViewPropertyAnimator setListener(Animator.AnimatorListener l) { listener = l; return this; }
    public ViewPropertyAnimator setUpdateListener(ValueAnimator.AnimatorUpdateListener l) { updates = l; return this; }
    public ViewPropertyAnimator withLayer() { return this; }
    public ViewPropertyAnimator withStartAction(Runnable r) { startAction = r; return this; }
    public ViewPropertyAnimator withEndAction(Runnable r) { endAction = r; return this; }
}
