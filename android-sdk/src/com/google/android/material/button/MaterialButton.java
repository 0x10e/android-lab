package com.google.android.material.button;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.drawable.Drawable;
import android.util.AttributeSet;
import androidx.appcompat.widget.AppCompatButton;
import com.lab.LabFormat;
import com.lab.LabRuntime;

public class MaterialButton extends AppCompatButton {
    public MaterialButton() { super(); }
    public MaterialButton(Context context) { super(context); }
    public MaterialButton(Context context, AttributeSet attrs) { super(context, attrs); }

    @Override public void setBackgroundTintList(ColorStateList tint) { labAttr("app:backgroundTint", tint == null ? null : LabFormat.color(tint.getDefaultColor())); }

    /** A plain background colour becomes the tint, as in the real library. */
    @Override public void setBackgroundColor(int color) { labAttr("app:backgroundTint", LabFormat.color(color)); }
    public void setIconResource(int iconResourceId) { labAttr("app:icon", LabRuntime.res.ref(iconResourceId)); }
    public void setIcon(Drawable icon) { labAttr("app:icon", icon == null ? null : icon.labXml()); }
    public void setCornerRadius(int cornerRadius) { labAttr("app:cornerRadius", LabFormat.dp(cornerRadius)); }
    public void setStrokeWidth(int strokeWidth) { labAttr("app:strokeWidth", LabFormat.dp(strokeWidth)); }
    public void setStrokeColor(ColorStateList color) { labAttr("app:strokeColor", color == null ? null : LabFormat.color(color.getDefaultColor())); }
}
