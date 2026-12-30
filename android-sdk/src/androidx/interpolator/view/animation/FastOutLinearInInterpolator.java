package androidx.interpolator.view.animation;

import android.view.animation.PathInterpolator;

public class FastOutLinearInInterpolator extends PathInterpolator {
    public FastOutLinearInInterpolator() { super(0.4f, 0, 1, 1); }
}
