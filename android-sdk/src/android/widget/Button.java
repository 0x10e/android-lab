package android.widget;

import android.content.Context;
import android.util.AttributeSet;

public class Button extends TextView {
    private String onClickMethod = "";

    public Button() {
        this(null, null);
    }

    public Button(Context context) {
        this(context, null);
    }

    public Button(Context context, AttributeSet attrs) {
        super(context, attrs);
        labClickableByDefault();
    }

    public Button(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    public Button(Context context, AttributeSet attrs, int defStyleAttr) {
        this(context, attrs);
    }

    /** android:onClick as LabRunner knows it; LabSession uses a click listener. */
    public String getOnClickMethod() {
        return onClickMethod;
    }

    public void setOnClickMethod(String method) {
        this.onClickMethod = method == null ? "" : method;
    }
}
