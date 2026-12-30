package android.view;

import android.app.Activity;
import android.content.Context;
import android.content.ContextWrapper;
import android.content.res.ColorStateList;
import android.content.res.Resources;
import android.graphics.Canvas;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Point;
import android.graphics.Rect;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.os.Handler;
import android.os.IBinder;
import android.util.AttributeSet;
import android.util.FloatProperty;
import android.util.Property;
import android.view.animation.Animation;
import android.view.animation.Transformation;
import com.lab.LabAttrs;
import com.lab.LabFormat;
import com.lab.LabFrames;
import com.lab.LabMenu;
import com.lab.LabPen;
import com.lab.LabRuntime;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

public class View implements Drawable.Callback {
    public static final int NO_ID = -1;
    public static final int VISIBLE = 0;
    public static final int INVISIBLE = 4;
    public static final int GONE = 8;
    public static final int TEXT_ALIGNMENT_INHERIT = 0;
    public static final int TEXT_ALIGNMENT_GRAVITY = 1;
    public static final int TEXT_ALIGNMENT_TEXT_START = 2;
    public static final int TEXT_ALIGNMENT_TEXT_END = 3;
    public static final int TEXT_ALIGNMENT_CENTER = 4;
    public static final int TEXT_ALIGNMENT_VIEW_START = 5;
    public static final int TEXT_ALIGNMENT_VIEW_END = 6;
    public static final int FOCUS_UP = 33;
    public static final int FOCUS_DOWN = 130;
    public static final int FOCUS_LEFT = 17;
    public static final int FOCUS_RIGHT = 66;
    public static final int LAYOUT_DIRECTION_LTR = 0;
    public static final int LAYOUT_DIRECTION_RTL = 1;
    public static final int SYSTEM_UI_FLAG_FULLSCREEN = 4;
    public static final int SYSTEM_UI_FLAG_HIDE_NAVIGATION = 2;
    public static final int SYSTEM_UI_FLAG_IMMERSIVE_STICKY = 4096;
    public static final int SYSTEM_UI_FLAG_LAYOUT_STABLE = 256;
    public static final int SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN = 1024;
    public static final int SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION = 512;
    public static final int SYSTEM_UI_FLAG_LIGHT_STATUS_BAR = 8192;

    public static final int LAYER_TYPE_NONE = 0;
    public static final int LAYER_TYPE_SOFTWARE = 1;
    public static final int LAYER_TYPE_HARDWARE = 2;
    public static final int OVER_SCROLL_ALWAYS = 0;
    public static final int OVER_SCROLL_NEVER = 2;

    private interface Read { float of(View v); }
    private interface Write { void to(View v, float value); }

    private static Property<View, Float> property(String name, Read read, Write write) {
        return new FloatProperty<View>(name) {
            @Override public void setValue(View v, float value) { write.to(v, value); }
            @Override public Float get(View v) { return read.of(v); }
        };
    }

    public static final Property<View, Float> ALPHA = property("alpha", View::getAlpha, View::setAlpha);
    public static final Property<View, Float> TRANSLATION_X = property("translationX", View::getTranslationX, View::setTranslationX);
    public static final Property<View, Float> TRANSLATION_Y = property("translationY", View::getTranslationY, View::setTranslationY);
    public static final Property<View, Float> TRANSLATION_Z = property("translationZ", View::getTranslationZ, View::setTranslationZ);
    public static final Property<View, Float> X = property("x", View::getX, View::setX);
    public static final Property<View, Float> Y = property("y", View::getY, View::setY);
    public static final Property<View, Float> Z = property("z", View::getZ, View::setZ);
    public static final Property<View, Float> ROTATION = property("rotation", View::getRotation, View::setRotation);
    public static final Property<View, Float> ROTATION_X = property("rotationX", View::getRotationX, View::setRotationX);
    public static final Property<View, Float> ROTATION_Y = property("rotationY", View::getRotationY, View::setRotationY);
    public static final Property<View, Float> SCALE_X = property("scaleX", View::getScaleX, View::setScaleX);
    public static final Property<View, Float> SCALE_Y = property("scaleY", View::getScaleY, View::setScaleY);

    private static final AtomicInteger KEYS = new AtomicInteger();
    private static final AtomicInteger GENERATED = new AtomicInteger(1);

    private final int labKey = KEYS.incrementAndGet();
    private final Context context;
    private final Map<String, String> labAttrs = Collections.synchronizedMap(new LinkedHashMap<>());
    private String labTag;
    /** False for the view of a fragment, which keeps its own state. */
    public boolean labSaveFromParent = true;
    private int labQuiet;
    private int labChanges;
    private int id = NO_ID;
    private String idName = "";
    private int visibility = VISIBLE;
    private boolean enabled = true;
    private boolean clickable;
    private boolean longClickable;
    private boolean selected;
    private boolean activated;
    private boolean focused;
    private boolean focusable;
    private boolean attached;
    private int paddingLeft, paddingTop, paddingRight, paddingBottom;
    private int minWidth, minHeight;
    private float alpha = 1f, rotation, rotationX, rotationY, scaleX = 1f, scaleY = 1f;
    private float translationX, translationY, translationZ, elevation;
    private int scrollX, scrollY;
    private float pivotX = Float.NaN, pivotY = Float.NaN;
    /** Place in the parent as the phone laid it out, in pixels; layout() moves the view away from it. */
    private int boxLeft, boxTop, boxWidth, boxHeight, shiftX, shiftY;
    private boolean laid;
    private int measuredWidth = -1, measuredHeight = -1;
    private boolean forcedWidth, forcedHeight;
    private volatile boolean dirty = true;
    private String drawing, back;
    private int drawnWidth, drawnHeight;
    private boolean willNotDraw = this instanceof ViewGroup;
    private boolean inWindow;
    private boolean pressed, longDone;
    private final Runnable longPress = () -> { longDone = true; if (!performLongClick()) longDone = false; };
    private Animation animation;
    private Map<String, Object> animating;
    private int animationWaits;
    private LabFrames.Frame animationFrame;
    private ViewPropertyAnimator animator;
    private List<OnLayoutChangeListener> layoutListeners;
    private List<OnAttachStateChangeListener> attachListeners;
    private Drawable background;
    private CharSequence contentDescription;
    private Object tag;
    private Map<Integer, Object> tags;
    private ViewParent parent;
    private ViewGroup.LayoutParams layoutParams;
    private Map<String, String> labParamsBase = new LinkedHashMap<>();
    private OnClickListener onClickListener;
    private OnLongClickListener onLongClickListener;
    private OnTouchListener onTouchListener;
    private OnFocusChangeListener onFocusChangeListener;
    private OnCreateContextMenuListener onCreateContextMenuListener;

    public interface OnClickListener {
        void onClick(View v);
    }

    public interface OnLongClickListener {
        boolean onLongClick(View v);
    }

    public interface OnTouchListener {
        boolean onTouch(View v, MotionEvent event);
    }

    public interface OnFocusChangeListener {
        void onFocusChange(View v, boolean hasFocus);
    }

