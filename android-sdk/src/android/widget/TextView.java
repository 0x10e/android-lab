package android.widget;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Canvas;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.text.Editable;
import android.text.InputFilter;
import android.text.SpannableStringBuilder;
import android.text.TextPaint;
import android.text.TextUtils;
import android.text.TextWatcher;
import android.text.method.MovementMethod;
import android.text.method.PasswordTransformationMethod;
import android.text.method.TransformationMethod;
import android.util.AttributeSet;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import com.lab.LabAttrs;
import com.lab.LabFormat;
import com.lab.LabHost;
import com.lab.LabRuntime;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

public class TextView extends View {
    public enum BufferType { NORMAL, SPANNABLE, EDITABLE }

    public interface OnEditorActionListener {
        boolean onEditorAction(TextView v, int actionId, KeyEvent event);
    }

    private CharSequence text = "";
    private SpannableStringBuilder buffer;
    private CharSequence hint;
    private CharSequence error;
    private int textColor = 0xDE000000;
    private int hintColor = 0x61000000;
    private float textSize = 14 * LabFormat.DENSITY;
    private int gravity = Gravity.TOP | Gravity.START;
    private int inputType;
    private int maxLines = Integer.MAX_VALUE;
    private int paintFlags = 1;
    private Typeface typeface = Typeface.DEFAULT;
    private TransformationMethod transformation;
    private InputFilter[] filters = new InputFilter[0];
    private List<TextWatcher> watchers;
    private OnEditorActionListener editorListener;
    private int selectionStart, selectionEnd;

    public TextView() {
        this(null, null);
    }

    public TextView(Context context) {
        this(context, null);
    }

    public TextView(Context context, AttributeSet attrs) {
        super(context, attrs);
        if (labEditable()) newBuffer("");
        LabAttrs a = LabAttrs.of(attrs);
        if (a == null) return;
        labBeginQuiet();
        if (a.color("android:textColor") != null) textColor = a.color("android:textColor");
        textSize = a.px("android:textSize", textSize);
        gravity = LabFormat.parseGravity(a.get("android:gravity"), gravity);
        inputType = LabFormat.parseInputType(a.get("android:inputType"));
        maxLines = a.integer("android:maxLines", maxLines);
        if (a.has("android:textStyle")) typeface = Typeface.defaultFromStyle((a.get("android:textStyle").contains("bold") ? 1 : 0) | (a.get("android:textStyle").contains("italic") ? 2 : 0));
        if (a.has("android:maxLength")) filters = new InputFilter[]{new InputFilter.LengthFilter(a.integer("android:maxLength", 0))};
        hint = a.get("android:hint");
        if (a.has("android:text")) setText(a.get("android:text"));
        labEndQuiet();
    }

