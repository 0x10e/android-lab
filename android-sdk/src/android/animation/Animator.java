package android.animation;

import java.util.ArrayList;

public abstract class Animator implements Cloneable {
    public static final long DURATION_INFINITE = -1;

    ArrayList<AnimatorListener> listeners;
    ArrayList<AnimatorPauseListener> pauseListeners;
    boolean paused;

    public interface AnimatorListener {
        default void onAnimationStart(Animator animation, boolean isReverse) { onAnimationStart(animation); }
        default void onAnimationEnd(Animator animation, boolean isReverse) { onAnimationEnd(animation); }
        void onAnimationStart(Animator animation);
        void onAnimationEnd(Animator animation);
        void onAnimationCancel(Animator animation);
        void onAnimationRepeat(Animator animation);
    }

    public interface AnimatorPauseListener {
        void onAnimationPause(Animator animation);
        void onAnimationResume(Animator animation);
    }

    public void start() { }
    public void cancel() { }
    public void end() { }
    public abstract long getStartDelay();
    public abstract void setStartDelay(long startDelay);
    public abstract Animator setDuration(long duration);
    public abstract long getDuration();
    public long getTotalDuration() { return getDuration() == DURATION_INFINITE ? DURATION_INFINITE : getStartDelay() + getDuration(); }
    public abstract void setInterpolator(TimeInterpolator value);
    public TimeInterpolator getInterpolator() { return null; }
    public abstract boolean isRunning();
    public boolean isStarted() { return isRunning(); }
    public void setTarget(Object target) { }
    public void setupStartValues() { }
    public void setupEndValues() { }

    public void pause() {
        if (!isStarted() || paused) return;
        paused = true;
        if (pauseListeners != null) for (AnimatorPauseListener l : new ArrayList<>(pauseListeners)) l.onAnimationPause(this);
    }

    public void resume() {
        if (!paused) return;
        paused = false;
        if (pauseListeners != null) for (AnimatorPauseListener l : new ArrayList<>(pauseListeners)) l.onAnimationResume(this);
    }

    public boolean isPaused() { return paused; }

    public void addListener(AnimatorListener listener) { if (listeners == null) listeners = new ArrayList<>(); listeners.add(listener); }
    public void removeListener(AnimatorListener listener) { if (listeners != null) listeners.remove(listener); }
    public ArrayList<AnimatorListener> getListeners() { return listeners; }
    public void addPauseListener(AnimatorPauseListener listener) { if (pauseListeners == null) pauseListeners = new ArrayList<>(); pauseListeners.add(listener); }
    public void removePauseListener(AnimatorPauseListener listener) { if (pauseListeners != null) pauseListeners.remove(listener); }
    public void removeAllListeners() { listeners = null; pauseListeners = null; }

    private ArrayList<AnimatorListener> each() { return listeners == null ? new ArrayList<>() : new ArrayList<>(listeners); }
    final void tellStart(boolean reverse) { for (AnimatorListener l : each()) l.onAnimationStart(this, reverse); }
    final void tellEnd(boolean reverse) { for (AnimatorListener l : each()) l.onAnimationEnd(this, reverse); }
    final void tellCancel() { for (AnimatorListener l : each()) l.onAnimationCancel(this); }
    final void tellRepeat() { for (AnimatorListener l : each()) l.onAnimationRepeat(this); }

    @Override
    public Animator clone() {
        try {
            Animator a = (Animator) super.clone();
            if (listeners != null) a.listeners = new ArrayList<>(listeners);
            if (pauseListeners != null) a.pauseListeners = new ArrayList<>(pauseListeners);
            return a;
        } catch (CloneNotSupportedException e) {
            throw new AssertionError(e);
        }
    }
}
