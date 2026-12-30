package android.graphics;

import com.lab.LabPen;
import com.lab.LabRuntime;

/** How something is drawn: colour, line, text. */
public class Paint {
    public static final int ANTI_ALIAS_FLAG = 1;
    public static final int FILTER_BITMAP_FLAG = 2;
    public static final int DITHER_FLAG = 4;
    public static final int UNDERLINE_TEXT_FLAG = 8;
    public static final int STRIKE_THRU_TEXT_FLAG = 16;
    public static final int FAKE_BOLD_TEXT_FLAG = 32;
    public static final int LINEAR_TEXT_FLAG = 64;
    public static final int SUBPIXEL_TEXT_FLAG = 128;

    public enum Style { FILL, STROKE, FILL_AND_STROKE }
    public enum Cap { BUTT, ROUND, SQUARE }
    public enum Join { MITER, ROUND, BEVEL }
    public enum Align { LEFT, CENTER, RIGHT }

    public static class FontMetrics {
        public float top;
        public float ascent;
        public float descent;
        public float bottom;
        public float leading;
    }

    public static class FontMetricsInt {
        public int top;
        public int ascent;
        public int descent;
        public int bottom;
        public int leading;
    }

    private int stamp;
    private int flags;
    private int color = Color.BLACK;
    private Style style = Style.FILL;
    private Cap cap = Cap.BUTT;
    private Join join = Join.MITER;
    private Align align = Align.LEFT;
    private float strokeWidth, strokeMiter = 4, textSize = 12, textScaleX = 1, textSkewX, letterSpacing;
    private Typeface typeface;
    private Shader shader;
    private Xfermode xfermode;
    private PathEffect pathEffect;
    private MaskFilter maskFilter;
    private ColorFilter colorFilter;
    private float[] shadow;
    private int shadowColor;

    public Paint() { this(0); }
    public Paint(int flags) { this.flags = flags; }
    public Paint(Paint paint) { set(paint); }

    /** Changes with every setter, so that a paint is written only once. */
    public final int labStamp() { return stamp; }
    public final float[] labShadow() { return shadow; }
    public final int labShadowColor() { return shadowColor; }
    public final PorterDuff.Mode labMode() { return xfermode instanceof PorterDuffXfermode ? ((PorterDuffXfermode) xfermode).labMode : PorterDuff.Mode.SRC_OVER; }

    public void set(Paint p) {
        stamp++;
        flags = p.flags; color = p.color; style = p.style; cap = p.cap; join = p.join; align = p.align;
        strokeWidth = p.strokeWidth; strokeMiter = p.strokeMiter; textSize = p.textSize; textScaleX = p.textScaleX; textSkewX = p.textSkewX; letterSpacing = p.letterSpacing;
        typeface = p.typeface; shader = p.shader; xfermode = p.xfermode; pathEffect = p.pathEffect; maskFilter = p.maskFilter; colorFilter = p.colorFilter;
        shadow = p.shadow; shadowColor = p.shadowColor;
    }

    public void reset() { set(new Paint()); }

    private void flag(int f, boolean on) { stamp++; flags = on ? flags | f : flags & ~f; }
    public int getFlags() { return flags; }
    public void setFlags(int flags) { stamp++; this.flags = flags; }
    public final boolean isAntiAlias() { return (flags & ANTI_ALIAS_FLAG) != 0; }
    public void setAntiAlias(boolean aa) { flag(ANTI_ALIAS_FLAG, aa); }
    public final boolean isDither() { return (flags & DITHER_FLAG) != 0; }
    public void setDither(boolean dither) { flag(DITHER_FLAG, dither); }
    public final boolean isFilterBitmap() { return (flags & FILTER_BITMAP_FLAG) != 0; }
    public void setFilterBitmap(boolean filter) { flag(FILTER_BITMAP_FLAG, filter); }
    public final boolean isUnderlineText() { return (flags & UNDERLINE_TEXT_FLAG) != 0; }
    public void setUnderlineText(boolean on) { flag(UNDERLINE_TEXT_FLAG, on); }
    public final boolean isStrikeThruText() { return (flags & STRIKE_THRU_TEXT_FLAG) != 0; }
    public void setStrikeThruText(boolean on) { flag(STRIKE_THRU_TEXT_FLAG, on); }
    public final boolean isFakeBoldText() { return (flags & FAKE_BOLD_TEXT_FLAG) != 0; }
    public void setFakeBoldText(boolean on) { flag(FAKE_BOLD_TEXT_FLAG, on); }
    public void setSubpixelText(boolean on) { flag(SUBPIXEL_TEXT_FLAG, on); }
    public void setLinearText(boolean on) { flag(LINEAR_TEXT_FLAG, on); }

