package android.os;

public abstract class CountDownTimer {
    private final long future;
    private final long interval;
    private final Handler handler;
    private long stopAt;
    private boolean cancelled;

    private final Runnable tick = new Runnable() {
        @Override
        public void run() {
            if (cancelled) return;
            long left = stopAt - SystemClock.elapsedRealtime();
            if (left <= 0) {
                onFinish();
                return;
            }
            long started = SystemClock.elapsedRealtime();
            onTick(left);
            long spent = SystemClock.elapsedRealtime() - started;
            long delay = left < interval ? Math.max(0, left - spent) : interval - spent;
            while (delay < 0) delay += interval;
            if (!cancelled) handler.postDelayed(this, delay);
        }
    };

    public CountDownTimer(long millisInFuture, long countDownInterval) {
        future = millisInFuture;
        interval = Math.max(1, countDownInterval);
        handler = new Handler(Looper.myLooper() != null ? Looper.myLooper() : Looper.getMainLooper());
    }

    public abstract void onTick(long millisUntilFinished);

    public abstract void onFinish();

    public final synchronized void cancel() {
        cancelled = true;
        handler.removeCallbacks(tick);
    }

    public final synchronized CountDownTimer start() {
        handler.removeCallbacks(tick);
        cancelled = false;
        if (future <= 0) {
            onFinish();
            return this;
        }
        stopAt = SystemClock.elapsedRealtime() + future;
        handler.post(tick);
        return this;
    }
}
