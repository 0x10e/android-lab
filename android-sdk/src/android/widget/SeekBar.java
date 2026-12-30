package android.widget;

import android.content.Context;
import android.util.AttributeSet;
import com.lab.LabRuntime;

public class SeekBar extends AbsSeekBar {
    private OnSeekBarChangeListener listener;

    public interface OnSeekBarChangeListener {
        void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser);
        void onStartTrackingTouch(SeekBar seekBar);
        void onStopTrackingTouch(SeekBar seekBar);
    }

    public SeekBar() { super(); }
    public SeekBar(Context context) { super(context); }
    public SeekBar(Context context, AttributeSet attrs) { super(context, attrs); }
    public SeekBar(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }
    public SeekBar(Context context, AttributeSet attrs, int defStyleAttr) { super(context, attrs); }

    public void setOnSeekBarChangeListener(OnSeekBarChangeListener l) {
        this.listener = l;
    }

    @Override
    boolean labProgress(int value, boolean fromUser) {
        boolean changed = super.labProgress(value, fromUser);
        if (changed && listener != null && LabRuntime.active) listener.onProgressChanged(this, getProgress(), fromUser);
        return changed;
    }

    public void setProgressFromUser(int progress) {
        if (LabRuntime.active) {
            if (listener != null) listener.onStartTrackingTouch(this);
            labProgress(progress, true);
            if (listener != null) listener.onStopTrackingTouch(this);
            return;
        }
        setProgress(progress);
        if (listener != null) {
            listener.onProgressChanged(this, getProgress(), true);
        }
    }
}