    public interface OnKeyListener {
        boolean onKey(View v, int keyCode, KeyEvent event);
    }

    public interface OnCreateContextMenuListener {
        void onCreateContextMenu(ContextMenu menu, View v, ContextMenu.ContextMenuInfo menuInfo);
    }

    public interface OnLayoutChangeListener {
        void onLayoutChange(View v, int left, int top, int right, int bottom, int oldLeft, int oldTop, int oldRight, int oldBottom);
    }

    public interface OnAttachStateChangeListener {
        void onViewAttachedToWindow(View v);
        void onViewDetachedFromWindow(View v);
    }

    public static class MeasureSpec {
        private static final int MASK = 3 << 30;
        public static final int UNSPECIFIED = 0;
        public static final int EXACTLY = 1 << 30;
        public static final int AT_MOST = 2 << 30;

        public static int makeMeasureSpec(int size, int mode) { return (size & ~MASK) | (mode & MASK); }
        public static int getMode(int measureSpec) { return measureSpec & MASK; }
        public static int getSize(int measureSpec) { return measureSpec & ~MASK; }
    }

    public View() {
        this(null, null);
    }

    public View(Context context) {
        this(context, null);
    }

    public View(Context context, AttributeSet attrs) {
        this.context = context;
        LabAttrs a = LabAttrs.of(attrs);
        if (a == null) return;
        labAttrs.putAll(a.map);
        labQuiet++;
        labInit(a);
        labQuiet--;
    }

