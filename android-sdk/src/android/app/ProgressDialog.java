package android.app;

import android.content.Context;
import android.widget.ProgressBar;

public class ProgressDialog extends AlertDialog {
    public static final int STYLE_SPINNER = 0;
    public static final int STYLE_HORIZONTAL = 1;

    private final ProgressBar bar;

    public ProgressDialog(Context context) {
        super(context);
        bar = new ProgressBar(context);
        bar.setIndeterminate(true);
        setView(bar);
    }

    public ProgressDialog(Context context, int theme) {
        this(context);
    }

    public static ProgressDialog show(Context context, CharSequence title, CharSequence message) {
        return show(context, title, message, false);
    }

    public static ProgressDialog show(Context context, CharSequence title, CharSequence message, boolean indeterminate) {
        return show(context, title, message, indeterminate, false);
    }

    public static ProgressDialog show(Context context, CharSequence title, CharSequence message, boolean indeterminate, boolean cancelable) {
        ProgressDialog d = new ProgressDialog(context);
        d.setTitle(title);
        d.setMessage(message);
        d.setCancelable(cancelable);
        d.show();
        return d;
    }

    public void setProgressStyle(int style) { bar.setIndeterminate(style == STYLE_SPINNER); }
    public void setIndeterminate(boolean indeterminate) { bar.setIndeterminate(indeterminate); }
    public boolean isIndeterminate() { return bar.isIndeterminate(); }
    public void setProgress(int value) { bar.setProgress(value); }
    public int getProgress() { return bar.getProgress(); }
    public void setMax(int max) { bar.setMax(max); }
    public int getMax() { return bar.getMax(); }
    public void incrementProgressBy(int diff) { bar.incrementProgressBy(diff); }
}
