package android.widget;

public class CompoundButton extends Button {
    private boolean checked = false;
    private OnCheckedChangeListener checkedChangeListener;

    public interface OnCheckedChangeListener {
        void onCheckedChanged(CompoundButton buttonView, boolean isChecked);
    }

    public boolean isChecked() {
        return checked;
    }

    public void setChecked(boolean checked) {
        boolean changed = (this.checked != checked);
        this.checked = checked;
        if (changed && checkedChangeListener != null) {
            checkedChangeListener.onCheckedChanged(this, this.checked);
        }
    }

    public void setCheckedSilent(boolean checked) {
        this.checked = checked;
    }

    public void setOnCheckedChangeListener(OnCheckedChangeListener listener) {
        this.checkedChangeListener = listener;
    }

    public OnCheckedChangeListener getOnCheckedChangeListener() {
        return this.checkedChangeListener;
    }

    public void triggerCheckedChanged() {
        if (checkedChangeListener != null) {
            checkedChangeListener.onCheckedChanged(this, this.checked);
        }
    }
}
