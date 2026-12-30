package android.widget;

import android.content.Context;
import android.text.Editable;
import android.util.AttributeSet;

public class EditText extends TextView {
    public EditText() {
        this(null, null);
    }

    public EditText(String initialText) {
        this();
        setText(initialText);
    }

    public EditText(Context context) {
        this(context, null);
    }

    public EditText(Context context, AttributeSet attrs) {
        super(context, attrs);
        labClickableByDefault();
    }

    public EditText(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    public EditText(Context context, AttributeSet attrs, int defStyleAttr) {
        this(context, attrs);
    }

    @Override
    protected boolean labEditable() {
        return true;
    }

    @Override
    public Editable getText() {
        return (Editable) super.getText();
    }

    public void setSelection(int index) { labSelect(index, index); }
    public void setSelection(int start, int stop) { labSelect(start, stop); }
    public void selectAll() { labSelect(0, length()); }
}
