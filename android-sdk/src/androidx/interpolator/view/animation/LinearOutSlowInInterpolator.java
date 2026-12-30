package androidx.interpolator.view.animation;

import android.view.animation.PathInterpolator;

public class LinearOutSlowInInterpolator extends PathInterpolator {
    public LinearOutSlowInInterpolator() { super(0, 0, 0.2f, 1); }
}
