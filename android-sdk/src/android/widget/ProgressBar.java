package android.widget;

import android.view.View;

public class ProgressBar extends View {
    private int max = 100;
    private int progress = 0;

    public int getMax() {
        return max;
    }

    public void setMax(int max) {
        this.max = Math.max(1, max);
        if (progress > this.max) progress = this.max;
    }

    public int getProgress() {
        return progress;
    }

    public void setProgress(int progress) {
        this.progress = Math.max(0, Math.min(this.max, progress));
    }
}
