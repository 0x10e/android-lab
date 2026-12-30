package android.graphics.drawable;

import android.graphics.Canvas;
import android.os.SystemClock;

/** Fades from the first drawable to the second one. */
public class TransitionDrawable extends LayerDrawable {
    private final Drawable from;
    private final Drawable to;
    private long started;
    private int duration;
    private boolean reverse;
    private boolean crossFade;

    public TransitionDrawable(Drawable[] layers) {
        super(layers);
        from = layers[0];
        to = layers[1];
    }

    public void setCrossFadeEnabled(boolean enabled) { crossFade = enabled; }
    public boolean isCrossFadeEnabled() { return crossFade; }

    public void startTransition(int durationMillis) {
        reverse = false;
        duration = durationMillis;
        started = SystemClock.uptimeMillis();
        invalidateSelf();
    }

    public void reverseTransition(int durationMillis) { startTransition(durationMillis); reverse = !reverse; }
    public void resetTransition() { started = 0; duration = 0; reverse = false; invalidateSelf(); }

    @Override
    public void draw(Canvas canvas) {
        float t = started == 0 ? 0 : duration <= 0 ? 1 : Math.min(1, (SystemClock.uptimeMillis() - started) / (float) duration);
        int alpha = Math.round(255 * (reverse ? 1 - t : t));
        if (alpha < 255 || !crossFade) { from.setAlpha(crossFade ? 255 - alpha : 255); from.draw(canvas); from.setAlpha(255); }
        if (alpha > 0) { to.setAlpha(alpha); to.draw(canvas); to.setAlpha(255); }
        if (t > 0 && t < 1 || started != 0 && t == 0) invalidateSelf();
    }

    /** What is left when the fade is over, for views that take the picture as an attribute. */
    @Override public String labXml() { return (reverse ? from : to).labXml(); }
    @Override public int getIntrinsicWidth() { return Math.max(from.getIntrinsicWidth(), to.getIntrinsicWidth()); }
    @Override public int getIntrinsicHeight() { return Math.max(from.getIntrinsicHeight(), to.getIntrinsicHeight()); }
}
