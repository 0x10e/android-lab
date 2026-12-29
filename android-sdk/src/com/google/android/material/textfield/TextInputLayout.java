package com.google.android.material.textfield;

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;
import android.view.ViewGroup;
import android.widget.EditText;
import android.widget.LinearLayout;
import com.lab.LabAttrs;

public class TextInputLayout extends LinearLayout {
    private CharSequence hint;
    private CharSequence error;

    public TextInputLayout() {
        this(null, null);
    }

    public TextInputLayout(Context context) {
        this(context, null);
    }

    public TextInputLayout(Context context, AttributeSet attrs) {
        super(context, attrs);
        LabAttrs a = LabAttrs.of(attrs);
        if (a != null) hint = a.has("android:hint") ? a.get("android:hint") : a.get("app:hint");
        setOrientation(VERTICAL);
    }

    private static EditText field(View v) {
        if (v instanceof EditText) return (EditText) v;
        if (v instanceof ViewGroup) for (View c : ((ViewGroup) v).labChildren()) if (field(c) != null) return field(c);
        return null;
    }

    public EditText getEditText() { return field(this); }
    public CharSequence getHint() { return hint; }
    public void setHint(CharSequence hint) { this.hint = hint; labAttr("android:hint", hint == null ? null : hint.toString()); }
    public CharSequence getError() { return error; }
    public void setError(CharSequence error) { this.error = error == null || error.length() == 0 ? null : error; labAttr("app:error", this.error == null ? null : error.toString()); }
    public void setErrorEnabled(boolean enabled) { if (!enabled) setError(null); }
    public void setHelperText(CharSequence helperText) { labAttr("app:helperText", helperText == null ? null : helperText.toString()); }
    public void setCounterEnabled(boolean enabled) { labAttr("app:counterEnabled", String.valueOf(enabled)); }
    public void setCounterMaxLength(int maxLength) { labAttr("app:counterMaxLength", String.valueOf(maxLength)); }
}
