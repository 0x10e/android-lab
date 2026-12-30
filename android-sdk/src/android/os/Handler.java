package android.os;

import com.lab.LabRuntime;

public class Handler {
    private final Looper looper;
    private final Callback callback;

    public interface Callback {
        boolean handleMessage(Message msg);
    }

    public Handler() {
        this(current(), null);
    }

    public Handler(Callback callback) {
        this(current(), callback);
    }

    public Handler(Looper looper) {
        this(looper, null);
    }

    public Handler(Looper looper, Callback callback) {
        if (looper == null) throw new NullPointerException("Attempt to read from field 'android.os.MessageQueue android.os.Looper.mQueue' on a null object reference");
        this.looper = looper;
        this.callback = callback;
    }

    public static Handler createAsync(Looper looper) { return new Handler(looper); }
    public static Handler createAsync(Looper looper, Callback callback) { return new Handler(looper, callback); }

    private static Looper current() {
        Looper l = Looper.myLooper();
        if (l == null && !LabRuntime.active) return Looper.getMainLooper();
        if (l == null) throw new RuntimeException("Can't create handler inside thread " + Thread.currentThread() + " that has not called Looper.prepare()");
        return l;
    }

    public void handleMessage(Message msg) {
    }

    public void dispatchMessage(Message msg) {
        if (msg.getCallback() != null) msg.getCallback().run();
        else if (callback == null || !callback.handleMessage(msg)) handleMessage(msg);
    }

    public final Looper getLooper() { return looper; }
    public final boolean post(Runnable r) { return postDelayed(r, 0); }
    public final boolean postDelayed(Runnable r, long delayMillis) { return sendMessageDelayed(Message.obtain(this, r), delayMillis); }
    public final boolean postAtTime(Runnable r, long uptimeMillis) { return sendMessageAtTime(Message.obtain(this, r), uptimeMillis); }
    public final boolean postAtFrontOfQueue(Runnable r) { return sendMessageAtTime(Message.obtain(this, r), 0); }
    public final boolean sendMessage(Message msg) { return sendMessageDelayed(msg, 0); }
    public final boolean sendMessageAtFrontOfQueue(Message msg) { return sendMessageAtTime(msg, 0); }
    public final boolean sendEmptyMessage(int what) { return sendEmptyMessageDelayed(what, 0); }
    public final boolean sendEmptyMessageDelayed(int what, long delayMillis) { return sendMessageDelayed(obtainMessage(what), delayMillis); }
    public final boolean sendEmptyMessageAtTime(int what, long uptimeMillis) { return sendMessageAtTime(obtainMessage(what), uptimeMillis); }
    public final boolean sendMessageDelayed(Message msg, long delayMillis) { return sendMessageAtTime(msg, SystemClock.uptimeMillis() + Math.max(0, delayMillis)); }

    public boolean sendMessageAtTime(Message msg, long uptimeMillis) {
        msg.setTarget(this);
        return looper.enqueue(msg, uptimeMillis);
    }

    public final Message obtainMessage() { return Message.obtain(this); }
    public final Message obtainMessage(int what) { return Message.obtain(this, what); }
    public final Message obtainMessage(int what, Object obj) { return Message.obtain(this, what, obj); }
    public final Message obtainMessage(int what, int arg1, int arg2) { return Message.obtain(this, what, arg1, arg2); }
    public final Message obtainMessage(int what, int arg1, int arg2, Object obj) { return Message.obtain(this, what, arg1, arg2, obj); }
    public final void removeCallbacks(Runnable r) { if (r != null) looper.remove(this, r, null, null, false); }
    public final void removeCallbacksAndMessages(Object token) { looper.remove(this, null, null, token, false); }
    public final void removeMessages(int what) { looper.remove(this, null, what, null, false); }
    public final void removeMessages(int what, Object object) { looper.remove(this, null, what, object, false); }
    public final boolean hasMessages(int what) { return looper.remove(this, null, what, null, true); }
    public final boolean hasCallbacks(Runnable r) { return r != null && looper.remove(this, r, null, null, true); }
}
