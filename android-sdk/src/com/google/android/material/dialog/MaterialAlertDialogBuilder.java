package com.google.android.material.dialog;

import android.content.Context;
import android.content.DialogInterface;
import android.view.View;
import androidx.appcompat.app.AlertDialog;

public class MaterialAlertDialogBuilder extends AlertDialog.Builder {
    public MaterialAlertDialogBuilder(Context context) { super(context); }
    public MaterialAlertDialogBuilder(Context context, int overrideThemeResId) { super(context); }

    @Override public MaterialAlertDialogBuilder setTitle(CharSequence title) { super.setTitle(title); return this; }
    @Override public MaterialAlertDialogBuilder setTitle(int titleId) { super.setTitle(titleId); return this; }
    @Override public MaterialAlertDialogBuilder setMessage(CharSequence message) { super.setMessage(message); return this; }
    @Override public MaterialAlertDialogBuilder setMessage(int messageId) { super.setMessage(messageId); return this; }
    @Override public MaterialAlertDialogBuilder setIcon(int iconId) { super.setIcon(iconId); return this; }
    @Override public MaterialAlertDialogBuilder setPositiveButton(CharSequence text, DialogInterface.OnClickListener l) { super.setPositiveButton(text, l); return this; }
    @Override public MaterialAlertDialogBuilder setPositiveButton(int textId, DialogInterface.OnClickListener l) { super.setPositiveButton(textId, l); return this; }
    @Override public MaterialAlertDialogBuilder setNegativeButton(CharSequence text, DialogInterface.OnClickListener l) { super.setNegativeButton(text, l); return this; }
    @Override public MaterialAlertDialogBuilder setNegativeButton(int textId, DialogInterface.OnClickListener l) { super.setNegativeButton(textId, l); return this; }
    @Override public MaterialAlertDialogBuilder setNeutralButton(CharSequence text, DialogInterface.OnClickListener l) { super.setNeutralButton(text, l); return this; }
    @Override public MaterialAlertDialogBuilder setNeutralButton(int textId, DialogInterface.OnClickListener l) { super.setNeutralButton(textId, l); return this; }
    @Override public MaterialAlertDialogBuilder setCancelable(boolean cancelable) { super.setCancelable(cancelable); return this; }
    @Override public MaterialAlertDialogBuilder setItems(CharSequence[] items, DialogInterface.OnClickListener l) { super.setItems(items, l); return this; }
    @Override public MaterialAlertDialogBuilder setView(View view) { super.setView(view); return this; }
    @Override public MaterialAlertDialogBuilder setView(int layoutResId) { super.setView(layoutResId); return this; }
}
