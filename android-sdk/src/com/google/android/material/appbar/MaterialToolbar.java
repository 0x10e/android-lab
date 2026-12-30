package com.google.android.material.appbar;

import android.content.Context;
import android.util.AttributeSet;
import androidx.appcompat.widget.Toolbar;

public class MaterialToolbar extends Toolbar {
    public MaterialToolbar(Context context) { super(context); }
    public MaterialToolbar(Context context, AttributeSet attrs) { super(context, attrs); }
    public void setTitleCentered(boolean titleCentered) { labAttr("app:titleCentered", String.valueOf(titleCentered)); }
}
