package androidx.interpolator.view.animation;

import android.view.animation.PathInterpolator;

public class FastOutSlowInInterpolator extends PathInterpolator {
    public FastOutSlowInInterpolator() { super(0.4f, 0, 0.2f, 1); }
}
