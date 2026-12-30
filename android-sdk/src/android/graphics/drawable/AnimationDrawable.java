package android.graphics.drawable;

import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.PixelFormat;
import com.lab.LabJson;
import com.lab.LabRuntime;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** Shows one picture after another. */
public class AnimationDrawable extends Drawable implements Animatable, Runnable {
    private final List<Drawable> frames = new ArrayList<>();
    private final List<Integer> durations = new ArrayList<>();
    private boolean oneShot;
    private boolean running;
    private int at;

    public AnimationDrawable() { }

    AnimationDrawable(Map<String, Object> m) {
        oneShot = Boolean.TRUE.equals(m.get("oneshot"));
        for (Object o : LabJson.list(m.get("frames"))) {
            Map<String, Object> f = LabJson.map(o);
            addFrame(labParse(LabRuntime.res.resolve(LabJson.str(f.get("drawable")))), LabJson.integer(LabRuntime.res.resolve(LabJson.str(f.get("duration"))), 100));
        }
    }

    public void addFrame(Drawable frame, int duration) { frames.add(frame); durations.add(duration); }
    public int getNumberOfFrames() { return frames.size(); }
    public Drawable getFrame(int index) { return frames.get(index); }
    public int getDuration(int i) { return durations.get(i); }
    public boolean isOneShot() { return oneShot; }
    public void setOneShot(boolean oneShot) { this.oneShot = oneShot; }

    @Override
    public void start() {
        if (running || frames.isEmpty()) return;
        running = true;
        show(0);
        LabRuntime.handler().postDelayed(this, durations.get(0));
    }

    @Override
    public void stop() {
        running = false;
        LabRuntime.handler().removeCallbacks(this);
    }

    @Override public boolean isRunning() { return running; }

    @Override
    public void run() {
        if (!running) return;
        // The one-shot animation stays on its last frame and still counts as running, like on Android.
        if (oneShot && at == frames.size() - 1) return;
        show((at + 1) % frames.size());
        LabRuntime.handler().postDelayed(this, durations.get(at));
    }

    private void show(int i) { at = i; invalidateSelf(); }

    @Override public Drawable getCurrent() { return frames.isEmpty() ? null : frames.get(at); }
    public boolean selectDrawable(int index) { if (index < 0 || index >= frames.size()) return false; show(index); return true; }
    @Override public String labXml() { return getCurrent() == null ? "#00000000" : getCurrent().labXml(); }
    @Override public void draw(Canvas canvas) { if (getCurrent() != null) { getCurrent().setBounds(getBounds()); getCurrent().draw(canvas); } }
    @Override public void setAlpha(int alpha) { for (Drawable d : frames) d.setAlpha(alpha); invalidateSelf(); }
    @Override public void setColorFilter(ColorFilter filter) { for (Drawable d : frames) d.setColorFilter(filter); invalidateSelf(); }
    @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    @Override public int getIntrinsicWidth() { return getCurrent() == null ? -1 : getCurrent().getIntrinsicWidth(); }
    @Override public int getIntrinsicHeight() { return getCurrent() == null ? -1 : getCurrent().getIntrinsicHeight(); }
}
