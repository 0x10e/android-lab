package android.widget;

import android.content.Context;
import android.content.res.Resources;
import android.os.Looper;
import android.view.View;
import com.lab.LabHost;
import com.lab.LabRuntime;

public class Toast {
    public static final int LENGTH_SHORT = 0;
    public static final int LENGTH_LONG = 1;

    private String text = "";
    private int duration;
    private boolean shown = false;

    public Toast(Context context) {
    }

    private Toast(String text, int duration) {
        this.text = text;
        this.duration = duration;
        if (LabRuntime.active) {
            if (Looper.myLooper() == null) throw new NullPointerException("Can't toast on a thread that has not called Looper.prepare()");
            LabRuntime.toastCreated(this);
        } else {
            LabHost.registerCreatedToast(this);
        }
    }

    public static Toast makeText(Context context, CharSequence text, int duration) {
        if (context == null && LabRuntime.active) throw new NullPointerException("Attempt to invoke virtual method 'android.content.res.Resources android.content.Context.getResources()' on a null object reference");
        return new Toast(text == null ? "null" : text.toString(), duration);
    }

    public static Toast makeText(Context context, int resId, int duration) {
        return makeText(context, LabRuntime.active ? context.getResources().getText(resId) : LabHost.labText(resId), duration);
    }

    public void show() {
        this.shown = true;
        if (LabRuntime.active) LabRuntime.toast(text, duration == LENGTH_LONG, null, null);
        else LabHost.recordToast(text, duration == LENGTH_LONG ? "LONG" : "SHORT");
    }

    public void cancel() { }
    public void setText(CharSequence s) { text = String.valueOf(s); }
    public void setText(int resId) { setText(Resources.getSystem().getText(resId)); }
    public void setDuration(int duration) { this.duration = duration; }
    public int getDuration() { return duration; }
    private int gravity = 81, xOffset, yOffset = 168; // BOTTOM | CENTER_HORIZONTAL
    public void setGravity(int gravity, int xOffset, int yOffset) { this.gravity = gravity; this.xOffset = xOffset; this.yOffset = yOffset; }
    public int getGravity() { return gravity; }
    public int getXOffset() { return xOffset; }
    public int getYOffset() { return yOffset; }
    public float getHorizontalMargin() { return 0; }
    public float getVerticalMargin() { return 0; }
    public void setMargin(float horizontalMargin, float verticalMargin) { }

    /** A custom toast is shown as the text it contains. */
    public void setView(View view) {
        text = AdapterView.labText(view);
    }

    public boolean isShown() {
        return shown;
    }

    public String getText() {
        return text;
    }
}
