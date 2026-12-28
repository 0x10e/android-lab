package android.widget;

public class SeekBar extends ProgressBar {
    private OnSeekBarChangeListener listener;

    public interface OnSeekBarChangeListener {
        void onProgressChanged(SeekBar seekBar, int progress, boolean fromUser);
        void onStartTrackingTouch(SeekBar seekBar);
        void onStopTrackingTouch(SeekBar seekBar);
    }

    public void setOnSeekBarChangeListener(OnSeekBarChangeListener l) {
        this.listener = l;
    }

    public void setProgressFromUser(int progress) {
        setProgress(progress);
        if (listener != null) {
            listener.onProgressChanged(this, getProgress(), true);
        }
    }
}
