package android.widget;

import android.app.Dialog;
import android.content.Context;
import android.view.Menu;
import android.view.MenuInflater;
import android.view.MenuItem;
import android.view.View;
import com.lab.LabMenu;

/** Shown as a list dialog. */
public class PopupMenu {
    private final Context context;
    private final LabMenu menu;
    private OnMenuItemClickListener listener;
    private OnDismissListener dismissListener;
    private Dialog dialog;

    public interface OnMenuItemClickListener {
        boolean onMenuItemClick(MenuItem item);
    }

    public interface OnDismissListener {
        void onDismiss(PopupMenu menu);
    }

    public PopupMenu(Context context, View anchor) {
        this(context, anchor, 0);
    }

    public PopupMenu(Context context, View anchor, int gravity) {
        this.context = context;
        menu = new LabMenu(context);
    }

    public Menu getMenu() { return menu; }
    public MenuInflater getMenuInflater() { return new MenuInflater(context); }
    public void inflate(int menuRes) { menu.inflate(menuRes); }
    public void setOnMenuItemClickListener(OnMenuItemClickListener listener) { this.listener = listener; }
    public void setOnDismissListener(OnDismissListener listener) { dismissListener = listener; }
    public void dismiss() { if (dialog != null) dialog.dismiss(); }

    public void show() {
        dialog = menu.show(context, null, item -> listener != null && listener.onMenuItemClick(item));
        dialog.setOnDismissListener(d -> { if (dismissListener != null) dismissListener.onDismiss(this); });
    }
}
