package android.widget;

import android.content.Context;
import android.graphics.drawable.Drawable;
import android.util.AttributeSet;
import com.lab.LabFormat;

import java.util.List;

public class ListView extends AbsListView {
    public ListView() { super(); }
    public ListView(Context context) { super(context); }
    public ListView(Context context, AttributeSet attrs) { super(context, attrs); }
    public ListView(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }
    public ListView(Context context, AttributeSet attrs, int defStyleAttr) { super(context, attrs); }

    public void setDivider(Drawable divider) { labAttr("android:divider", divider == null ? "@null" : divider.labXml()); }
    public void setDividerHeight(int height) { labAttr("android:dividerHeight", LabFormat.dp(height)); }

    /* LabRunner */

    public List<String> getItems() {
        return labTexts(getAdapter());
    }

    public void performItemClick(int position) {
        labItemClick(position);
    }
}
