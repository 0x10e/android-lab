package android.text;

import android.graphics.Paint;

import java.util.ArrayList;
import java.util.List;

/** Breaks a text into lines at spaces. */
public class StaticLayout extends Layout {
    private final List<Integer> starts = new ArrayList<>();
    private final int lineHeight;
    private final int ascent;
    private final int descent;
    private final int top;

    @Deprecated
    public StaticLayout(CharSequence source, TextPaint paint, int width, Alignment align, float spacingmult, float spacingadd, boolean includepad) {
        this(source, 0, source.length(), paint, width, align, spacingmult, spacingadd, includepad);
    }

    @Deprecated
    public StaticLayout(CharSequence source, int bufstart, int bufend, TextPaint paint, int outerwidth, Alignment align, float spacingmult, float spacingadd, boolean includepad) {
        this(source.subSequence(bufstart, bufend), paint, outerwidth, align, spacingmult, spacingadd, includepad, Integer.MAX_VALUE, null);
    }

    private StaticLayout(CharSequence text, TextPaint paint, int width, Alignment align, float mult, float add, boolean pad, int maxLines, TextUtils.TruncateAt ellipsize) {
        super(shorten(text, paint, width, maxLines, ellipsize), paint, width, align, mult, add);
        Paint.FontMetricsInt fm = paint.getFontMetricsInt();
        ascent = fm.ascent;
        descent = fm.descent;
        top = pad ? fm.ascent - fm.top : 0;
        lineHeight = Math.round((fm.descent - fm.ascent) * mult + add);
        starts.addAll(breaks(getText().toString(), paint, width));
        while (starts.size() > maxLines) starts.remove(starts.size() - 1);
    }

    private static List<Integer> breaks(String s, TextPaint paint, int width) {
        List<Integer> out = new ArrayList<>();
        int start = 0;
        out.add(0);
        int space = -1;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '\n') { start = i + 1; out.add(start); space = -1; continue; }
            if (c == ' ') { space = i; continue; }
            if (i > start && paint.measureText(s, start, i + 1) > width) {
                start = space > start ? space + 1 : i;
                space = -1;
                out.add(start);
            }
        }
        return out;
    }

    private static CharSequence shorten(CharSequence text, TextPaint paint, int width, int maxLines, TextUtils.TruncateAt ellipsize) {
        if (ellipsize == null || maxLines == Integer.MAX_VALUE) return text;
        String s = text.toString();
        List<Integer> lines = breaks(s, paint, width);
        if (lines.size() <= maxLines) return text;
        int from = lines.get(maxLines - 1), to = lines.get(maxLines);
        while (to > from && paint.measureText(s.substring(from, to).trim() + "…") > width) to--;
        return s.substring(0, to).trim() + "…";
    }

    @Override public int getLineCount() { return starts.size(); }
    @Override public int getLineTop(int line) { return line == 0 ? 0 : top + line * lineHeight + (line == getLineCount() ? top : 0); }
    @Override public int getLineStart(int line) { return starts.get(line); }
    @Override public int getLineBaseline(int line) { return top + line * lineHeight - ascent; }
    @Override public int getLineDescent(int line) { return descent; }

    public static final class Builder {
        private final CharSequence text;
        private final TextPaint paint;
        private final int width;
        private Alignment align = Alignment.ALIGN_NORMAL;
        private float mult = 1;
        private float add;
        private boolean pad = true;
        private int maxLines = Integer.MAX_VALUE;
        private TextUtils.TruncateAt ellipsize;

        private Builder(CharSequence text, TextPaint paint, int width) { this.text = text; this.paint = paint; this.width = width; }
        public static Builder obtain(CharSequence source, int start, int end, TextPaint paint, int width) { return new Builder(source.subSequence(start, end), paint, width); }
        public Builder setAlignment(Alignment a) { align = a; return this; }
        public Builder setLineSpacing(float spacingAdd, float spacingMult) { add = spacingAdd; mult = spacingMult; return this; }
        public Builder setIncludePad(boolean includePad) { pad = includePad; return this; }
        public Builder setMaxLines(int max) { maxLines = max; return this; }
        public Builder setEllipsize(TextUtils.TruncateAt e) { ellipsize = e; return this; }
        public Builder setEllipsizedWidth(int w) { return this; }
        public Builder setBreakStrategy(int s) { return this; }
        public Builder setHyphenationFrequency(int f) { return this; }
        public StaticLayout build() { return new StaticLayout(text, paint, width, align, mult, add, pad, maxLines, ellipsize); }
    }
}
