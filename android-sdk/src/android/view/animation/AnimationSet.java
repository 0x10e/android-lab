package android.view.animation;

import java.util.ArrayList;
import java.util.List;

/** Several animations at the same time. */
public class AnimationSet extends Animation {
    private final List<Animation> all = new ArrayList<>();
    private final boolean share;
    private Long own;
    private boolean started, ended;

    public AnimationSet(boolean shareInterpolator) { share = shareInterpolator; }

    public void addAnimation(Animation a) { all.add(a); }
    public List<Animation> getAnimations() { return all; }
    @Override public void setDuration(long duration) { super.setDuration(duration); own = duration; }

    @Override
    public long getDuration() {
        long d = 0;
        for (Animation a : all) d = Math.max(d, a.getDuration());
        return own != null ? own : d;
    }

    @Override public void reset() { super.reset(); started = ended = false; if (all != null) for (Animation a : all) a.reset(); }
    @Override public void setStartTime(long t) { super.setStartTime(t); started = ended = false; for (Animation a : all) a.setStartTime(t); }
    @Override public boolean hasStarted() { return started; }
    @Override public boolean hasEnded() { return ended; }

    @Override
    public void initialize(int w, int h, int pw, int ph) {
        super.initialize(w, h, pw, ph);
        for (Animation a : all) {
            if (own != null) a.setDuration(own);
            if (share) a.setInterpolator(getInterpolator());
            if (getFillAfter()) a.setFillAfter(true);
            if (getRepeatCount() != 0) { a.setRepeatCount(getRepeatCount()); a.setRepeatMode(getRepeatMode()); }
            a.initialize(w, h, pw, ph);
        }
    }

    @Override
    public boolean getTransformation(long now, Transformation out) {
        if (getStartTime() == START_ON_FIRST_FRAME) super.setStartTime(now);
        boolean more = false;
        long t = now - getStartOffset();
        Transformation one = new Transformation();
        for (int i = all.size() - 1; i >= 0; i--) {
            one.clear();
            if (all.get(i).getStartTime() == START_ON_FIRST_FRAME && all.get(i).hasStarted() == false) all.get(i).setStartTime(getStartTime());
            if (t >= getStartTime() || getFillBefore()) {
                more |= all.get(i).getTransformation(Math.max(t, getStartTime()), one);
                out.compose(one);
            }
        }
        if (t < getStartTime()) return true;
        if (!started) { started = true; if (labListener() != null) labListener().onAnimationStart(this); }
        if (!more && !ended) {
            ended = true;
            com.lab.LabRuntime.handler().post(() -> { if (labListener() != null) labListener().onAnimationEnd(this); });
        }
        return more;
    }
}
