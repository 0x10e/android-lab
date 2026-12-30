package androidx.fragment.app;

import android.app.Dialog;
import android.content.Context;
import android.content.DialogInterface;
import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;

public class DialogFragment extends Fragment implements DialogInterface.OnCancelListener, DialogInterface.OnDismissListener {
    public static final int STYLE_NORMAL = 0;
    public static final int STYLE_NO_TITLE = 1;
    public static final int STYLE_NO_FRAME = 2;
    public static final int STYLE_NO_INPUT = 3;

    private Dialog dialog;
    private boolean cancelable = true;
    private boolean showsDialog = true;
    private boolean dismissed;
    private boolean viewGone;
    private int theme;

    public DialogFragment() {
    }

    public DialogFragment(int contentLayoutId) {
        super(contentLayoutId);
    }

    public void setStyle(int style, int theme) { this.theme = theme; }
    public int getTheme() { return theme; }

    public void show(FragmentManager manager, String tag) {
        dismissed = false;
        manager.beginTransaction().add(this, tag).commit();
    }

    public int show(FragmentTransaction transaction, String tag) {
        dismissed = false;
        return transaction.add(this, tag).commit();
    }

    public void showNow(FragmentManager manager, String tag) {
        dismissed = false;
        manager.beginTransaction().add(this, tag).commitNow();
    }

    public void dismiss() { end(false, false); }
    public void dismissAllowingStateLoss() { end(true, false); }
    public void dismissNow() { dismiss(); if (manager != null) manager.executePendingTransactions(); }

    private void end(boolean loss, boolean closed) {
        if (dismissed) return;
        dismissed = true;
        if (dialog != null) {
            dialog.setOnDismissListener(null);
            dialog.dismiss();
            if (!closed) onDismiss(dialog);
        }
        viewGone = true;
        FragmentTransaction t = getParentFragmentManager().beginTransaction().remove(this);
        if (loss) t.commitAllowingStateLoss();
        else t.commit();
    }

    public Dialog getDialog() { return dialog; }

    public final Dialog requireDialog() {
        if (dialog == null) throw new IllegalStateException("DialogFragment " + this + " does not have a Dialog.");
        return dialog;
    }

    public void setCancelable(boolean cancelable) {
        this.cancelable = cancelable;
        if (dialog != null) dialog.setCancelable(cancelable);
    }

    public boolean isCancelable() { return cancelable; }
    public void setShowsDialog(boolean showsDialog) { this.showsDialog = showsDialog; }
    public boolean getShowsDialog() { return showsDialog; }
    public Dialog onCreateDialog(Bundle savedInstanceState) { return new Dialog(requireContext(), getTheme()); }
    @Override public void onCancel(DialogInterface dialog) { }

    @Override
    public void onDismiss(DialogInterface dialog) {
        if (!viewGone) end(true, true);
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        showsDialog = showsDialog && containerId == 0;
        if (savedInstanceState != null) cancelable = savedInstanceState.getBoolean("android:cancelable", true);
    }

    @Override
    public LayoutInflater onGetLayoutInflater(Bundle savedInstanceState) {
        if (showsDialog && dialog == null && state >= FragmentManager.CREATED) {
            dialog = onCreateDialog(savedInstanceState);
            viewGone = false;
        }
        return super.onGetLayoutInflater(savedInstanceState);
    }

    @Deprecated
    @Override
    public void onActivityCreated(Bundle savedInstanceState) {
        super.onActivityCreated(savedInstanceState);
        if (!showsDialog || dialog == null) return;
        View v = getView();
        if (v != null) {
            if (v.getParent() != null) throw new IllegalStateException("DialogFragment can not be attached to a container view");
            dialog.setContentView(v);
        }
        dialog.setCancelable(cancelable);
        dialog.setOnCancelListener(this);
        dialog.setOnDismissListener(this);
    }

    @Override
    public void onStart() {
        super.onStart();
        if (dialog != null) dialog.show();
    }

    @Override
    public void onStop() {
        super.onStop();
        if (dialog != null) dialog.hide();
    }

    @Override
    public void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (!cancelable) outState.putBoolean("android:cancelable", false);
    }

    @Override
    public void onDestroyView() {
        super.onDestroyView();
        if (dialog == null) return;
        viewGone = true;
        dialog.setOnDismissListener(null);
        dialog.dismiss();
        if (!dismissed) onDismiss(dialog);
        dialog = null;
    }

    @Override public void onAttach(Context context) { super.onAttach(context); }
}
