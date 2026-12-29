package android.os;

public abstract class Vibrator {
    public static Vibrator labCreate() {
        return new Vibrator() { };
    }

    public boolean hasVibrator() { return true; }
    public void vibrate(long milliseconds) { }
    public void vibrate(long[] pattern, int repeat) { }
    public void vibrate(VibrationEffect vibe) { }
    public void cancel() { }
}
