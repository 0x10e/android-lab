package androidx.core.graphics;

import android.graphics.Paint;
import android.graphics.PorterDuffXfermode;

public final class PaintCompat {
    private PaintCompat() {}

    public static boolean setBlendMode(Paint paint, BlendModeCompat blendMode) {
        paint.setXfermode(blendMode == null || blendMode.mode == null ? null : new PorterDuffXfermode(blendMode.mode));
        return blendMode == null || blendMode.mode != null;
    }

    public static boolean hasGlyph(Paint paint, String string) { return true; }
}
