package com.google.android.material.bottomsheet;

import android.view.View;
import androidx.coordinatorlayout.widget.CoordinatorLayout;

/** Open and closed positions of a sheet; there is nothing in between on the virtual phone. */
public class BottomSheetBehavior<V extends View> extends CoordinatorLayout.Behavior<V> {
    public static final int STATE_DRAGGING = 1;
    public static final int STATE_SETTLING = 2;
    public static final int STATE_EXPANDED = 3;
    public static final int STATE_COLLAPSED = 4;
    public static final int STATE_HIDDEN = 5;
    public static final int STATE_HALF_EXPANDED = 6;

    public abstract static class BottomSheetCallback {
        public abstract void onStateChanged(View bottomSheet, int newState);
        public abstract void onSlide(View bottomSheet, float slideOffset);
    }

    private static final java.util.Map<View, BottomSheetBehavior<?>> ALL = new java.util.WeakHashMap<>();
    private final java.util.List<BottomSheetCallback> callbacks = new java.util.ArrayList<>();
    private V view;
    private int state = STATE_COLLAPSED;
    private int peek;

    @SuppressWarnings("unchecked")
    public static <V extends View> BottomSheetBehavior<V> from(V view) {
        return (BottomSheetBehavior<V>) ALL.computeIfAbsent(view, v -> {
            BottomSheetBehavior<V> b = new BottomSheetBehavior<>();
            b.view = view;
            b.peek = Math.round(com.lab.LabFormat.px(view.labSnapshot().get("app:behavior_peekHeight"), 0));
            return b;
        });
    }

    /** The user pulled the sheet up or down. */
    public static void labDrag(View v, boolean up) { from(v).setState(up ? STATE_EXPANDED : STATE_COLLAPSED); }

    public void setState(int state) {
        if (this.state == state) return;
        this.state = state;
        if (view != null) view.labMark("lab:sheet", state == STATE_HIDDEN ? "hidden" : state == STATE_EXPANDED ? "expanded" : state == STATE_HALF_EXPANDED ? "half" : "collapsed");
        for (BottomSheetCallback c : new java.util.ArrayList<>(callbacks)) c.onStateChanged(view, state);
    }

    public int getState() { return state; }
    public void setPeekHeight(int peekHeight) {
        peek = peekHeight;
        if (view != null) view.labMark("app:behavior_peekHeight", peekHeight + "px");
    }
    public int getPeekHeight() { return peek; }
    public void setHideable(boolean hideable) { }
    public void setSkipCollapsed(boolean skipCollapsed) { }
    public void setDraggable(boolean draggable) { }
    public void addBottomSheetCallback(BottomSheetCallback callback) { callbacks.add(callback); }
    public void removeBottomSheetCallback(BottomSheetCallback callback) { callbacks.remove(callback); }
}
