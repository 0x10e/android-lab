package androidx.core.graphics;

import android.graphics.PorterDuff;

public enum BlendModeCompat {
    CLEAR(PorterDuff.Mode.CLEAR), SRC(PorterDuff.Mode.SRC), DST(PorterDuff.Mode.DST), SRC_OVER(PorterDuff.Mode.SRC_OVER), DST_OVER(PorterDuff.Mode.DST_OVER),
    SRC_IN(PorterDuff.Mode.SRC_IN), DST_IN(PorterDuff.Mode.DST_IN), SRC_OUT(PorterDuff.Mode.SRC_OUT), DST_OUT(PorterDuff.Mode.DST_OUT),
    SRC_ATOP(PorterDuff.Mode.SRC_ATOP), DST_ATOP(PorterDuff.Mode.DST_ATOP), XOR(PorterDuff.Mode.XOR), PLUS(PorterDuff.Mode.ADD), MODULATE(PorterDuff.Mode.MULTIPLY),
    SCREEN(PorterDuff.Mode.SCREEN), OVERLAY(PorterDuff.Mode.OVERLAY), DARKEN(PorterDuff.Mode.DARKEN), LIGHTEN(PorterDuff.Mode.LIGHTEN),
    COLOR_DODGE(null), COLOR_BURN(null), HARD_LIGHT(null), SOFT_LIGHT(null), DIFFERENCE(null), EXCLUSION(null), MULTIPLY(PorterDuff.Mode.MULTIPLY),
    HUE(null), SATURATION(null), COLOR(null), LUMINOSITY(null);

    final PorterDuff.Mode mode;

    BlendModeCompat(PorterDuff.Mode mode) { this.mode = mode; }
}
