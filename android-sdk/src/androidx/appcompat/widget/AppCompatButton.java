package androidx.appcompat.widget;

import android.content.Context;
import android.util.AttributeSet;
import android.widget.Button;

public class AppCompatButton extends Button {
    public AppCompatButton() { super(); }
    public AppCompatButton(Context context) { super(context); }
    public AppCompatButton(Context context, AttributeSet attrs) { super(context, attrs); }
    public AppCompatButton(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }
}
