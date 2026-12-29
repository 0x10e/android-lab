package com.google.android.material.card;

import android.content.Context;
import android.util.AttributeSet;
import androidx.cardview.widget.CardView;
import com.lab.LabFormat;

public class MaterialCardView extends CardView {
    public MaterialCardView() { super(); }
    public MaterialCardView(Context context) { super(context); }
    public MaterialCardView(Context context, AttributeSet attrs) { super(context, attrs); }

    public void setStrokeColor(int strokeColor) { labAttr("app:strokeColor", LabFormat.color(strokeColor)); }
    public void setStrokeWidth(int strokeWidth) { labAttr("app:strokeWidth", LabFormat.dp(strokeWidth)); }
}
