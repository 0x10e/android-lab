package android.widget;

import android.content.Context;
import com.lab.LabHost;

public class Toast {
    public static final int LENGTH_SHORT = 0;
    public static final int LENGTH_LONG = 1;

    private final String text;
    private final int duration;
    private boolean shown = false;

    private Toast(String text, int duration) {
        this.text = text;
        this.duration = duration;
        LabHost.registerCreatedToast(this);
    }

    public static Toast makeText(Context context, CharSequence text, int duration) {
        return new Toast(text == null ? "null" : text.toString(), duration);
    }

    public static Toast makeText(Context context, int resId, int duration) {
        return new Toast(String.valueOf(resId), duration);
    }

    public void show() {
        this.shown = true;
        LabHost.recordToast(text, duration == LENGTH_LONG ? "LONG" : "SHORT");
    }

    public boolean isShown() {
        return shown;
    }

    public String getText() {
        return text;
    }
}