    public int getColor() { return color; }
    public void setColor(int color) { stamp++; this.color = color; }
    public int getAlpha() { return color >>> 24; }
    public void setAlpha(int a) { setColor((color & 0xFFFFFF) | (a << 24)); }
    public void setARGB(int a, int r, int g, int b) { setColor(Color.argb(a, r, g, b)); }
    public Style getStyle() { return style; }
    public void setStyle(Style style) { stamp++; this.style = style; }
    public float getStrokeWidth() { return strokeWidth; }
    public void setStrokeWidth(float width) { stamp++; strokeWidth = Math.max(0, width); }
    public float getStrokeMiter() { return strokeMiter; }
    public void setStrokeMiter(float miter) { stamp++; strokeMiter = miter; }
    public Cap getStrokeCap() { return cap; }
    public void setStrokeCap(Cap cap) { stamp++; this.cap = cap; }
    public Join getStrokeJoin() { return join; }
    public void setStrokeJoin(Join join) { stamp++; this.join = join; }
    public Shader getShader() { return shader; }
    public Shader setShader(Shader shader) { stamp++; this.shader = shader; return shader; }
    public ColorFilter getColorFilter() { return colorFilter; }
    public ColorFilter setColorFilter(ColorFilter filter) { stamp++; colorFilter = filter; return filter; }
    public Xfermode getXfermode() { return xfermode; }
    public Xfermode setXfermode(Xfermode xfermode) { stamp++; this.xfermode = xfermode; return xfermode; }
    public PathEffect getPathEffect() { return pathEffect; }
    public PathEffect setPathEffect(PathEffect effect) { stamp++; pathEffect = effect; return effect; }
    public MaskFilter getMaskFilter() { return maskFilter; }
    public MaskFilter setMaskFilter(MaskFilter maskfilter) { stamp++; maskFilter = maskfilter; return maskfilter; }

    public void setShadowLayer(float radius, float dx, float dy, int shadowColor) {
        stamp++;
        shadow = radius > 0 ? new float[]{radius, dx, dy} : null;
        this.shadowColor = shadowColor;
    }

    public void clearShadowLayer() { setShadowLayer(0, 0, 0, 0); }

    /* ---------- text ---------- */

    public Typeface getTypeface() { return typeface; }
    public Typeface setTypeface(Typeface typeface) { stamp++; this.typeface = typeface; return typeface; }
    public Align getTextAlign() { return align; }
    public void setTextAlign(Align align) { stamp++; this.align = align; }
    public float getTextSize() { return textSize; }
    public void setTextSize(float textSize) { if (textSize > 0) { stamp++; this.textSize = textSize; } }
    public float getTextScaleX() { return textScaleX; }
    public void setTextScaleX(float scaleX) { stamp++; textScaleX = scaleX; }
    public float getTextSkewX() { return textSkewX; }
    public void setTextSkewX(float skewX) { stamp++; textSkewX = skewX; }
    public float getLetterSpacing() { return letterSpacing; }
    public void setLetterSpacing(float letterSpacing) { stamp++; this.letterSpacing = letterSpacing; }

    /** Measures of Roboto, the font of Android. */
    public float ascent() { return -0.92773438f * textSize; }
    public float descent() { return 0.24414062f * textSize; }
    public float getFontSpacing() { return descent() - ascent(); }

