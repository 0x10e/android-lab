package android.view.animation;

import android.content.Context;

public class AnimationUtils {
    /** Animation files are not read; the result only runs its listener. */
    public static Animation loadAnimation(Context context, int id) {
        return new AlphaAnimation(1f, 1f);
    }
}
