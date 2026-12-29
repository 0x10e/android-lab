package androidx.appcompat.app;

import android.app.Dialog;
import android.content.Context;
import android.content.DialogInterface;
import android.graphics.drawable.Drawable;
import android.view.LayoutInflater;
import android.view.View;
import android.widget.AdapterView;
import android.widget.Button;
import android.widget.ListAdapter;
import com.lab.LabAlert;
import com.lab.LabHost;
import com.lab.LabRuntime;

public class AlertDialog extends Dialog implements DialogInterface {
    protected AlertDialog(Context context) {
        super(context);
        labAlert = new LabAlert();
    }

    protected AlertDialog(Context context, int themeResId) {
        this(context);
    }

    public Button getButton(int whichButton) { return labAlert.getButton(whichButton); }
    public void setMessage(CharSequence message) { labAlert.message = message; }
    public void setIcon(int resId) { }
    public void setIcon(Drawable icon) { }
    public void setView(View view) { setContentView(view); }
    public void setButton(int whichButton, CharSequence text, OnClickListener listener) { labAlert.button(whichButton, text, listener); }

    public static class Builder {
        private final Context context;
        private final AlertDialog d;

        public Builder(Context context) {
            this.context = context;
            d = new AlertDialog(context);
        }

        public Builder(Context context, int themeResId) {
            this(context);
        }

        private CharSequence text(int id) {
            return LabRuntime.active ? context.getString(id) : LabHost.labText(id);
        }

        private CharSequence[] array(int id) {
            return context.getResources().getTextArray(id);
        }

        public Context getContext() { return context; }
        public Builder setTitle(CharSequence title) { d.setTitle(title); return this; }
        public Builder setTitle(int titleId) { return setTitle(text(titleId)); }
        public Builder setCustomTitle(View customTitleView) { return this; }
        public Builder setMessage(CharSequence message) { d.setMessage(message); return this; }
        public Builder setMessage(int messageId) { return setMessage(text(messageId)); }
        public Builder setIcon(int iconId) { return this; }
        public Builder setIcon(Drawable icon) { return this; }

        public Builder setPositiveButton(CharSequence text, DialogInterface.OnClickListener listener) {
            d.labAlert.button(DialogInterface.BUTTON_POSITIVE, text == null ? "OK" : text, listener);
            return this;
        }

        public Builder setPositiveButton(int textId, DialogInterface.OnClickListener listener) { return setPositiveButton(text(textId), listener); }

        public Builder setNegativeButton(CharSequence text, DialogInterface.OnClickListener listener) {
            d.labAlert.button(DialogInterface.BUTTON_NEGATIVE, text == null ? "Cancel" : text, listener);
            return this;
        }

        public Builder setNegativeButton(int textId, DialogInterface.OnClickListener listener) { return setNegativeButton(text(textId), listener); }

        public Builder setNeutralButton(CharSequence text, DialogInterface.OnClickListener listener) {
            d.labAlert.button(DialogInterface.BUTTON_NEUTRAL, text, listener);
            return this;
        }

        public Builder setNeutralButton(int textId, DialogInterface.OnClickListener listener) { return setNeutralButton(text(textId), listener); }
        public Builder setCancelable(boolean cancelable) { d.setCancelable(cancelable); return this; }
        public Builder setOnCancelListener(DialogInterface.OnCancelListener l) { d.setOnCancelListener(l); return this; }
        public Builder setOnDismissListener(DialogInterface.OnDismissListener l) { d.setOnDismissListener(l); return this; }
        public Builder setOnKeyListener(DialogInterface.OnKeyListener l) { return this; }

        public Builder setItems(CharSequence[] items, DialogInterface.OnClickListener listener) {
            d.labAlert.setItems(items);
            d.labAlert.itemListener = listener;
            return this;
        }

        public Builder setItems(int itemsId, DialogInterface.OnClickListener listener) { return setItems(array(itemsId), listener); }

        public Builder setAdapter(ListAdapter adapter, DialogInterface.OnClickListener listener) {
            d.labAlert.setAdapter(adapter);
            d.labAlert.itemListener = listener;
            return this;
        }

        public Builder setSingleChoiceItems(CharSequence[] items, int checkedItem, DialogInterface.OnClickListener listener) {
            setItems(items, listener);
            d.labAlert.choice = "single";
            if (checkedItem >= 0) d.labAlert.checked.add(checkedItem);
            return this;
        }

        public Builder setSingleChoiceItems(int itemsId, int checkedItem, DialogInterface.OnClickListener listener) {
            return setSingleChoiceItems(array(itemsId), checkedItem, listener);
        }

        public Builder setSingleChoiceItems(ListAdapter adapter, int checkedItem, DialogInterface.OnClickListener listener) {
            return setSingleChoiceItems(AdapterView.labTexts(adapter).toArray(new CharSequence[0]), checkedItem, listener);
        }

        public Builder setMultiChoiceItems(CharSequence[] items, boolean[] checkedItems, DialogInterface.OnMultiChoiceClickListener listener) {
            d.labAlert.setItems(items);
            d.labAlert.choice = "multi";
            d.labAlert.multiListener = (dialog, which, on) -> {
                if (checkedItems != null) checkedItems[which] = on;
                if (listener != null) listener.onClick(dialog, which, on);
            };
            for (int i = 0; checkedItems != null && i < checkedItems.length; i++) if (checkedItems[i]) d.labAlert.checked.add(i);
            return this;
        }

        public Builder setMultiChoiceItems(int itemsId, boolean[] checkedItems, DialogInterface.OnMultiChoiceClickListener listener) {
            return setMultiChoiceItems(array(itemsId), checkedItems, listener);
        }

        public Builder setView(View view) { d.setView(view); return this; }
        public Builder setView(int layoutResId) { return setView(LayoutInflater.from(context).inflate(layoutResId, null)); }
        public AlertDialog create() { return d; }

        public AlertDialog show() {
            AlertDialog dialog = create();
            dialog.show();
            return dialog;
        }
    }
}
