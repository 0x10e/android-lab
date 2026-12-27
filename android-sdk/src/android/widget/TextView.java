package android.widget;

import android.text.Editable;
import android.view.View;

public class TextView extends View {
    private Editable text = new Editable("");
    private String hint = "";
    private int textColor = 0;
    private float textSize = 16f;

    public Editable getText() {
        return text;
    }

    public void setText(CharSequence text) {
        this.text = new Editable(text == null ? "" : text.toString());
    }

    public void setText(int resId) {
        this.text = new Editable(String.valueOf(resId));
    }

    public void append(CharSequence more) {
        this.text.append(more == null ? "" : more.toString());
    }

    public String getHint() {
        return hint;
    }

    public void setHint(CharSequence hint) {
        this.hint = hint == null ? "" : hint.toString();
    }

    public int getTextColor() {
        return textColor;
    }

    public void setTextColor(int color) {
        this.textColor = color;
    }

    public float getTextSize() {
        return textSize;
    }

    public void setTextSize(float size) {
        this.textSize = size;
    }
}
