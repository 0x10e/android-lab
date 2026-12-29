package com.google.android.material.snackbar;

import android.view.View;
import com.lab.LabRuntime;

/** Reported with the toasts; a Snackbar with an action has "action" there. */
public class Snackbar {
    public static final int LENGTH_INDEFINITE = -2;
    public static final int LENGTH_SHORT = -1;
    public static final int LENGTH_LONG = 0;

    private final View view;
    private CharSequence text;
    private int duration;
    private CharSequence action;
    private View.OnClickListener listener;

    private Snackbar(View view, CharSequence text, int duration) {
        if (view == null) throw new IllegalArgumentException("No suitable parent found from the given view. Please provide a valid view.");
        this.view = view;
        this.text = text;
        this.duration = duration;
    }

    public static Snackbar make(View view, CharSequence text, int duration) { return new Snackbar(view, text, duration); }
    public static Snackbar make(View view, int resId, int duration) { return new Snackbar(view, view.getResources().getText(resId), duration); }
    public Snackbar setAction(CharSequence text, View.OnClickListener listener) { action = text; this.listener = listener; return this; }
    public Snackbar setAction(int resId, View.OnClickListener listener) { return setAction(view.getResources().getText(resId), listener); }
    public Snackbar setActionTextColor(int color) { return this; }
    public Snackbar setBackgroundTint(int color) { return this; }
    public Snackbar setTextColor(int color) { return this; }
    public Snackbar setText(CharSequence message) { text = message; return this; }
    public Snackbar setDuration(int duration) { this.duration = duration; return this; }
    public View getView() { return view; }
    public void dismiss() { }

    public void show() {
        LabRuntime.toast(String.valueOf(text), duration != LENGTH_SHORT, action == null ? null : action.toString(), () -> {
            if (listener != null) listener.onClick(view);
        });
    }
}