    public float getFontMetrics(FontMetrics m) {
        if (m != null) {
            m.top = -1.05615234f * textSize;
            m.ascent = ascent();
            m.descent = descent();
            m.bottom = 0.27099609f * textSize;
            m.leading = 0;
        }
        return getFontSpacing();
    }

    public FontMetrics getFontMetrics() { FontMetrics m = new FontMetrics(); getFontMetrics(m); return m; }

    public FontMetricsInt getFontMetricsInt() {
        FontMetrics f = getFontMetrics();
        FontMetricsInt m = new FontMetricsInt();
        m.top = (int) Math.floor(f.top);
        m.ascent = Math.round(f.ascent);
        m.descent = Math.round(f.descent);
        m.bottom = (int) Math.ceil(f.bottom);
        return m;
    }

    private float width(int cp) { return (LabPen.advance(cp, typeface == null ? null : typeface.labFamily(), typeface != null && typeface.isBold() || isFakeBoldText()) / 2048f + letterSpacing) * textSize * textScaleX; }
    public float measureText(String text) { return measureText(text, 0, text.length()); }
    public float measureText(CharSequence text, int start, int end) { return measureText(text.toString(), start, end); }
    public float measureText(char[] text, int index, int count) { return measureText(new String(text, index, count)); }

    public float measureText(String text, int start, int end) {
        float w = 0;
        for (int i = start; i < end; ) {
            int cp = text.codePointAt(i);
            w += width(cp);
            i += Character.charCount(cp);
        }
        return w;
    }

    public int getTextWidths(String text, float[] widths) {
        for (int i = 0; i < text.length(); i++) widths[i] = Character.isLowSurrogate(text.charAt(i)) ? 0 : width(text.codePointAt(i));
        return text.length();
    }

    public int breakText(String text, boolean measureForwards, float maxWidth, float[] measuredWidth) {
        float w = 0;
        int n = 0;
        int at = measureForwards ? 0 : text.length();
        while (measureForwards ? at < text.length() : at > 0) {
            int cp = measureForwards ? text.codePointAt(at) : text.codePointBefore(at);
            if (w + width(cp) > maxWidth) break;
            w += width(cp);
            n += Character.charCount(cp);
            at += measureForwards ? Character.charCount(cp) : -Character.charCount(cp);
        }
        if (measuredWidth != null && measuredWidth.length > 0) measuredWidth[0] = w;
        return n;
    }

    public void getTextBounds(String text, int start, int end, Rect bounds) {
        float up = 0, down = 0;
        for (int i = start; i < end; i++) {
            char c = text.charAt(i);
            if (c <= ' ') continue;
            up = Math.max(up, "gmnopqrsuvwxyzacei".indexOf(c) >= 0 && c != 'i' ? 0.539f : "bdfhklij".indexOf(c) >= 0 ? 0.742f : c == 't' ? 0.66f : ".,_".indexOf(c) >= 0 ? 0.11f : "-~=+<>".indexOf(c) >= 0 ? 0.6f : Character.isUpperCase(c) && c > 127 ? 0.9f : 0.721f);
            down = Math.max(down, "gjpqyçşÇŞ".indexOf(c) >= 0 ? 0.21f : c == ',' || c == ';' ? 0.14f : c == 'Q' || c == '_' ? 0.1f : 0.01f);
        }
        if (up == 0) { bounds.setEmpty(); return; }
        float w = measureText(text, start, end);
        bounds.set(Math.round(0.06f * textSize), -Math.round(up * textSize), Math.round(w - 0.05f * textSize), Math.round(down * textSize));
    }

    public void getTextBounds(CharSequence text, int start, int end, Rect bounds) { getTextBounds(text.toString(), start, end, bounds); }
    public void getTextBounds(char[] text, int index, int count, Rect bounds) { getTextBounds(new String(text), index, index + count, bounds); }

    public void getTextPath(String text, int start, int end, float x, float y, Path path) {
        LabRuntime.warn("Paint.getTextPath() is not supported on the virtual phone / sanal telefonda desteklenmiyor.");
        path.reset();
    }
}
