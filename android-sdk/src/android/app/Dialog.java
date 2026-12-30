package android.app;

import android.content.Context;
import android.content.DialogInterface;
import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import com.lab.LabAlert;
import com.lab.LabHost;
import com.lab.LabRuntime;

public class Dialog implements DialogInterface {
    private final Context context;
    private View content;
    private CharSequence title;
    private boolean cancelable = true;
    private boolean showing;
    private boolean created;
    private OnCancelListener cancelListener;
    private OnDismissListener dismissListener;
    private OnShowListener showListener;
    /** Message, list and buttons of alert-style dialogs; null for a plain dialog. */
    public LabAlert labAlert;
    /** Drawn at the bottom of the screen. */
    protected boolean labSheet;

    public Dialog(Context context) {
        this.context = context;
    }

    public Dialog(Context context, int themeResId) {
        this(context);
    }

    public final View labView() { return content; }
    public final String labTitle() { return title == null ? "" : title.toString(); }
    public final boolean labIsSheet() { return labSheet; }
    public final boolean labCancelable() { return cancelable; }

    protected void onCreate(Bundle savedInstanceState) { }
    protected void onStart() { }
    protected void onStop() { }

    public void show() {
        if (showing) {
            if (LabRuntime.active) LabRuntime.dialogShown(this);
            return;
        }
        showing = true;
        if (!LabRuntime.active) {
            LabAlert a = labAlert == null ? new LabAlert() : labAlert;
            LabHost.recordDialog(labTitle(), a.message == null ? "" : a.message.toString(), a.text(BUTTON_POSITIVE), a.text(BUTTON_NEGATIVE));
            return;
        }
        if (!created) {
            created = true;
            onCreate(null);
        }
        if (labAlert != null) labAlert.show(this);
        onStart();
        if (content != null) content.labSetAttached();
        LabRuntime.dialogShown(this);
        if (showListener != null) LabRuntime.handler().post(() -> showListener.onShow(this));
    }

    @Override
    public void dismiss() {
        if (!showing) return;
        showing = false;
        if (!LabRuntime.active) return;
        LabRuntime.dialogClosed(this);
        if (content != null) content.labWindow(false, false);
        onStop();
        if (dismissListener != null) LabRuntime.handler().post(() -> dismissListener.onDismiss(this));
    }

    @Override
    public void cancel() {
        if (!showing) return;
        if (cancelListener != null) {
            if (LabRuntime.active) LabRuntime.handler().post(() -> cancelListener.onCancel(this));
        }
        dismiss();
    }

    public void hide() { LabRuntime.dialogClosed(this); }
    public void onBackPressed() { if (cancelable) cancel(); }
    public boolean isShowing() { return showing; }
    public final Context getContext() { return context; }
    public final Activity getOwnerActivity() { return LabRuntime.activityOf(context); }
    public Window getWindow() { return Window.labCreate(content); }
    public final boolean requestWindowFeature(int featureId) { return true; }
    public LayoutInflater getLayoutInflater() { return LayoutInflater.from(context); }

    public void setContentView(int layoutResID) { setContentView(LayoutInflater.from(context).inflate(layoutResID, null)); }
    public void setContentView(View view) { content = view; }
    public void setContentView(View view, ViewGroup.LayoutParams params) { view.setLayoutParams(params); content = view; }

    @SuppressWarnings("unchecked")
    public <T extends View> T findViewById(int id) { return content == null ? null : (T) content.findViewById(id); }

    public void setTitle(CharSequence title) { this.title = title; }
    public void setTitle(int titleId) { setTitle(context.getString(titleId)); }
    public void setCancelable(boolean flag) { cancelable = flag; }
    public void setCanceledOnTouchOutside(boolean cancel) { if (cancel) cancelable = true; }
    public void setOnCancelListener(OnCancelListener listener) { cancelListener = listener; }
    public void setOnDismissListener(OnDismissListener listener) { dismissListener = listener; }
    public void setOnShowListener(OnShowListener listener) { showListener = listener; }
    public void setOnKeyListener(OnKeyListener onKeyListener) { }
}
