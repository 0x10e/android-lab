package androidx.appcompat.widget;

import android.content.Context;
import android.util.AttributeSet;
import android.widget.TextView;

public class AppCompatTextView extends TextView {
    public AppCompatTextView(Context context) { super(context); }
    public AppCompatTextView(Context context, AttributeSet attrs) { super(context, attrs); }
    public AppCompatTextView(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }
}
