package com.google.android.material.floatingactionbutton;

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;
import com.google.android.material.button.MaterialButton;

public class ExtendedFloatingActionButton extends MaterialButton {
    public ExtendedFloatingActionButton(Context context) { super(context); }
    public ExtendedFloatingActionButton(Context context, AttributeSet attrs) { super(context, attrs); }
    public void show() { setVisibility(View.VISIBLE); }
    public void hide() { setVisibility(View.GONE); }
    public void extend() { }
    public void shrink() { }
}
