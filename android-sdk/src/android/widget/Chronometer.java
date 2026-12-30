package android.widget;

import android.content.Context;
import android.os.SystemClock;
import android.util.AttributeSet;
import com.lab.LabAttrs;

import java.util.Locale;

public class Chronometer extends TextView {
    private long base = SystemClock.elapsedRealtime();
    private boolean running;
    private boolean down;
    private String format;
    private OnChronometerTickListener listener;

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            if (!running) return;
            update();
            if (listener != null) listener.onChronometerTick(Chronometer.this);
            postDelayed(this, 1000);
        }
    };

    public interface OnChronometerTickListener {
        void onChronometerTick(Chronometer chronometer);
    }

    public Chronometer() {
        this(null, null);
    }

    public Chronometer(Context context) {
        this(context, null);
    }

    public Chronometer(Context context, AttributeSet attrs) {
        super(context, attrs);
        LabAttrs a = LabAttrs.of(attrs);
        if (a != null) format = a.get("android:format");
        if (a != null) down = a.bool("android:countDown", false);
        update();
    }

    public Chronometer(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }
    public Chronometer(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    private void update() {
        long ms = down ? base - SystemClock.elapsedRealtime() : SystemClock.elapsedRealtime() - base;
        long s = Math.abs(ms / 1000);
        String t = s >= 3600 ? String.format(Locale.ROOT, "%d:%02d:%02d", s / 3600, s / 60 % 60, s % 60) : String.format(Locale.ROOT, "%02d:%02d", s / 60, s % 60);
        if (ms <= -1000) t = "-" + t;
        setText(format == null ? t : format.replace("%s", t));
    }

    public void start() {
        if (running) return;
        running = true;
        tick.run();
    }

    public void stop() {
        running = false;
        removeCallbacks(tick);
    }

    public void setBase(long base) { this.base = base; update(); }
    public long getBase() { return base; }
    public void setFormat(String format) { this.format = format; update(); }
    public String getFormat() { return format; }
    public void setCountDown(boolean countDown) { down = countDown; update(); }
    public boolean isCountDown() { return down; }
    public void setOnChronometerTickListener(OnChronometerTickListener listener) { this.listener = listener; }
    public OnChronometerTickListener getOnChronometerTickListener() { return listener; }
}
