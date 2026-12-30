package android.text;

import android.graphics.Canvas;
import android.graphics.Path;

public abstract class Layout {
    public enum Alignment { ALIGN_NORMAL, ALIGN_OPPOSITE, ALIGN_CENTER }

    public static final int BREAK_STRATEGY_SIMPLE = 0;
    public static final int BREAK_STRATEGY_HIGH_QUALITY = 1;
    public static final int BREAK_STRATEGY_BALANCED = 2;
    public static final int DIR_LEFT_TO_RIGHT = 1;

    private final CharSequence text;
    private final TextPaint paint;
    private final int width;
    private final Alignment align;

    protected Layout(CharSequence text, TextPaint paint, int width, Alignment align, float spacingMult, float spacingAdd) {
        this.text = text;
        this.paint = paint;
        this.width = width;
        this.align = align;
    }

    public final CharSequence getText() { return text; }
    public final TextPaint getPaint() { return paint; }
    public final int getWidth() { return width; }
    public final Alignment getAlignment() { return align; }
    public int getEllipsizedWidth() { return width; }

    public abstract int getLineCount();
    public abstract int getLineTop(int line);
    public abstract int getLineStart(int line);
    public abstract int getLineBaseline(int line);
    public abstract int getLineDescent(int line);

    public final int getLineEnd(int line) { return line + 1 < getLineCount() ? getLineStart(line + 1) : text.length(); }
    public int getHeight() { return getLineTop(getLineCount()); }
    public final int getLineBottom(int line) { return getLineTop(line + 1); }
    public final int getLineAscent(int line) { return getLineTop(line) - getLineBaseline(line); }
    public float getLineWidth(int line) { return paint.measureText(line(line)); }
    public float getLineMax(int line) { return getLineWidth(line); }

    public float getLineLeft(int line) {
        float free = width - getLineWidth(line);
        return align == Alignment.ALIGN_CENTER ? free / 2 : align == Alignment.ALIGN_OPPOSITE ? free : 0;
    }

    public float getLineRight(int line) { return getLineLeft(line) + getLineWidth(line); }
    public int getLineForVertical(int vertical) { int l = 0; while (l + 1 < getLineCount() && getLineTop(l + 1) <= vertical) l++; return l; }
    public int getLineForOffset(int offset) { int l = 0; while (l + 1 < getLineCount() && getLineStart(l + 1) <= offset) l++; return l; }

    private String line(int i) { return text.subSequence(getLineStart(i), getLineEnd(i)).toString().replaceAll("\\s+$", ""); }

    public void draw(Canvas c) { draw(c, null, null, 0); }

    public void draw(Canvas c, Path highlight, android.graphics.Paint highlightPaint, int cursorOffsetVertical) {
        android.graphics.Paint.Align was = paint.getTextAlign();
        paint.setTextAlign(android.graphics.Paint.Align.LEFT);
        for (int i = 0; i < getLineCount(); i++) c.drawText(line(i), getLineLeft(i), getLineBaseline(i), paint);
        paint.setTextAlign(was);
    }

    public static float getDesiredWidth(CharSequence source, TextPaint paint) {
        float w = 0;
        for (String l : source.toString().split("\n", -1)) w = Math.max(w, paint.measureText(l));
        return w;
    }
}
