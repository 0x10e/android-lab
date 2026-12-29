package com.google.android.material.floatingactionbutton;

import android.content.Context;
import android.util.AttributeSet;
import android.widget.ImageButton;

public class FloatingActionButton extends ImageButton {
    public FloatingActionButton() { super(); }
    public FloatingActionButton(Context context) { super(context); }
    public FloatingActionButton(Context context, AttributeSet attrs) { super(context, attrs); }

    public void show() { setVisibility(VISIBLE); }
    public void hide() { setVisibility(GONE); }
}
