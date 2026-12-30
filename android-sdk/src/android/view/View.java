package android.view;

import android.app.Activity;
import android.content.Context;
import android.content.ContextWrapper;
import android.content.res.ColorStateList;
import android.content.res.Resources;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.os.Handler;
import android.os.IBinder;
import android.util.AttributeSet;
import android.view.animation.Animation;
import com.lab.LabAttrs;
import com.lab.LabFormat;
import com.lab.LabMenu;
import com.lab.LabRuntime;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

public class View {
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
        contentDescription = a.get("android:contentDescription");
        tag = a.get("android:tag");
        background = Drawable.labParse(a.get("android:background"));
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
        if (onTouchListener == null) return false;
        long t = android.os.SystemClock.uptimeMillis();
        float x = getWidth() / 2f, y = getHeight() / 2f;
        boolean used = onTouchListener.onTouch(this, MotionEvent.obtain(t, t, MotionEvent.ACTION_DOWN, x, y, 0));
        used |= onTouchListener.onTouch(this, MotionEvent.obtain(t, t + 50, MotionEvent.ACTION_UP, x, y, 0));
        return used;
    }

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
        labAttr("android:background", background == null ? null : background.labXml());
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

    public void setAlpha(float alpha) { this.alpha = alpha; labAttr("android:alpha", LabFormat.number(alpha)); }
    public void setRotation(float rotation) { this.rotation = rotation; labAttr("android:rotation", LabFormat.number(rotation)); }
    public void setRotationX(float rotationX) { this.rotationX = rotationX; labAttr("android:rotationX", LabFormat.number(rotationX)); }
    public void setRotationY(float rotationY) { this.rotationY = rotationY; labAttr("android:rotationY", LabFormat.number(rotationY)); }
    public void setScaleX(float scaleX) { this.scaleX = scaleX; labAttr("android:scaleX", LabFormat.number(scaleX)); }
    public void setScaleY(float scaleY) { this.scaleY = scaleY; labAttr("android:scaleY", LabFormat.number(scaleY)); }
    public void setTranslationX(float translationX) { this.translationX = translationX; labAttr("android:translationX", LabFormat.dp(translationX)); }
    public void setTranslationY(float translationY) { this.translationY = translationY; labAttr("android:translationY", LabFormat.dp(translationY)); }
    public void setTranslationZ(float translationZ) { this.translationZ = translationZ; labAttr("android:translationZ", LabFormat.dp(translationZ)); }
    public void setElevation(float elevation) { this.elevation = elevation; labAttr("android:elevation", LabFormat.dp(elevation)); }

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

    public final int getWidth() { return labSize(true); }
    public final int getHeight() { return labSize(false); }
    public final int getMeasuredWidth() { return labSize(true); }
    public final int getMeasuredHeight() { return labSize(false); }
    public final int getLeft() { return 0; }
    public final int getTop() { return 0; }
    public final int getRight() { return getWidth(); }
    public final int getBottom() { return getHeight(); }
    public float getX() { return translationX; }
    public float getY() { return translationY; }
    public void setX(float x) { setTranslationX(x); }
    public void setY(float y) { setTranslationY(y); }
    public final int getScrollX() { return scrollX; }
    public final int getScrollY() { return scrollY; }
    public void scrollTo(int x, int y) { scrollX = x; scrollY = y; }
    public void scrollBy(int x, int y) { scrollTo(scrollX + x, scrollY + y); }
    public void setVerticalScrollBarEnabled(boolean on) { }
    public void setHorizontalScrollBarEnabled(boolean on) { }
    public void setSystemUiVisibility(int visibility) { }
    public void setKeepScreenOn(boolean keepScreenOn) { }
    public void setFitsSystemWindows(boolean fitSystemWindows) { }

    public void invalidate() { }
    public void postInvalidate() { }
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

    public boolean onTouchEvent(MotionEvent event) {
        return false;
    }

    public boolean dispatchTouchEvent(MotionEvent event) {
        return onTouchListener != null && onTouchListener.onTouch(this, event) || onTouchEvent(event);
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

    public boolean post(Runnable action) {
        return LabRuntime.handler().post(action);
    }

    public boolean postDelayed(Runnable action, long delayMillis) {
        return LabRuntime.handler().postDelayed(action, delayMillis);
    }

    public boolean removeCallbacks(Runnable action) {
        LabRuntime.handler().removeCallbacks(action);
        return true;
    }

    public ViewPropertyAnimator animate() {
        return new ViewPropertyAnimator(this);
    }

    /** The drawing itself is not animated; listeners run at the right times. */
    public void startAnimation(Animation animation) {
        if (animation != null) animation.labStart();
    }

    public void setAnimation(Animation animation) { }
    public void clearAnimation() { }

    @Override
    public String toString() {
        return getClass().getName() + "{" + Integer.toHexString(labKey) + (idName.isEmpty() ? "" : " app:id/" + idName) + "}";
    }
}
