package android.animation;

import com.lab.LabRuntime;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Runs animations together or one after another. */
public final class AnimatorSet extends Animator {
    private static final class Node {
        final Animator a;
        final Set<Node> after = new LinkedHashSet<>();
        final Set<Node> with = new LinkedHashSet<>();
        long delay;
        boolean begun, done;

        Node(Animator a) { this.a = a; }
    }

    private Map<Animator, Node> nodes = new LinkedHashMap<>();
    private long duration = -1, startDelay;
    private TimeInterpolator interpolator;
    private boolean started, running;
    private int run;

    public class Builder {
        private final Node current;

        Builder(Node n) { current = n; }
        public Builder with(Animator anim) { Node n = node(anim); n.with.add(current); current.with.add(n); return this; }
        public Builder before(Animator anim) { node(anim).after.add(current); return this; }
        public Builder after(Animator anim) { current.after.add(node(anim)); return this; }
        public Builder after(long delay) { current.delay = delay; return this; }
    }

    private Node node(Animator a) { return nodes.computeIfAbsent(a, Node::new); }

    public Builder play(Animator anim) { return anim == null ? null : new Builder(node(anim)); }
    public void playTogether(Animator... items) { if (items.length > 0) { Builder b = play(items[0]); for (int i = 1; i < items.length; i++) b.with(items[i]); } }
    public void playTogether(Collection<Animator> items) { playTogether(items.toArray(new Animator[0])); }
    public void playSequentially(Animator... items) { if (items.length == 1) play(items[0]); for (int i = 0; i < items.length - 1; i++) play(items[i]).before(items[i + 1]); }
    public void playSequentially(List<Animator> items) { playSequentially(items.toArray(new Animator[0])); }
    public ArrayList<Animator> getChildAnimations() { return new ArrayList<>(nodes.keySet()); }

    @Override public void setTarget(Object target) { for (Animator a : nodes.keySet()) a.setTarget(target); }
    @Override public AnimatorSet setDuration(long duration) { if (duration < 0) throw new IllegalArgumentException("duration must be a value of zero or greater"); this.duration = duration; return this; }
    @Override public long getDuration() { return duration; }
    @Override public long getStartDelay() { return startDelay; }
    @Override public void setStartDelay(long startDelay) { this.startDelay = Math.max(0, startDelay); }
    @Override public void setInterpolator(TimeInterpolator interpolator) { this.interpolator = interpolator; }
    @Override public TimeInterpolator getInterpolator() { return interpolator; }
    @Override public boolean isRunning() { return running; }
    @Override public boolean isStarted() { return started; }

    /** Everything that starts together waits for the same animations. */
    private Set<Node> friends(Node n) {
        Set<Node> all = new LinkedHashSet<>();
        List<Node> todo = new ArrayList<>();
        todo.add(n);
        while (!todo.isEmpty()) {
            Node x = todo.remove(0);
            if (all.add(x)) todo.addAll(x.with);
        }
        return all;
    }

    private boolean free(Node n) {
        for (Node f : friends(n)) for (Node x : f.after) if (!x.done) return false;
        return true;
    }

    @Override
    public void start() {
        com.lab.LabFrames.check();
        if (started) return;
        started = true;
        int me = ++run;
        for (Node n : nodes.values()) {
            n.begun = n.done = false;
            if (duration >= 0) n.a.setDuration(duration);
            if (interpolator != null) n.a.setInterpolator(interpolator);
        }
        if (startDelay == 0) begin(me);
        else LabRuntime.handler().postDelayed(() -> begin(me), startDelay);
    }

    private void begin(int me) {
        if (me != run || !started) return;
        running = true;
        tellStart(false);
        next(me);
    }

    private void next(int me) {
        for (Node n : new ArrayList<>(nodes.values())) {
            if (me != run || !started) return;
            if (n.begun || !free(n)) continue;
            n.begun = true;
            if (n.delay == 0) play(n, me);
            else LabRuntime.handler().postDelayed(() -> { if (me == run && started) play(n, me); }, n.delay);
        }
        for (Node n : nodes.values()) if (!n.done) return;
        if (me == run && started) finish();
    }

    private void play(Node n, int me) {
        n.a.addListener(new AnimatorListenerAdapter() {
            @Override
            public void onAnimationEnd(Animator animation) {
                n.a.removeListener(this);
                n.done = true;
                if (me == run && started) next(me);
            }
        });
        n.a.start();
    }

    private void finish() {
        started = running = paused = false;
        run++;
        tellEnd(false);
    }

    @Override
    public void cancel() {
        if (!started) return;
        tellCancel();
        int me = ++run;
        for (Node n : new ArrayList<>(nodes.values())) if (n.begun && !n.done) n.a.cancel();
        if (me == run) finish();
    }

    @Override
    public void end() {
        if (!started) { started = true; running = true; for (Node n : nodes.values()) n.begun = n.done = false; tellStart(false); }
        run++;
        List<Node> left = new ArrayList<>(nodes.values());
        while (!left.isEmpty()) {
            Node pick = null;
            for (Node n : left) if (pick == null && (n.done || free(n))) pick = n;
            if (pick == null) pick = left.get(0);
            left.remove(pick);
            if (!pick.done) pick.a.end();
            pick.done = true;
        }
        finish();
    }

    @Override public void pause() { super.pause(); if (paused) for (Node n : nodes.values()) if (n.begun && !n.done) n.a.pause(); }
    @Override public void resume() { boolean was = paused; super.resume(); if (was) for (Node n : nodes.values()) if (n.begun && !n.done) n.a.resume(); }

    @Override
    public AnimatorSet clone() {
        AnimatorSet s = (AnimatorSet) super.clone();
        s.nodes = new LinkedHashMap<>();
        Map<Node, Node> copy = new LinkedHashMap<>();
        for (Node n : nodes.values()) { Node c = s.node(n.a.clone()); c.delay = n.delay; copy.put(n, c); }
        for (Node n : nodes.values()) {
            for (Node x : n.after) copy.get(n).after.add(copy.get(x));
            for (Node x : n.with) copy.get(n).with.add(copy.get(x));
        }
        s.started = s.running = false;
        return s;
    }
}
