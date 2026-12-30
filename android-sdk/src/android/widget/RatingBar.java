package android.widget;

import android.content.Context;
import android.util.AttributeSet;
import com.lab.LabAttrs;
import com.lab.LabFormat;

public class RatingBar extends AbsSeekBar {
    private int stars = 5;
    private float step = 0.5f;
    private float rating;
    private boolean indicator;
    private OnRatingBarChangeListener listener;

    public interface OnRatingBarChangeListener {
        void onRatingChanged(RatingBar ratingBar, float rating, boolean fromUser);
    }

    public RatingBar() {
        this(null, null);
    }

    public RatingBar(Context context) {
        this(context, null);
    }

    public RatingBar(Context context, AttributeSet attrs) {
        super(context, attrs);
        LabAttrs a = LabAttrs.of(attrs);
        if (a == null) return;
        stars = a.integer("android:numStars", 5);
        step = a.number("android:stepSize", 0.5f);
        rating = a.number("android:rating", 0f);
        indicator = a.bool("android:isIndicator", false);
    }

    public RatingBar(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }
    public RatingBar(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    private void set(float value, boolean fromUser) {
        float r = Math.max(0, Math.min(stars, Math.round(value / step) * step));
        if (r == rating) return;
        rating = r;
        labAttr("android:rating", LabFormat.number(r));
        if (listener != null) listener.onRatingChanged(this, r, fromUser);
    }

    public void labRate(float value) { if (!indicator) set(value, true); }
    public void setRating(float rating) { set(rating, false); }
    public float getRating() { return rating; }
    public int getNumStars() { return stars; }
    public void setNumStars(int numStars) { stars = Math.max(1, numStars); labAttr("android:numStars", String.valueOf(stars)); }
    public float getStepSize() { return step; }
    public void setStepSize(float stepSize) { if (stepSize > 0) step = stepSize; labAttr("android:stepSize", LabFormat.number(step)); }
    public boolean isIndicator() { return indicator; }
    public void setIsIndicator(boolean isIndicator) { indicator = isIndicator; labAttr("android:isIndicator", String.valueOf(isIndicator)); }
    public void setOnRatingBarChangeListener(OnRatingBarChangeListener listener) { this.listener = listener; }

    @Override
    public Object labSaveState() {
        return rating;
    }

    @Override
    public void labRestoreState(Object state) {
        if (state instanceof Float) setRating((Float) state);
    }
}
