package android.view;

import com.lab.LabRuntime;

import java.util.HashMap;
import java.util.Map;

public final class Choreographer {
    private static final Choreographer ONE = new Choreographer();

    private final Map<FrameCallback, Runnable> waiting = new HashMap<>();

    public interface FrameCallback {
        void doFrame(long frameTimeNanos);
    }

    public static Choreographer getInstance() { return ONE; }
    public void postFrameCallback(FrameCallback callback) { postFrameCallbackDelayed(callback, 0); }

    public void postFrameCallbackDelayed(FrameCallback callback, long delayMillis) {
        Runnable r = () -> { waiting.remove(callback); callback.doFrame(System.nanoTime()); };
        waiting.put(callback, r);
        LabRuntime.handler().postDelayed(r, 16 + delayMillis);
    }

    public void removeFrameCallback(FrameCallback callback) {
        Runnable r = waiting.remove(callback);
        if (r != null) LabRuntime.handler().removeCallbacks(r);
    }
}
