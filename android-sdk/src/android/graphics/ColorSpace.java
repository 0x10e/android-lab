package android.graphics;

/** Colours of the virtual phone are always sRGB. */
public class ColorSpace {
    public enum Named { SRGB, LINEAR_SRGB, EXTENDED_SRGB, LINEAR_EXTENDED_SRGB, BT709, BT2020, DCI_P3, DISPLAY_P3, NTSC_1953, SMPTE_C, ADOBE_RGB, PRO_PHOTO_RGB, ACES, ACESCG, CIE_XYZ, CIE_LAB }

    private static final ColorSpace[] ALL = new ColorSpace[Named.values().length];
    private final Named name;

    private ColorSpace(Named name) { this.name = name; }

    public static synchronized ColorSpace get(Named name) {
        if (ALL[name.ordinal()] == null) ALL[name.ordinal()] = new ColorSpace(name);
        return ALL[name.ordinal()];
    }

    public String getName() { return name.name(); }
    public int getId() { return name.ordinal(); }
    public boolean isSrgb() { return name == Named.SRGB; }
    public boolean isWideGamut() { return name.ordinal() >= Named.BT2020.ordinal(); }
    @Override public String toString() { return name.name(); }
}
