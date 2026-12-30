package android.graphics.drawable;

import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.PixelFormat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

public class StateListDrawable extends Drawable {
    private final Named file;
    private final List<int[]> states = new ArrayList<>();
    private final List<Drawable> drawables = new ArrayList<>();

    public StateListDrawable() { file = null; }
    StateListDrawable(String ref, Map<String, Object> m) { file = new Named(ref, m); }

    public void addState(int[] stateSet, Drawable drawable) { states.add(stateSet); drawables.add(drawable); }

    private Drawable pick() {
        next:
        for (int i = 0; i < states.size(); i++) {
            for (int want : states.get(i)) {
                boolean on = false;
                for (int s : getState()) on |= s == Math.abs(want);
                if (on != want > 0) continue next;
            }
            return drawables.get(i);
        }
        return null;
    }

    @Override public boolean isStateful() { return true; }
    @Override public Drawable getCurrent() { return file != null ? file : pick(); }
    @Override public String labXml() { Drawable d = getCurrent(); return d == null ? "#00000000" : d.labXml(); }
    @Override public void draw(Canvas canvas) { Drawable d = getCurrent(); if (d != null) { d.setBounds(getBounds()); d.draw(canvas); } }
    @Override public void setAlpha(int alpha) { Drawable d = getCurrent(); if (d != null) d.setAlpha(alpha); invalidateSelf(); }
    @Override public void setColorFilter(ColorFilter filter) { Drawable d = getCurrent(); if (d != null) d.setColorFilter(filter); invalidateSelf(); }
    @Override public int getOpacity() { return PixelFormat.TRANSLUCENT; }
    @Override public int getIntrinsicWidth() { return getCurrent() == null ? -1 : getCurrent().getIntrinsicWidth(); }
    @Override public int getIntrinsicHeight() { return getCurrent() == null ? -1 : getCurrent().getIntrinsicHeight(); }
}
