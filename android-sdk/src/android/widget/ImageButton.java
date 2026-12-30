package android.widget;

import android.content.Context;
import android.util.AttributeSet;

public class ImageButton extends ImageView {
    public ImageButton() {
        this(null, null);
    }

    public ImageButton(Context context) {
        this(context, null);
    }

    public ImageButton(Context context, AttributeSet attrs) {
        super(context, attrs);
        labClickableByDefault();
    }

    public ImageButton(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }
    public ImageButton(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }
}