    public View(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    public View(Context context, AttributeSet attrs, int defStyleAttr) {
        this(context, attrs);
    }

    private void labInit(LabAttrs a) {
        if (a.has("android:id")) {
            String ref = a.get("android:id");
            idName = ref.substring(ref.lastIndexOf('/') + 1);
            id = LabRuntime.res.idOf(ref, NO_ID);
        }
        if (a.has("android:visibility")) visibility = a.get("android:visibility").equals("gone") ? GONE : a.get("android:visibility").equals("invisible") ? INVISIBLE : VISIBLE;
        enabled = a.bool("android:enabled", true);
        clickable = a.bool("android:clickable", false);
        longClickable = a.bool("android:longClickable", false);
        focusable = a.bool("android:focusable", false);
        selected = a.bool("android:selected", false);
        float all = a.px("android:padding", 0);
        float h = a.px("android:paddingHorizontal", all);
        float v = a.px("android:paddingVertical", all);
        paddingLeft = Math.round(a.px("android:paddingStart", a.px("android:paddingLeft", h)));
        paddingRight = Math.round(a.px("android:paddingEnd", a.px("android:paddingRight", h)));
        paddingTop = Math.round(a.px("android:paddingTop", v));
        paddingBottom = Math.round(a.px("android:paddingBottom", v));
        minWidth = Math.round(a.px("android:minWidth", 0));
        minHeight = Math.round(a.px("android:minHeight", 0));
        alpha = a.number("android:alpha", 1f);
        rotation = a.number("android:rotation", 0f);
        rotationX = a.number("android:rotationX", 0f);
        rotationY = a.number("android:rotationY", 0f);
        scaleX = a.number("android:scaleX", 1f);
        scaleY = a.number("android:scaleY", 1f);
        translationX = a.px("android:translationX", 0f);
        translationY = a.px("android:translationY", 0f);
        translationZ = a.px("android:translationZ", 0f);
        elevation = a.px("android:elevation", 0f);
        if (a.has("android:transformPivotX")) pivotX = a.px("android:transformPivotX", 0f);
        if (a.has("android:transformPivotY")) pivotY = a.px("android:transformPivotY", 0f);
        contentDescription = a.get("android:contentDescription");
        tag = a.get("android:tag");
        background = Drawable.labParse(a.get("android:background"));
        if (background != null) {
            background.setCallback(this);
            if (background.labXml() == null) labAttr("android:background", null);
            android.graphics.Rect inner = new android.graphics.Rect();
            if (a.get("android:padding") == null && (paddingLeft | paddingTop | paddingRight | paddingBottom) == 0 && background.getPadding(inner)) setPadding(inner.left, inner.top, inner.right, inner.bottom);
        }
        if (a.has("android:onClick")) setOnClickListener(new XmlClick(a.get("android:onClick")));
    }

    /** android:onClick="method": looked up on the activity when it is tapped. */
    private final class XmlClick implements OnClickListener {
        private final String name;

        XmlClick(String name) {
            this.name = name;
        }

        @Override
        public void onClick(View v) {
            Context c = getContext();
            while (c instanceof ContextWrapper) {
                Method m = null;
                for (Class<?> k = c.getClass(); k != null && m == null; k = k.getSuperclass()) {
                    try {
                        m = k.getDeclaredMethod(name, View.class);
                    } catch (NoSuchMethodException ignored) {
                        // Declared higher up or not at all.
                    }
                }
                if (m != null && Modifier.isPublic(m.getModifiers())) {
                    try {
                        m.setAccessible(true);
                        m.invoke(c, v);
                        return;
                    } catch (InvocationTargetException e) {
                        throw new IllegalStateException("Could not execute method for android:onClick", e.getCause());
                    } catch (IllegalAccessException e) {
                        throw new IllegalStateException("Could not execute non-public method for android:onClick", e);
                    }
                }
                c = ((ContextWrapper) c).getBaseContext();
            }
            throw new IllegalStateException("Could not find method " + name + "(View) in a parent or ancestor Context for android:onClick attribute defined on view "
                + View.this.getClass() + (idName.isEmpty() ? "" : " with id '" + idName + "'") + " (public void " + name + "(View view) olmalı)");
        }
    }

    /* ---------- runtime plumbing (lab*) ---------- */

    public final int labKey() {
        return labKey;
    }

    /** Records a runtime change in XML notation; null removes the attribute. */
    protected final void labAttr(String key, String value) {
        if (labQuiet > 0) return;
        labCheckThread();
        labPut(key, value);
    }

    /** For helper classes that are not views themselves. */
    public final void labMark(String key, String value) {
        labAttr(key, value);
    }

    /** Same, for the few setters Android allows from any thread. */
    protected final void labPut(String key, String value) {
        if (labQuiet > 0) return;
        labChanges++;
        dirty = true;
        if (value == null) labAttrs.remove(key);
        else labAttrs.put(key, value);
        LabRuntime.wake();
    }

    protected final void labBeginQuiet() {
        labQuiet++;
    }

    protected final void labEndQuiet() {
        labQuiet--;
    }

    protected final void labCheckThread() {
        if (!LabRuntime.active || Thread.currentThread() == LabRuntime.uiThread) return;
        View root = this;
        while (root.parent instanceof View) root = (View) root.parent;
        if (root.attached) throw new CalledFromWrongThreadException("Only the original thread that created a view hierarchy can touch its views. Expected: main Calling: " + Thread.currentThread().getName());
    }

    private static final class CalledFromWrongThreadException extends RuntimeException {
        CalledFromWrongThreadException(String message) {
            super(message);
        }
    }

    public final void labSetAttached() {
        attached = true;
    }

    public final int labChanges() {
        return labChanges;
    }

    public final void labSetTag(String t) {
        labTag = t;
    }

    public final String labTag() {
        if (labTag != null) return labTag;
        Class<?> c = getClass();
        while (c.isAnonymousClass()) c = c.getSuperclass();
        return c.getSimpleName();
    }

    /** All attributes for the renderer, including the current layout parameters. */
    public final Map<String, String> labSnapshot() {
        if (layoutParams != null) {
            Map<String, String> now = new LinkedHashMap<>();
            layoutParams.labWrite(now);
            if (!now.equals(labParamsBase)) {
                for (Map.Entry<String, String> e : now.entrySet()) {
                    String k = e.getKey();
                    if (e.getValue().equals(labParamsBase.get(k))) continue;
                    if (k.startsWith("android:layout_margin")) {
                        for (String s : new String[]{"", "Start", "End", "Horizontal", "Vertical"}) labAttrs.remove("android:layout_margin" + s);
                        for (String s : new String[]{"Left", "Top", "Right", "Bottom"}) labAttrs.put("android:layout_margin" + s, now.getOrDefault("android:layout_margin" + s, "0dp"));
                    } else {
                        labAttrs.put(k, e.getValue());
                    }
                }
                for (String k : labParamsBase.keySet()) {
                    if (now.containsKey(k)) continue;
                    if (k.startsWith("android:layout_margin")) {
                        for (String s : new String[]{"", "Start", "End", "Horizontal", "Vertical"}) labAttrs.remove("android:layout_margin" + s);
                    }
                    labAttrs.remove(k);
                }
                labParamsBase = now;
            }
        }
        synchronized (labAttrs) {
            return new LinkedHashMap<>(labAttrs);
        }
    }

    /** Parameters that came from XML; only later changes are written back. */
    public final void labInflatedParams(ViewGroup.LayoutParams lp) {
        layoutParams = lp;
        labParamsBase = new LinkedHashMap<>();
        lp.labWrite(labParamsBase);
    }

    public final void labFinishInflate() {
        onFinishInflate();
    }

    protected void onFinishInflate() {
    }

    public final void labSetParent(ViewParent p) {
        parent = p;
    }

    /** More fields for the screen: tabs, menu entries, pages ... */
    public void labExtra(Map<String, Object> out) {
    }

    /** An event only this kind of view understands; false when it does not. */
    public boolean labEvent(String type, Map<String, Object> e) {
        return false;
    }

    /** One layout pass; true when a callback ran that may have changed the tree. */
    public boolean labLayout() {
        return false;
    }

    public boolean labTouchable() {
        return onTouchListener != null;
    }

    public boolean labLongClickable() {
        return onLongClickListener != null || onCreateContextMenuListener != null;
    }

    /** Sends a tap to the touch listener; true when it was consumed. */
    public final boolean labTouch() {
        if (!labWantsTouch()) return false;
        long t = android.os.SystemClock.uptimeMillis();
        float x = getWidth() / 2f, y = getHeight() / 2f;
        if (!dispatchTouchEvent(MotionEvent.obtain(t, t, MotionEvent.ACTION_DOWN, x, y, 0))) return false;
        dispatchTouchEvent(MotionEvent.obtain(t, t + 50, MotionEvent.ACTION_UP, x, y, 0));
        return true;
    }

    /** The finger itself matters to this view, not only the tap. */
    public final boolean labWantsTouch() {
        return onTouchListener != null || LabRuntime.overrides(getClass(), "onTouchEvent") || LabRuntime.overrides(getClass(), "dispatchTouchEvent") || LabRuntime.overrides(getClass(), "onInterceptTouchEvent");
    }

    /* ---------- place and size, as measured by the phone on the screen ---------- */

    /** The new place in the parent; the old one, or null when nothing has changed. */
    public final int[] labPlace(int l, int t, int w, int h) {
        if (laid && boxLeft == l && boxTop == t && boxWidth == w && boxHeight == h) return null;
        int[] old = {boxLeft, boxTop, boxWidth, boxHeight, laid ? 1 : 0};
        boxLeft = l;
        boxTop = t;
        boxWidth = w;
        boxHeight = h;
        laid = true;
        if (!LabRuntime.overrides(getClass(), "onMeasure")) {
            measuredWidth = w;
            measuredHeight = h;
        }
        return old;
    }

    /** Runs the callbacks of a layout pass. */
    public final void labPlaced(int[] old) {
        if (old[4] == 0 || old[2] != boxWidth || old[3] != boxHeight) {
            dirty = true;
            onSizeChanged(boxWidth, boxHeight, old[2], old[3]);
        }
        onLayout(true, getLeft(), getTop(), getRight(), getBottom());
        if (layoutListeners != null)
            for (OnLayoutChangeListener l : new ArrayList<>(layoutListeners)) l.onLayoutChange(this, getLeft(), getTop(), getRight(), getBottom(), old[0], old[1], old[0] + old[2], old[1] + old[3]);
    }

    private static int spec(int want, int room, int now) {
        if (want > 0) return MeasureSpec.makeMeasureSpec(want, MeasureSpec.EXACTLY);
        if (want == 0) return MeasureSpec.makeMeasureSpec(now, MeasureSpec.EXACTLY);
        return MeasureSpec.makeMeasureSpec(room, want == ViewGroup.LayoutParams.MATCH_PARENT ? MeasureSpec.EXACTLY : MeasureSpec.AT_MOST);
    }

    /** The most a view may take: the inside of the nearest parent with a size of its own. */
    private int room(boolean horizontal) {
        int margins = 0;
        if (layoutParams instanceof ViewGroup.MarginLayoutParams) {
            ViewGroup.MarginLayoutParams m = (ViewGroup.MarginLayoutParams) layoutParams;
            margins = horizontal ? m.leftMargin + m.rightMargin : m.topMargin + m.bottomMargin;
        }
        if (!(parent instanceof View)) return Math.max(0, (horizontal == LabRuntime.landscape ? LabFormat.SCREEN_H : LabFormat.SCREEN_W) - margins);
        View p = (View) parent;
        int own = p.layoutParams == null ? ViewGroup.LayoutParams.MATCH_PARENT : horizontal ? p.layoutParams.width : p.layoutParams.height;
        int size = own > 0 ? own : own != ViewGroup.LayoutParams.WRAP_CONTENT && p.laid ? (horizontal ? p.boxWidth : p.boxHeight) : p.room(horizontal);
        return Math.max(0, size - p.labPadding(horizontal) - margins);
    }

    /** Asks onMeasure() of a view of the app how large it wants to be. */
    public final void labMeasure() {
        if (!LabRuntime.overrides(getClass(), "onMeasure") || visibility == GONE) return;
        int w = layoutParams == null ? ViewGroup.LayoutParams.WRAP_CONTENT : layoutParams.width, h = layoutParams == null ? ViewGroup.LayoutParams.WRAP_CONTENT : layoutParams.height;
        int ws = spec(w, laid && !forcedWidth && w < 0 && w != ViewGroup.LayoutParams.WRAP_CONTENT ? boxWidth : room(true), boxWidth);
        int hs = spec(h, laid && !forcedHeight && h < 0 && h != ViewGroup.LayoutParams.WRAP_CONTENT ? boxHeight : room(false), boxHeight);
        measure(ws, hs);
        forcedWidth = MeasureSpec.getMode(ws) != MeasureSpec.EXACTLY || measuredWidth != MeasureSpec.getSize(ws);
        forcedHeight = MeasureSpec.getMode(hs) != MeasureSpec.EXACTLY || measuredHeight != MeasureSpec.getSize(hs);
        String v = (forcedWidth ? LabFormat.dp(measuredWidth) : "") + "," + (forcedHeight ? LabFormat.dp(measuredHeight) : "");
        if (v.equals(",")) labAttrs.remove("lab:measured");
        else labAttrs.put("lab:measured", v);
    }

    public final void measure(int widthMeasureSpec, int heightMeasureSpec) {
        measuredWidth = measuredHeight = -1;
        onMeasure(widthMeasureSpec, heightMeasureSpec);
        if (measuredWidth < 0) throw new IllegalStateException("View with id " + id + ": " + getClass().getName() + "#onMeasure() did not set the measured dimension by calling setMeasuredDimension()");
    }

    protected void onMeasure(int widthMeasureSpec, int heightMeasureSpec) {
        if (LabInflaterBase.plain(this)) {
            setMeasuredDimension(getDefaultSize(getSuggestedMinimumWidth(), widthMeasureSpec), getDefaultSize(getSuggestedMinimumHeight(), heightMeasureSpec));
            return;
        }
        setMeasuredDimension(resolveSize(laid && !forcedWidth ? boxWidth : labWrap(true), widthMeasureSpec), resolveSize(laid && !forcedHeight ? boxHeight : labWrap(false), heightMeasureSpec));
    }

    /** Knows whether onMeasure() of the framework has content to measure. */
    private static final class LabInflaterBase {
        static boolean plain(View v) {
            Class<?> c = v.getClass();
            while (!LabRuntime.isFramework(c)) c = c.getSuperclass();
            return c == View.class;
        }
    }

    protected final void setMeasuredDimension(int measuredWidth, int measuredHeight) { this.measuredWidth = Math.max(0, measuredWidth) & MEASURED_SIZE_MASK; this.measuredHeight = Math.max(0, measuredHeight) & MEASURED_SIZE_MASK; }

    public static final int MEASURED_SIZE_MASK = 0x00ffffff, MEASURED_STATE_MASK = 0xff000000, MEASURED_HEIGHT_STATE_SHIFT = 16, MEASURED_STATE_TOO_SMALL = 0x01000000;
    /** Where the text stands, from the top; -1 without text. */
    public int getBaseline() { return -1; }
    public final int getMeasuredWidthAndState() { return measuredWidth; }
    public final int getMeasuredHeightAndState() { return measuredHeight; }
    public final int getMeasuredState() { return 0; }
    public static int combineMeasuredStates(int curState, int newState) { return curState | newState; }

    public static int getDefaultSize(int size, int measureSpec) { return MeasureSpec.getMode(measureSpec) == MeasureSpec.UNSPECIFIED ? size : MeasureSpec.getSize(measureSpec); }

    public static int resolveSize(int size, int measureSpec) {
        int mode = MeasureSpec.getMode(measureSpec), room = MeasureSpec.getSize(measureSpec);
        return mode == MeasureSpec.EXACTLY ? room : mode == MeasureSpec.AT_MOST ? Math.min(size, room) : size;
    }

    public static int resolveSizeAndState(int size, int measureSpec, int childMeasuredState) { return resolveSize(size, measureSpec); }
    protected int getSuggestedMinimumWidth() { return background == null ? minWidth : Math.max(minWidth, background.getMinimumWidth()); }
    protected int getSuggestedMinimumHeight() { return background == null ? minHeight : Math.max(minHeight, background.getMinimumHeight()); }

    protected void onSizeChanged(int w, int h, int oldw, int oldh) { }
    protected void onLayout(boolean changed, int left, int top, int right, int bottom) { }

    /** Moves the view; the next change of its layout parameters does not move it back. */
    public void layout(int l, int t, int r, int b) {
        labMoveTo(l, t);
        int w = r - l, h = b - t;
        if (w == getWidth() && h == getHeight()) return;
        forcedWidth = forcedHeight = true;
        labAttr("lab:measured", LabFormat.dp(w) + "," + LabFormat.dp(h));
    }

    private void labMoveTo(int l, int t) {
        if (l == getLeft() && t == getTop()) return;
        shiftX = l - boxLeft;
        shiftY = t - boxTop;
        labAttr("lab:shift", shiftX == 0 && shiftY == 0 ? null : LabFormat.dp(shiftX) + "," + LabFormat.dp(shiftY));
    }

    public void offsetLeftAndRight(int offset) { labMoveTo(getLeft() + offset, getTop()); }
    public void offsetTopAndBottom(int offset) { labMoveTo(getLeft(), getTop() + offset); }

    /* ---------- drawing ---------- */

    protected void onDraw(Canvas canvas) {
        if (!(this instanceof ViewGroup)) canvas.labContent();
    }

    /** Draws the children: the phone does it, or they are drawn one after another into a bitmap. */
    protected void dispatchDraw(Canvas canvas) {
        canvas.labContent();
        if (canvas.labRecording() || !(this instanceof ViewGroup)) return;
        for (View c : ((ViewGroup) this).labShownChildren()) {
            if (c.visibility != VISIBLE) continue;
            int n = canvas.save();
            canvas.translate(c.getX(), c.getY());
            canvas.concat(c.labOwnMatrix());
            if (c.alpha < 1) canvas.saveLayerAlpha(0, 0, c.getWidth(), c.getHeight(), Math.round(c.alpha * 255));
            c.draw(canvas);
            canvas.restoreToCount(n);
        }
    }

    public void draw(Canvas canvas) {
        if (background != null && !canvas.labRecording()) {
            background.setBounds(0, 0, getWidth(), getHeight());
            background.draw(canvas);
        }
        if (!willNotDraw || background != null) onDraw(canvas);
        dispatchDraw(canvas);
    }

    /** What the class of the app draws itself, or null. */
    protected String labDrawing(int w, int h) {
        boolean all = LabRuntime.overrides(getClass(), "draw") || LabRuntime.overrides(getClass(), "dispatchDraw");
        if (!all && (!LabRuntime.overrides(getClass(), "onDraw") || willNotDraw && background == null)) return null;
        LabPen pen = new LabPen();
        Canvas c = Canvas.labRecord(pen, w, h);
        if (scrollX != 0 || scrollY != 0) c.translate(-scrollX, -scrollY);
        draw(c);
        return pen.json(w, h);
    }

    /** Draws again when something has changed: [own drawing, background] as JSON or null. */
    public final String[] labDraw() {
        int w = getWidth(), h = getHeight();
        if (w <= 0 || h <= 0) return new String[2];
        if (dirty || w != drawnWidth || h != drawnHeight || drawing != null && this instanceof SurfaceView) {
            // onDraw() may ask for the next picture itself.
            dirty = false;
            drawnWidth = w;
            drawnHeight = h;
            back = null;
            if (background != null && background.labXml() == null) {
                LabPen pen = new LabPen();
                background.setBounds(0, 0, w, h);
                background.draw(Canvas.labRecord(pen, w, h));
                back = pen.json(w, h);
            }
            drawing = labDrawing(w, h);
        } else if (this instanceof SurfaceView) {
            drawing = labDrawing(w, h);
        }
        return new String[]{drawing, back};
    }

    /** Matrix and alpha of the running animation, or null. */
    public final Map<String, Object> labAnimating() { return animating; }

    private Matrix labOwnMatrix() {
        Matrix m = new Matrix();
        float px = getPivotX(), py = getPivotY();
        m.setScale(scaleX, scaleY, px, py);
        m.postRotate(rotation, px, py);
        return m;
    }

    public Matrix getMatrix() {
        Matrix m = labOwnMatrix();
        m.postTranslate(translationX, translationY);
        return m;
    }

    public void setWillNotDraw(boolean willNotDraw) { this.willNotDraw = willNotDraw; invalidate(); }
    public boolean willNotDraw() { return willNotDraw; }
    public void setLayerType(int layerType, Paint paint) { }
    public void setLayerPaint(Paint paint) { }
    public int getLayerType() { return LAYER_TYPE_NONE; }
    public boolean isInEditMode() { return false; }
    public boolean isHardwareAccelerated() { return true; }
    public void setDrawingCacheEnabled(boolean enabled) { }
    public void buildDrawingCache() { }
    public void destroyDrawingCache() { }

    public android.graphics.Bitmap getDrawingCache() {
        if (getWidth() <= 0 || getHeight() <= 0) return null;
        android.graphics.Bitmap b = android.graphics.Bitmap.createBitmap(getWidth(), getHeight(), android.graphics.Bitmap.Config.ARGB_8888);
        draw(new Canvas(b));
        return b;
    }

    @Override public void invalidateDrawable(Drawable who) { if (who == background) setBackground(who); else invalidate(); }
    @Override public void scheduleDrawable(Drawable who, Runnable what, long when) { LabRuntime.handler().postDelayed(what, Math.max(0, when - android.os.SystemClock.uptimeMillis())); }
    @Override public void unscheduleDrawable(Drawable who, Runnable what) { LabRuntime.handler().removeCallbacks(what); }

    /* ---------- window ---------- */

    /** The surface of a SurfaceView; true when a callback ran. */
    public boolean labSurface(boolean visible) { return false; }

    /** Tells this view and its children that they are on the screen, or not any more. */
    public boolean labWindow(boolean on, boolean visible) {
        boolean ran = false;
        if (on != inWindow) {
            inWindow = on;
            if (on) onAttachedToWindow(); else onDetachedFromWindow();
            ran = LabRuntime.overrides(getClass(), on ? "onAttachedToWindow" : "onDetachedFromWindow");
            if (attachListeners != null)
                for (OnAttachStateChangeListener l : new ArrayList<>(attachListeners)) {
                    ran = true;
                    if (on) l.onViewAttachedToWindow(this); else l.onViewDetachedFromWindow(this);
                }
        }
        return labSurface(on && visible && visibility == VISIBLE) | ran;
    }

    protected boolean verifyDrawable(Drawable who) { return who == background; }
    protected void drawableStateChanged() { }
    public void refreshDrawableState() { drawableStateChanged(); }
    public void jumpDrawablesToCurrentState() { }
    public void unscheduleDrawable(Drawable who) { }
    protected void onVisibilityChanged(View changedView, int visibility) { }
    public boolean isLayoutRequested() { return !laid; }
    public void setOutlineProvider(ViewOutlineProvider provider) { outlineProvider = provider; }
    public ViewOutlineProvider getOutlineProvider() { return outlineProvider; }
    public void invalidateOutline() { }

    private ViewOutlineProvider outlineProvider = ViewOutlineProvider.BACKGROUND;

    /** Base class of the state a view class keeps while the screen is turned. */
    public static class BaseSavedState extends AbsSavedState {
        public BaseSavedState(android.os.Parcel source) { super(source); }
        public BaseSavedState(android.os.Parcel source, ClassLoader loader) { super(source, loader); }
        public BaseSavedState(android.os.Parcelable superState) { super(superState); }
    }

    protected android.os.Parcelable onSaveInstanceState() { return AbsSavedState.EMPTY_STATE; }
    protected void onRestoreInstanceState(android.os.Parcelable state) { }
    public final android.os.Parcelable labOwnState() { return onSaveInstanceState(); }
    public final void labOwnState(android.os.Parcelable state) { onRestoreInstanceState(state); }

    protected void onAttachedToWindow() { }
    protected void onDetachedFromWindow() { }
    public void addOnAttachStateChangeListener(OnAttachStateChangeListener l) { if (attachListeners == null) attachListeners = new ArrayList<>(); attachListeners.add(l); }
    public void removeOnAttachStateChangeListener(OnAttachStateChangeListener l) { if (attachListeners != null) attachListeners.remove(l); }
    public void addOnLayoutChangeListener(OnLayoutChangeListener l) { if (layoutListeners == null) layoutListeners = new ArrayList<>(); layoutListeners.add(l); }
    public void removeOnLayoutChangeListener(OnLayoutChangeListener l) { if (layoutListeners != null) layoutListeners.remove(l); }

    public ViewTreeObserver getViewTreeObserver() {
        Activity a = LabRuntime.activityOf(getContext());
        return ViewTreeObserver.of(a != null ? a : LabRuntime.topActivity());
    }

    public Display getDisplay() { return new Display(); }

    /** View state kept over recreate(), or null. */
    public Object labSaveState() {
        return null;
    }

    public void labRestoreState(Object state) {
    }

    /** Preferred size in pixels when nothing else decides it. */
    protected int labWrap(boolean horizontal) {
        return Math.max(horizontal ? minWidth : minHeight, labPadding(horizontal));
    }

    protected final int labPadding(boolean horizontal) {
        return horizontal ? paddingLeft + paddingRight : paddingTop + paddingBottom;
    }

    private int labSize(boolean horizontal) {
        int screen = horizontal == LabRuntime.landscape ? LabFormat.SCREEN_H : LabFormat.SCREEN_W;
        if (visibility == GONE) return 0;
        int want = layoutParams == null ? ViewGroup.LayoutParams.WRAP_CONTENT : horizontal ? layoutParams.width : layoutParams.height;
        if (want > 0) return want;
        if (want == ViewGroup.LayoutParams.WRAP_CONTENT) return labWrap(horizontal);
        if (!(parent instanceof View)) return screen;
        return Math.max(0, ((View) parent).labSize(horizontal) - ((View) parent).labPadding(horizontal));
    }

    /* ---------- identity and tree ---------- */

    public final Context getContext() {
        return context != null ? context : LabRuntime.topActivity();
    }

    public Resources getResources() {
        return Resources.getSystem();
    }

    public int getId() {
        return id;
    }

    public void setId(int id) {
        this.id = id;
        if (!LabRuntime.active) return;
        idName = LabRuntime.res.idName(id);
        labAttr("android:id", idName.isEmpty() ? null : "@id/" + idName);
    }

    public String getIdName() {
        return idName;
    }

    public void setIdName(String idName) {
        this.idName = idName;
    }

    public static int generateViewId() {
        return GENERATED.getAndIncrement();
    }

    @SuppressWarnings("unchecked")
    public final <T extends View> T findViewById(int id) {
        return id == NO_ID ? null : (T) labFind(id);
    }

    public final <T extends View> T requireViewById(int id) {
        T v = findViewById(id);
        if (v == null) throw new IllegalArgumentException("ID does not reference a View inside this View");
        return v;
    }

    protected View labFind(int id) {
        return this.id == id ? this : null;
    }

    @SuppressWarnings("unchecked")
    public final <T extends View> T findViewWithTag(Object tag) {
        return tag == null ? null : (T) labFindTag(tag);
    }

    protected View labFindTag(Object t) {
        return t.equals(tag) ? this : null;
    }

    public final ViewParent getParent() {
        return parent;
    }

    public View getRootView() {
        View v = this;
        while (v.parent instanceof View) v = (View) v.parent;
        return v;
    }

    public boolean isAttachedToWindow() {
        return getRootView().attached;
    }

    public ViewGroup.LayoutParams getLayoutParams() {
        return layoutParams;
    }

    public void setLayoutParams(ViewGroup.LayoutParams params) {
        if (params == null) throw new NullPointerException("Layout parameters cannot be null");
        labCheckThread();
        layoutParams = params;
    }

    public Object getTag() {
        return tag;
    }

    public void setTag(Object tag) {
        this.tag = tag;
    }

    public Object getTag(int key) {
        return tags == null ? null : tags.get(key);
    }

    public void setTag(int key, Object tag) {
        if (tags == null) tags = new HashMap<>();
        tags.put(key, tag);
    }

    /* ---------- state ---------- */

    public int getVisibility() {
        return visibility;
    }

    public void setVisibility(int visibility) {
        this.visibility = visibility;
        labAttr("android:visibility", visibility == GONE ? "gone" : visibility == INVISIBLE ? "invisible" : "visible");
    }

    public boolean isShown() {
        for (View v = this; v != null; v = v.parent instanceof View ? (View) v.parent : null) if (v.visibility != VISIBLE) return false;
        return true;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
        labAttr("android:enabled", String.valueOf(enabled));
    }

    public boolean isClickable() {
        return clickable;
    }

    public void setClickable(boolean clickable) {
        this.clickable = clickable;
        labAttr("android:clickable", String.valueOf(clickable));
    }

    public boolean isLongClickable() {
        return longClickable;
    }

    public void setLongClickable(boolean longClickable) {
        this.longClickable = longClickable;
    }

    /** Default for buttons and fields, which take taps without a listener. */
    protected final void labClickableByDefault() {
        clickable = true;
        focusable = true;
    }

    public boolean isSelected() {
        return selected;
    }

    public void setSelected(boolean selected) {
        this.selected = selected;
        labAttr("android:selected", String.valueOf(selected));
    }

    public boolean isActivated() {
        return activated;
    }

    public void setActivated(boolean activated) {
        this.activated = activated;
        labAttr("android:activated", String.valueOf(activated));
    }

    public void setPressed(boolean pressed) {
        this.pressed = pressed;
    }

    public boolean isPressed() {
        return pressed;
    }

    public CharSequence getContentDescription() {
        return contentDescription;
    }

    public void setContentDescription(CharSequence contentDescription) {
        this.contentDescription = contentDescription;
        labAttr("android:contentDescription", contentDescription == null ? null : contentDescription.toString());
    }

    public void setTooltipText(CharSequence tooltipText) {
        labAttr("android:tooltipText", tooltipText == null ? null : tooltipText.toString());
    }

    /* ---------- focus ---------- */

    public boolean isFocused() {
        return focused;
    }

    public boolean hasFocus() {
        return focused;
    }

    public final boolean isFocusable() {
        return focusable;
    }

    public void setFocusable(boolean focusable) {
        this.focusable = focusable;
    }

    public void setFocusableInTouchMode(boolean focusableInTouchMode) {
        if (focusableInTouchMode) focusable = true;
    }

    public final boolean requestFocus() {
        if (!focusable || visibility != VISIBLE || !enabled) return false;
        if (focused) return true;
        View old = labFocusIn(getRootView());
        if (old != null) old.clearFocus();
        focused = true;
        labFocusChanged(true);
        return true;
    }

    public void clearFocus() {
        if (!focused) return;
        focused = false;
        labFocusChanged(false);
    }

    private void labFocusChanged(boolean on) {
        if (onFocusChangeListener != null) onFocusChangeListener.onFocusChange(this, on);
    }

    public View findFocus() {
        return labFocusIn(this);
    }

    private static View labFocusIn(View v) {
        if (v.focused) return v;
        if (!(v instanceof ViewGroup)) return null;
        for (View c : ((ViewGroup) v).labChildren()) {
            View f = labFocusIn(c);
            if (f != null) return f;
        }
        return null;
    }

    /* ---------- appearance ---------- */

    public Drawable getBackground() {
        return background;
    }

    public void setBackground(Drawable background) {
        this.background = background;
        if (background != null) background.setCallback(this);
        labAttr("android:background", background == null ? null : background.labXml());
        android.graphics.Rect inner = new android.graphics.Rect();
        if (background != null && background.getPadding(inner)) setPadding(inner.left, inner.top, inner.right, inner.bottom);
        invalidate();
    }

    public void setBackgroundDrawable(Drawable background) {
        setBackground(background);
    }

    public void setBackgroundColor(int color) {
        setBackground(new ColorDrawable(color));
    }

    public void setBackgroundResource(int resid) {
        setBackground(resid == 0 ? null : Drawable.labParse(LabRuntime.res.visual(resid)));
    }

    public void setBackgroundTintList(ColorStateList tint) {
        labAttr("android:backgroundTint", tint == null ? null : LabFormat.color(tint.getDefaultColor()));
    }

    public void setPadding(int left, int top, int right, int bottom) {
        paddingLeft = left;
        paddingTop = top;
        paddingRight = right;
        paddingBottom = bottom;
        for (String s : new String[]{"", "Start", "End", "Horizontal", "Vertical"}) labAttr("android:padding" + s, null);
        labAttr("android:paddingLeft", LabFormat.dp(left));
        labAttr("android:paddingTop", LabFormat.dp(top));
        labAttr("android:paddingRight", LabFormat.dp(right));
        labAttr("android:paddingBottom", LabFormat.dp(bottom));
    }

    public void setPaddingRelative(int start, int top, int end, int bottom) {
        setPadding(start, top, end, bottom);
    }

    public int getPaddingLeft() { return paddingLeft; }
    public int getPaddingTop() { return paddingTop; }
    public int getPaddingRight() { return paddingRight; }
    public int getPaddingBottom() { return paddingBottom; }
    public int getPaddingStart() { return paddingLeft; }
    public int getPaddingEnd() { return paddingRight; }

    public float getAlpha() { return alpha; }
    public float getRotation() { return rotation; }
    public float getRotationX() { return rotationX; }
    public float getRotationY() { return rotationY; }
    public float getScaleX() { return scaleX; }
    public float getScaleY() { return scaleY; }
    public float getTranslationX() { return translationX; }
    public float getTranslationY() { return translationY; }
    public float getTranslationZ() { return translationZ; }
    public float getElevation() { return elevation; }

    public void setAlpha(float alpha) { this.alpha = alpha; labAttr("android:alpha", LabFormat.fine(alpha)); }
    public void setRotation(float rotation) { this.rotation = rotation; labAttr("android:rotation", LabFormat.number(rotation)); }
    public void setRotationX(float rotationX) { this.rotationX = rotationX; labAttr("android:rotationX", LabFormat.number(rotationX)); }
    public void setRotationY(float rotationY) { this.rotationY = rotationY; labAttr("android:rotationY", LabFormat.number(rotationY)); }
    public void setScaleX(float scaleX) { this.scaleX = scaleX; labAttr("android:scaleX", LabFormat.fine(scaleX)); }
    public void setScaleY(float scaleY) { this.scaleY = scaleY; labAttr("android:scaleY", LabFormat.fine(scaleY)); }
    public void setTranslationX(float translationX) { this.translationX = translationX; labAttr("android:translationX", LabFormat.dp(translationX)); }
    public void setTranslationY(float translationY) { this.translationY = translationY; labAttr("android:translationY", LabFormat.dp(translationY)); }
    public void setTranslationZ(float translationZ) { this.translationZ = translationZ; labAttr("android:translationZ", LabFormat.dp(translationZ)); }
    public void setElevation(float elevation) { this.elevation = elevation; labAttr("android:elevation", LabFormat.dp(elevation)); }

    public float getPivotX() { return Float.isNaN(pivotX) ? getWidth() / 2f : pivotX; }
    public float getPivotY() { return Float.isNaN(pivotY) ? getHeight() / 2f : pivotY; }
    public void setPivotX(float pivotX) { this.pivotX = pivotX; labAttr("android:transformPivotX", LabFormat.dp(pivotX)); }
    public void setPivotY(float pivotY) { this.pivotY = pivotY; labAttr("android:transformPivotY", LabFormat.dp(pivotY)); }
    public void setCameraDistance(float distance) { }
    public float getZ() { return elevation + translationZ; }
    public void setZ(float z) { setTranslationZ(z - elevation); }

    public void setTextAlignment(int textAlignment) {
        String[] names = {"inherit", "gravity", "textStart", "textEnd", "center", "viewStart", "viewEnd"};
        if (textAlignment >= 0 && textAlignment < names.length) labAttr("android:textAlignment", names[textAlignment]);
    }

    public void setLayoutDirection(int layoutDirection) {
        labAttr("android:layoutDirection", layoutDirection == LAYOUT_DIRECTION_RTL ? "rtl" : "ltr");
    }

    public void setMinimumWidth(int minWidth) { this.minWidth = minWidth; labAttr("android:minWidth", LabFormat.dp(minWidth)); }
    public void setMinimumHeight(int minHeight) { this.minHeight = minHeight; labAttr("android:minHeight", LabFormat.dp(minHeight)); }
    public int getMinimumWidth() { return minWidth; }
    public int getMinimumHeight() { return minHeight; }

    /** 0 until the first layout, like on Android; an estimate when no phone is there to measure. */
    public final int getWidth() { return laid || LabRuntime.measured ? boxWidth : labSize(true); }
    public final int getHeight() { return laid || LabRuntime.measured ? boxHeight : labSize(false); }
    public final int getMeasuredWidth() { return measuredWidth >= 0 ? measuredWidth : getWidth(); }
    public final int getMeasuredHeight() { return measuredHeight >= 0 ? measuredHeight : getHeight(); }
    public final int getLeft() { return boxLeft + shiftX; }
    public final int getTop() { return boxTop + shiftY; }
    public final int getRight() { return getLeft() + getWidth(); }
    public final int getBottom() { return getTop() + getHeight(); }
    public final void setLeft(int left) { labMoveTo(left, getTop()); }
    public final void setTop(int top) { labMoveTo(getLeft(), top); }
    public float getX() { return getLeft() + translationX; }
    public float getY() { return getTop() + translationY; }
    public void setX(float x) { setTranslationX(x - getLeft()); }
    public void setY(float y) { setTranslationY(y - getTop()); }
    public final boolean isLaidOut() { return laid; }

    public void getLocationOnScreen(int[] outLocation) {
        float x = 0, y = 0;
        View v = this;
        while (true) {
            x += v.getX();
            y += v.getY();
            if (!(v.parent instanceof View)) break;
            v = (View) v.parent;
        }
        outLocation[0] = Math.round(x) + LabRuntime.originX;
        outLocation[1] = Math.round(y) + LabRuntime.originY;
    }

    public void getLocationInWindow(int[] outLocation) { getLocationOnScreen(outLocation); }
    public void getHitRect(Rect outRect) { outRect.set(Math.round(getX()), Math.round(getY()), Math.round(getX()) + getWidth(), Math.round(getY()) + getHeight()); }
    public void getDrawingRect(Rect outRect) { outRect.set(scrollX, scrollY, scrollX + getWidth(), scrollY + getHeight()); }
    public final boolean getLocalVisibleRect(Rect r) { r.set(0, 0, getWidth(), getHeight()); return isShown() && !r.isEmpty(); }

    public final boolean getGlobalVisibleRect(Rect r) {
        int[] at = new int[2];
        getLocationOnScreen(at);
        r.set(at[0], at[1], at[0] + getWidth(), at[1] + getHeight());
        return isShown() && !r.isEmpty();
    }

    public boolean getGlobalVisibleRect(Rect r, Point globalOffset) {
        boolean shown = getGlobalVisibleRect(r);
        if (globalOffset != null) globalOffset.set(r.left, r.top);
        return shown;
    }
    public final int getScrollX() { return scrollX; }
    public final int getScrollY() { return scrollY; }
    public void setScrollX(int value) { scrollTo(value, scrollY); }
    public void setScrollY(int value) { scrollTo(scrollX, value); }
    protected void onScrollChanged(int l, int t, int oldl, int oldt) { }

    public void scrollTo(int x, int y) {
        if (x == scrollX && y == scrollY) return;
        int oldX = scrollX, oldY = scrollY;
        scrollX = x;
        scrollY = y;
        onScrollChanged(x, y, oldX, oldY);
        invalidate();
    }
    public void scrollBy(int x, int y) { scrollTo(scrollX + x, scrollY + y); }
    public void setVerticalScrollBarEnabled(boolean on) { }
    public void setHorizontalScrollBarEnabled(boolean on) { }
    public void setSystemUiVisibility(int visibility) { }
    public void setKeepScreenOn(boolean keepScreenOn) { }
    public void setFitsSystemWindows(boolean fitSystemWindows) { }

    public void invalidate() { dirty = true; LabRuntime.redraw(); }
    public void invalidate(Rect dirty) { invalidate(); }
    public void invalidate(int l, int t, int r, int b) { invalidate(); }
    public void postInvalidate() { invalidate(); }
    public void postInvalidate(int left, int top, int right, int bottom) { invalidate(); }
    public void postInvalidateOnAnimation() { invalidate(); }
    public void postInvalidateDelayed(long delayMilliseconds) { LabRuntime.handler().postDelayed(this::invalidate, delayMilliseconds); }
    public void requestLayout() { labCheckThread(); }
    public void forceLayout() { }

    public void bringToFront() {
        if (parent instanceof ViewGroup) ((ViewGroup) parent).bringChildToFront(this);
    }

    /* ---------- events ---------- */

    public void setOnClickListener(OnClickListener listener) {
        this.onClickListener = listener;
        if (listener != null) clickable = true;
    }

    public OnClickListener getOnClickListener() {
        return this.onClickListener;
    }

    public boolean hasOnClickListeners() {
        return onClickListener != null;
    }

    public boolean performClick() {
        // LabRunner clicks go through here directly; LabSession filters disabled views itself.
        if (onClickListener != null && (enabled || LabRuntime.active)) {
            onClickListener.onClick(this);
            return true;
        }
        return false;
    }

    public boolean callOnClick() {
        if (onClickListener == null) return false;
        onClickListener.onClick(this);
        return true;
    }

    public void setOnLongClickListener(OnLongClickListener l) {
        onLongClickListener = l;
        if (l != null) longClickable = true;
    }

    public boolean performLongClick() {
        if (onLongClickListener != null && onLongClickListener.onLongClick(this)) return true;
        return showContextMenu();
    }

    public void setOnCreateContextMenuListener(OnCreateContextMenuListener l) {
        onCreateContextMenuListener = l;
        if (l != null) longClickable = true;
    }

    public boolean showContextMenu() {
        return labContextMenu(null);
    }

    public final boolean labContextMenu(ContextMenu.ContextMenuInfo info) {
        final Activity a = LabRuntime.activityOf(getContext());
        if (onCreateContextMenuListener == null || a == null) return false;
        LabMenu menu = new LabMenu(a);
        onCreateContextMenuListener.onCreateContextMenu(menu, this, info);
        if (!menu.hasVisibleItems()) return false;
        menu.labInfo(info);
        menu.show(a, menu.header(), a::onContextItemSelected);
        return true;
    }

    public void setOnTouchListener(OnTouchListener l) {
        onTouchListener = l;
    }

    public void setOnFocusChangeListener(OnFocusChangeListener l) {
        onFocusChangeListener = l;
    }

    public OnFocusChangeListener getOnFocusChangeListener() {
        return onFocusChangeListener;
    }

    /** Hardware keys do not exist on the virtual phone. */
    public void setOnKeyListener(OnKeyListener l) {
    }

    /** Turns a touch into a click or a long click. */
    public boolean onTouchEvent(MotionEvent event) {
        boolean takes = clickable || longClickable;
        if (!takes || !enabled) return takes;
        switch (event.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                setPressed(true);
                longDone = false;
                if (longClickable) LabRuntime.handler().postDelayed(longPress, ViewConfiguration.getLongPressTimeout());
                break;
            case MotionEvent.ACTION_MOVE:
                int slop = ViewConfiguration.get(context).getScaledTouchSlop();
                if (event.getX() < -slop || event.getY() < -slop || event.getX() > getWidth() + slop || event.getY() > getHeight() + slop) {
                    setPressed(false);
                    LabRuntime.handler().removeCallbacks(longPress);
                }
                break;
            case MotionEvent.ACTION_UP:
                LabRuntime.handler().removeCallbacks(longPress);
                if (pressed && !longDone) {
                    if (focusable && !focused) requestFocus();
                    performClick();
                }
                setPressed(false);
                break;
            default:
                LabRuntime.handler().removeCallbacks(longPress);
                setPressed(false);
        }
        return true;
    }

    public boolean dispatchTouchEvent(MotionEvent event) {
        return onTouchListener != null && enabled && onTouchListener.onTouch(this, event) || onTouchEvent(event);
    }

    public void playSoundEffect(int soundConstant) { }
    public boolean performHapticFeedback(int feedbackConstant) { return true; }

    /* ---------- time ---------- */

    public IBinder getWindowToken() {
        return null;
    }

    public Handler getHandler() {
        return LabRuntime.handler();
    }

    /** Before the first layout it waits for it, so that the sizes are known. */
    public boolean post(Runnable action) {
        return LabRuntime.whenLaid(LabRuntime.activityOf(getContext()), action);
    }

    public void postOnAnimation(Runnable action) {
        postDelayed(action, 16);
    }

    public void postOnAnimationDelayed(Runnable action, long delayMillis) {
        postDelayed(action, Math.max(16, delayMillis));
    }

    public boolean postDelayed(Runnable action, long delayMillis) {
        return LabRuntime.handler().postDelayed(action, delayMillis);
    }

    public boolean removeCallbacks(Runnable action) {
        LabRuntime.forget(action);
        return true;
    }

    public ViewPropertyAnimator animate() {
        if (animator == null) animator = new ViewPropertyAnimator(this);
        return animator;
    }

    public void startAnimation(Animation animation) {
        animation.setStartTime(Animation.START_ON_FIRST_FRAME);
        setAnimation(animation);
    }

    public Animation getAnimation() { return animation; }

    public void setAnimation(Animation a) {
        if (animation != null && animation != a) animation.labDetach();
        animation = a;
        animating = null;
        animationWaits = 0;
        if (a == null) {
            LabRuntime.redraw();
            return;
        }
        a.reset();
        if (animationFrame == null) animationFrame = this::animationStep;
        LabFrames.add(animationFrame);
    }

    public void clearAnimation() { setAnimation(null); }

    private boolean animationStep(long now) {
        final Animation a = animation;
        if (a == null) return false;
        // The first frame waits for the layout: distances can be a part of the size.
        if (LabRuntime.measured && !laid && ++animationWaits < 60) return true;
        if (!a.isInitialized()) {
            View p = parent instanceof View ? (View) parent : this;
            a.initialize(getWidth(), getHeight(), p.getWidth(), p.getHeight());
        }
        Transformation t = new Transformation();
        boolean more = a.getTransformation(now, t);
        LabRuntime.redraw();
        if (animation != a) return animation != null;
        if (!more && !a.getFillAfter()) {
            animation = null;
            animating = null;
            return false;
        }
        double[] m = new double[6];
        t.getMatrix().labTransform().getMatrix(m);
        List<Object> list = new ArrayList<>();
        for (double d : m) list.add(Math.round(d * 1e4) / 1e4);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("m", list);
        out.put("a", Math.round(t.getAlpha() * 1000) / 1000.0);
        animating = out;
        return more;
    }

    @Override
    public String toString() {
        return getClass().getName() + "{" + Integer.toHexString(labKey) + (idName.isEmpty() ? "" : " app:id/" + idName) + "}";
    }
}
