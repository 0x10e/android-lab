package androidx.core.graphics;

import android.graphics.ColorFilter;
import android.graphics.PorterDuffColorFilter;

public final class BlendModeColorFilterCompat {
    private BlendModeColorFilterCompat() {}
    public static ColorFilter createBlendModeColorFilterCompat(int color, BlendModeCompat blendMode) { return blendMode.mode == null ? null : new PorterDuffColorFilter(color, blendMode.mode); }
}