    public TextView(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    public TextView(Context context, AttributeSet attrs, int defStyleAttr) {
        this(context, attrs);
    }

    /** True for fields, whose text is an Editable. Must not read instance state. */
    protected boolean labEditable() {
        return false;
    }

    private void newBuffer(String s) {
        if (buffer != null) buffer.labOwner(null);
        buffer = new SpannableStringBuilder(s);
        buffer.labOwner(this::replace);
        text = buffer;
    }

    /* ---------- text ---------- */

    public CharSequence getText() {
        return text;
    }

    public final void setText(CharSequence text) {
        setText(text, BufferType.NORMAL);
    }

    public void setText(CharSequence text, BufferType type) {
        String next = text == null ? "" : text.toString();
        labCheckThread();
        for (InputFilter f : filters) {
            CharSequence r = f.filter(next, 0, next.length(), new SpannableStringBuilder(), 0, 0);
            if (r != null) next = r.toString();
        }
        String old = this.text.toString();
        before(old, 0, old.length(), next.length());
        if (labEditable()) newBuffer(next);
        else this.text = next;
        selectionStart = selectionEnd = 0;
        labAttr("android:text", next);
        after(0, old.length(), next.length());
    }

    public final void setText(int resid) {
        // LabRunner only knows the strings it was given.
        setText(LabRuntime.active ? getResources().getText(resid) : LabHost.labText(resid));
    }

    public final void setText(int resid, BufferType type) {
        setText(resid);
    }

    public final void append(CharSequence text) {
        append(text, 0, text == null ? 4 : text.length());
    }

    public void append(CharSequence text, int start, int end) {
        String add = String.valueOf(text).substring(start, end);
        if (buffer != null) buffer.append(add);
        else setText(this.text + add);
    }

    public int length() {
        return text.length();
    }

    private void before(CharSequence s, int start, int count, int after) {
        if (watchers != null) for (TextWatcher w : new ArrayList<>(watchers)) w.beforeTextChanged(s, start, count, after);
    }

    private void after(int start, int before, int count) {
        if (watchers == null) return;
        for (TextWatcher w : new ArrayList<>(watchers)) w.onTextChanged(text, start, before, count);
        Editable e = buffer != null ? buffer : new SpannableStringBuilder(text);
        for (TextWatcher w : new ArrayList<>(watchers)) w.afterTextChanged(e);
    }

    /** One edit of a field: from the user, or through its Editable. */
    private void replace(int start, int before, String add) {
        labCheckThread();
        for (InputFilter f : filters) {
            CharSequence r = f.filter(add, 0, add.length(), buffer, start, start + before);
            if (r != null) add = r.toString();
        }
        if (before == 0 && add.isEmpty()) return;
        SpannableStringBuilder b = buffer;
        before(b.toString(), start, before, add.length());
        b.labRaw(start, start + before, add);
        selectionStart = selectionEnd = start + add.length();
        labAttr("android:text", b.toString());
        after(start, before, add.length());
    }

    /** The user changed the whole text; reported as one edit of the part that differs. */
    public final void labType(String next) {
        String old = text.toString();
        int s = 0;
        while (s < old.length() && s < next.length() && old.charAt(s) == next.charAt(s)) s++;
        int e = 0;
        while (e < old.length() - s && e < next.length() - s && old.charAt(old.length() - 1 - e) == next.charAt(next.length() - 1 - e)) e++;
        if (error != null) setError(null);
        if (s == old.length() && s == next.length()) return;
        replace(s, old.length() - e - s, next.substring(s, next.length() - e));
    }

    public void addTextChangedListener(TextWatcher watcher) {
        if (watchers == null) watchers = new ArrayList<>();
        watchers.add(watcher);
    }

    public void removeTextChangedListener(TextWatcher watcher) {
        if (watchers != null) watchers.remove(watcher);
    }

    public void setFilters(InputFilter[] filters) {
        if (filters == null) throw new IllegalArgumentException();
        this.filters = filters;
    }

    public InputFilter[] getFilters() { return filters; }

    @Override
    public Object labSaveState() {
        return buffer == null ? null : buffer.toString();
    }

    @Override
    public void labRestoreState(Object state) {
        if (buffer != null && state instanceof String) setText((String) state);
    }

    /* ---------- hint, error, input ---------- */

    public CharSequence getHint() { return hint; }

    public final void setHint(CharSequence hint) {
        this.hint = hint == null && !LabRuntime.active ? "" : hint;
        labAttr("android:hint", hint == null ? null : hint.toString());
    }

    public final void setHint(int resid) { setHint(getResources().getText(resid)); }
    public CharSequence getError() { return error; }

    /** Android has no attribute for this; the renderer gets android:error. */
    public void setError(CharSequence error) {
        this.error = error;
        labAttr("android:error", error == null ? null : error.toString());
    }

    public void setError(CharSequence error, Drawable icon) { setError(error); }
    public int getInputType() { return inputType; }

    public void setInputType(int type) {
        inputType = type;
        labAttr("android:inputType", LabFormat.inputType(type));
    }

    public final void setTransformationMethod(TransformationMethod method) {
        transformation = method;
        if (method instanceof PasswordTransformationMethod) labAttr("android:inputType", "textPassword");
        else labAttr("android:inputType", (inputType & 0xFFF) == 0x81 ? "textVisiblePassword" : LabFormat.inputType(inputType));
    }

    public final TransformationMethod getTransformationMethod() {
        if (transformation == null && ((inputType & 0xFFF) == 0x81 || (inputType & 0xFFF) == 0x12)) return PasswordTransformationMethod.getInstance();
        return transformation;
    }

    public final void setMovementMethod(MovementMethod movement) { }
    public void setImeOptions(int imeOptions) { }
    public int getImeOptions() { return 0; }
    public void setOnEditorActionListener(OnEditorActionListener l) { editorListener = l; }
    public void onEditorAction(int actionCode) { if (editorListener != null) editorListener.onEditorAction(this, actionCode, null); }

    protected final void labSelect(int start, int stop) {
        if (start < 0 || stop < start || stop > text.length()) throw new IndexOutOfBoundsException("setSelection (" + start + ":" + stop + ") ends beyond length " + text.length());
        selectionStart = start;
        selectionEnd = stop;
    }

    public int getSelectionStart() { return selectionStart; }
    public int getSelectionEnd() { return selectionEnd; }

    /* ---------- appearance ---------- */

    public void setTextColor(int color) {
        textColor = color;
        labAttr("android:textColor", LabFormat.color(color));
    }

    public void setTextColor(ColorStateList colors) { setTextColor(colors.getDefaultColor()); }
    public final int getCurrentTextColor() { return textColor; }
    public final ColorStateList getTextColors() { return ColorStateList.valueOf(textColor); }

    public final void setHintTextColor(int color) {
        hintColor = color;
        labAttr("android:textColorHint", LabFormat.color(color));
    }

    public final int getCurrentHintTextColor() { return hintColor; }
    public float getTextSize() { return textSize; }
    @Override public int getBaseline() { return getPaddingTop() + Math.round(textSize * 1.055f); }
    public void setTextSize(float size) { setTextSize(TypedValue.COMPLEX_UNIT_SP, size); }

    public void setTextSize(int unit, float size) {
        textSize = TypedValue.applyDimension(unit, size, getResources().getDisplayMetrics());
        labAttr("android:textSize", LabFormat.number(textSize / LabFormat.DENSITY) + "sp");
    }

    public Typeface getTypeface() { return typeface; }
    public void setTypeface(Typeface tf) { setTypeface(tf, tf == null ? Typeface.NORMAL : tf.getStyle()); }

    public void setTypeface(Typeface tf, int style) {
        typeface = Typeface.create(tf, style);
        labAttr("android:textStyle", style == Typeface.BOLD ? "bold" : style == Typeface.ITALIC ? "italic" : style == Typeface.BOLD_ITALIC ? "bold|italic" : "normal");
        String family = typeface.labFamily();
        if (tf != null) labAttr(family.matches("normal|sans|serif|monospace") ? "android:typeface" : "android:fontFamily", family);
    }

    public int getGravity() { return gravity; }

    public void setGravity(int gravity) {
        this.gravity = gravity;
        labAttr("android:gravity", LabFormat.gravity(gravity));
    }

    public int getMaxLines() { return maxLines; }
    public void setMaxLines(int maxLines) { this.maxLines = maxLines; labAttr("android:maxLines", String.valueOf(maxLines)); }
    public void setMinLines(int minLines) { labAttr("android:minLines", String.valueOf(minLines)); }
    public void setLines(int lines) { labAttr("android:lines", String.valueOf(lines)); }
    public void setSingleLine() { setSingleLine(true); }
    public void setSingleLine(boolean singleLine) { labAttr("android:singleLine", String.valueOf(singleLine)); }
    public int getLineCount() { return text.toString().split("\n", -1).length; }
    public void setAllCaps(boolean allCaps) { labAttr("android:textAllCaps", String.valueOf(allCaps)); }
    public void setEllipsize(TextUtils.TruncateAt where) { labAttr("android:ellipsize", where == null ? "none" : where.name().toLowerCase(Locale.ROOT)); }
    public void setMarqueeRepeatLimit(int marqueeLimit) { }
    public void setHorizontallyScrolling(boolean whether) { }
    public void setTextIsSelectable(boolean selectable) { }
    public void setLineSpacing(float add, float mult) { labAttr("android:lineSpacingMultiplier", LabFormat.number(mult)); }
    public void setLetterSpacing(float letterSpacing) { labAttr("android:letterSpacing", LabFormat.number(letterSpacing)); }
    public void setTextAppearance(int resId) { }
    public void setTextAppearance(Context context, int resId) { }
    public int getPaintFlags() { return paintFlags; }

    /** Underline and strike-through; the renderer gets android:paintFlags as a number. */
    public void setPaintFlags(int flags) {
        paintFlags = flags;
        labAttr("android:paintFlags", String.valueOf(flags));
    }

    private TextPaint paint;

    /** For measuring; changes to it are not shown. */
    public TextPaint getPaint() {
        if (paint == null) paint = new TextPaint(android.graphics.Paint.ANTI_ALIAS_FLAG);
        paint.setTextSize(textSize);
        paint.setTypeface(typeface);
        paint.setColor(textColor);
        return paint;
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        if (canvas.labRecording()) return;
        // Into a bitmap: simple lines without wrapping.
        TextPaint p = getPaint();
        String[] lines = text.toString().split("\n", -1);
        float line = p.getFontSpacing(), all = line * lines.length, room = getHeight() - labPadding(false);
        int v = gravity & Gravity.VERTICAL_GRAVITY_MASK, h = gravity & Gravity.HORIZONTAL_GRAVITY_MASK;
        float y = getPaddingTop() + (v == Gravity.CENTER_VERTICAL ? (room - all) / 2 : v == Gravity.BOTTOM ? room - all : 0) - p.ascent();
        for (String s : lines) {
            float w = p.measureText(s), free = getWidth() - labPadding(true) - w;
            canvas.drawText(s, getPaddingLeft() + (h == Gravity.CENTER_HORIZONTAL ? free / 2 : h == Gravity.RIGHT ? free : 0), y, p);
            y += line;
        }
    }

    public void setWidth(int pixels) { labAttr("android:width", LabFormat.dp(pixels)); }
    public void setHeight(int pixels) { labAttr("android:height", LabFormat.dp(pixels)); }

    public void setCompoundDrawablesWithIntrinsicBounds(int left, int top, int right, int bottom) {
        int[] ids = {left, top, right, bottom};
        String[] sides = {"Left", "Top", "Right", "Bottom"};
        for (int i = 0; i < 4; i++) labAttr("android:drawable" + sides[i], ids[i] == 0 ? null : LabRuntime.res.ref(ids[i]));
    }

    public void setCompoundDrawablesWithIntrinsicBounds(Drawable left, Drawable top, Drawable right, Drawable bottom) {
        Drawable[] d = {left, top, right, bottom};
        String[] sides = {"Left", "Top", "Right", "Bottom"};
        for (int i = 0; i < 4; i++) labAttr("android:drawable" + sides[i], d[i] == null ? null : d[i].labXml());
    }

    public void setCompoundDrawablePadding(int pad) { labAttr("android:drawablePadding", LabFormat.dp(pad)); }

    @Override
    protected int labWrap(boolean horizontal) {
        String shown = text.length() == 0 && hint != null ? hint.toString() : text.toString();
        int longest = 0;
        for (String line : shown.split("\n", -1)) longest = Math.max(longest, line.length());
        float content = horizontal ? longest * textSize * 0.55f : Math.min(maxLines, shown.split("\n", -1).length) * textSize * 1.33f;
        return Math.max(super.labWrap(horizontal), Math.round(content) + labPadding(horizontal));
    }
}
