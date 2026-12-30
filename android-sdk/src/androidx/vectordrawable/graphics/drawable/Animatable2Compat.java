package androidx.vectordrawable.graphics.drawable;

import android.graphics.drawable.Animatable;
import android.graphics.drawable.Drawable;

public interface Animatable2Compat extends Animatable {
    abstract class AnimationCallback {
        public void onAnimationStart(Drawable drawable) { }
        public void onAnimationEnd(Drawable drawable) { }
    }

    void registerAnimationCallback(AnimationCallback callback);
    boolean unregisterAnimationCallback(AnimationCallback callback);
    void clearAnimationCallbacks();
}
