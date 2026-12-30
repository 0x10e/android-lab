package android.os;

/** A thread with its own message queue. */
public class HandlerThread extends Thread {
    private Looper looper;

    public HandlerThread(String name) {
        super(name);
        setDaemon(true);
    }

    public HandlerThread(String name, int priority) { this(name); }

    protected void onLooperPrepared() { }

    @Override
    public void run() {
        Looper.prepare();
        synchronized (this) {
            looper = Looper.myLooper();
            notifyAll();
        }
        onLooperPrepared();
        Looper.loop();
    }

    public Looper getLooper() {
        if (!isAlive()) return null;
        synchronized (this) {
            while (isAlive() && looper == null) {
                try { wait(); } catch (InterruptedException e) { /* the looper is on its way */ }
            }
        }
        return looper;
    }

    public Handler getThreadHandler() { return new Handler(getLooper()); }
    public int getThreadId() { return (int) getId(); }

    public boolean quit() {
        Looper l = getLooper();
        if (l == null) return false;
        l.quit();
        return true;
    }

    public boolean quitSafely() {
        Looper l = getLooper();
        if (l == null) return false;
        l.quitSafely();
        return true;
    }
}
