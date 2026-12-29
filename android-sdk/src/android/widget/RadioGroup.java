package android.widget;

import android.view.View;

public class RadioGroup extends View {
    public interface OnCheckedChangeListener {
        void onCheckedChanged(RadioGroup group, int checkedId);
    }

    private int checkedId = -1;
    private OnCheckedChangeListener listener;

    public void check(int id) {
        this.checkedId = id;
        if (listener != null) listener.onCheckedChanged(this, id);
    }

    public int getCheckedRadioButtonId() {
        return checkedId;
    }

    public void clearCheck() {
        this.checkedId = -1;
    }

    public void setOnCheckedChangeListener(OnCheckedChangeListener listener) {
        this.listener = listener;
    }
}
