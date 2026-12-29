package android.app;

import android.content.Context;
import android.content.DialogInterface;
import com.lab.LabHost;

public class AlertDialog implements DialogInterface {
    private String title = "";
    private String message = "";
    private String positiveText = "";
    private String negativeText = "";
    private DialogInterface.OnClickListener positiveListener;
    private DialogInterface.OnClickListener negativeListener;
    private boolean shown = false;

    @Override
    public void cancel() {
        shown = false;
    }

    @Override
    public void dismiss() {
        shown = false;
    }

    public void show() {
        shown = true;
        LabHost.recordDialog(title, message, positiveText, negativeText);
    }

    public boolean isShowing() {
        return shown;
    }

    public static class Builder {
        private final AlertDialog dialog = new AlertDialog();

        public Builder(Context context) {
        }

        public Builder setTitle(CharSequence title) {
            dialog.title = title == null ? "" : title.toString();
            return this;
        }

        public Builder setMessage(CharSequence message) {
            dialog.message = message == null ? "" : message.toString();
            return this;
        }

        public Builder setPositiveButton(CharSequence text, DialogInterface.OnClickListener listener) {
            dialog.positiveText = text == null ? "OK" : text.toString();
            dialog.positiveListener = listener;
            return this;
        }

        public Builder setNegativeButton(CharSequence text, DialogInterface.OnClickListener listener) {
            dialog.negativeText = text == null ? "Cancel" : text.toString();
            dialog.negativeListener = listener;
            return this;
        }

        public Builder setCancelable(boolean cancelable) {
            return this;
        }

        public AlertDialog create() {
            return dialog;
        }

        public AlertDialog show() {
            dialog.show();
            return dialog;
        }
    }
}
