package com.lab;

import android.app.Dialog;
import android.content.DialogInterface;
import android.widget.AdapterView;
import android.widget.Button;
import android.widget.ListAdapter;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/** Content of an alert dialog: message, list and buttons. */
public final class LabAlert {
    public CharSequence message;
    public List<String> items = new ArrayList<>();
    /** none, single or multi. */
    public String choice = "none";
    public final Set<Integer> checked = new TreeSet<>();
    public DialogInterface.OnClickListener itemListener;
    public DialogInterface.OnMultiChoiceClickListener multiListener;
    private final Map<Integer, CharSequence> texts = new HashMap<>();
    private final Map<Integer, DialogInterface.OnClickListener> listeners = new HashMap<>();
    private final Map<Integer, Button> buttons = new HashMap<>();

    public void button(int which, CharSequence text, DialogInterface.OnClickListener l) {
        texts.put(which, text);
        listeners.put(which, l);
    }

    public String text(int which) {
        Button b = buttons.get(which);
        CharSequence t = b != null ? b.getText() : texts.get(which);
        return t == null ? "" : t.toString();
    }

    public Button getButton(int which) {
        return buttons.get(which);
    }

    /** Creates the real buttons when the dialog is shown. */
    public void show(final Dialog d) {
        for (final int which : new int[]{-1, -2, -3}) {
            if (texts.get(which) == null || buttons.containsKey(which)) continue;
            Button b = new Button(d.getContext());
            b.setText(texts.get(which));
            b.setOnClickListener(v -> {
                DialogInterface.OnClickListener l = listeners.get(which);
                if (l != null) l.onClick(d, which);
                d.dismiss();
            });
            buttons.put(which, b);
        }
    }

    public void click(Dialog d, int which) {
        Button b = buttons.get(which);
        if (b != null && b.isEnabled()) b.performClick();
    }

    public void item(Dialog d, int index) {
        if (index < 0 || index >= items.size()) return;
        if (choice.equals("multi")) {
            boolean on = !checked.remove(index);
            if (on) checked.add(index);
            if (multiListener != null) multiListener.onClick(d, index, on);
            return;
        }
        if (choice.equals("single")) {
            checked.clear();
            checked.add(index);
        }
        if (itemListener != null) itemListener.onClick(d, index);
        if (choice.equals("none")) d.dismiss();
    }

    public void setItems(CharSequence[] list) {
        items = new ArrayList<>();
        if (list != null) for (CharSequence c : list) items.add(String.valueOf(c));
    }

    public void setAdapter(ListAdapter a) {
        items = AdapterView.labTexts(a);
    }
}
