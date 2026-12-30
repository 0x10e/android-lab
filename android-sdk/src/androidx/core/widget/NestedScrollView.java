package androidx.core.widget;

import android.content.Context;
import android.util.AttributeSet;
import android.widget.ScrollView;

public class NestedScrollView extends ScrollView {
    public interface OnScrollChangeListener {
        void onScrollChange(NestedScrollView v, int scrollX, int scrollY, int oldScrollX, int oldScrollY);
    }

    public NestedScrollView(Context context) { super(context); }
    public NestedScrollView(Context context, AttributeSet attrs) { super(context, attrs); }
    public void setOnScrollChangeListener(OnScrollChangeListener l) { }
}
