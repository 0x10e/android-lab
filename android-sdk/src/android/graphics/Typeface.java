package android.graphics;

public class Typeface {
    public static final int NORMAL = 0;
    public static final int BOLD = 1;
    public static final int ITALIC = 2;
    public static final int BOLD_ITALIC = 3;
    public static final Typeface DEFAULT = new Typeface("normal", NORMAL);
    public static final Typeface DEFAULT_BOLD = new Typeface("normal", BOLD);
    public static final Typeface SANS_SERIF = new Typeface("sans", NORMAL);
    public static final Typeface SERIF = new Typeface("serif", NORMAL);
    public static final Typeface MONOSPACE = new Typeface("monospace", NORMAL);

    private final String family;
    private final int style;

    private Typeface(String family, int style) {
        this.family = family;
        this.style = style;
    }

    public static Typeface create(Typeface family, int style) { return new Typeface(family == null ? "normal" : family.family, style); }
    public static Typeface create(String familyName, int style) { return new Typeface(familyName == null ? "normal" : familyName, style); }
    /** The app keeps running, but the phone shows the normal font. */
    private static Typeface file(String name) {
        com.lab.LabRuntime.warn("Fonts from files are shown only on a real device / Dosyadan yüklenen yazı tipi yalnızca gerçek cihazda görünür: " + name);
        return DEFAULT;
    }

    public static Typeface createFromAsset(android.content.res.AssetManager mgr, String path) { return file(path); }
    public static Typeface createFromFile(String path) { return file(path); }
    public static Typeface createFromFile(java.io.File path) { return file(path.getName()); }
    public static Typeface defaultFromStyle(int style) { return new Typeface("normal", style); }
    public String labFamily() { return family; }
    public int getStyle() { return style; }
    public final boolean isBold() { return (style & BOLD) != 0; }
    public final boolean isItalic() { return (style & ITALIC) != 0; }
}
