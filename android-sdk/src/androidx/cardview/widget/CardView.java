package androidx.cardview.widget;

import android.content.Context;
import android.content.res.ColorStateList;
import android.util.AttributeSet;
import android.widget.FrameLayout;
import com.lab.LabFormat;

public class CardView extends FrameLayout {
    public CardView() { super(); }
    public CardView(Context context) { super(context); }
    public CardView(Context context, AttributeSet attrs) { super(context, attrs); }

    public void setCardBackgroundColor(int color) { labAttr("app:cardBackgroundColor", LabFormat.color(color)); }
    public void setCardBackgroundColor(ColorStateList color) { if (color != null) setCardBackgroundColor(color.getDefaultColor()); }
    public void setRadius(float radius) { labAttr("app:cardCornerRadius", LabFormat.dp(radius)); }
    public void setCardElevation(float elevation) { labAttr("app:cardElevation", LabFormat.dp(elevation)); }
    public void setMaxCardElevation(float maxElevation) { }
    public void setUseCompatPadding(boolean useCompatPadding) { labAttr("app:cardUseCompatPadding", String.valueOf(useCompatPadding)); }
    public void setContentPadding(int left, int top, int right, int bottom) { setPadding(left, top, right, bottom); }
}
