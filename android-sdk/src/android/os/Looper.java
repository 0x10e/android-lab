package android.os;

import java.util.Iterator;
import java.util.PriorityQueue;

/** A thread's message queue. The main one is driven by LabSession. */
public final class Looper {
    private static final ThreadLocal<Looper> CURRENT = new ThreadLocal<>();
    private static Looper main;

    private final PriorityQueue<Message> queue = new PriorityQueue<>(Message.ORDER);
    private final Thread thread;
    private boolean quit;

    private Looper(Thread thread) {
        this.thread = thread;
    }

    public static void labPrepareMain() {
        main = new Looper(Thread.currentThread());
        CURRENT.set(main);
    }

    public static synchronized Looper getMainLooper() {
        if (main == null) labPrepareMain();
        return main;
    }

    public static Looper myLooper() {
        return CURRENT.get();
    }

    public static void prepare() {
        if (CURRENT.get() != null) throw new RuntimeException("Only one Looper may be created per thread");
        CURRENT.set(new Looper(Thread.currentThread()));
    }

    public static void loop() {
        Looper me = myLooper();
        if (me == null) throw new RuntimeException("No Looper; Looper.prepare() wasn't called on this thread.");
        Message m;
        while ((m = me.labNext(0)) != null) m.labRun();
    }

    public Thread getThread() {
        return thread;
    }

    public boolean isCurrentThread() {
        return Thread.currentThread() == thread;
    }

    public synchronized void quit() {
        quit = true;
        notifyAll();
    }

    public void quitSafely() {
        quit();
    }

    synchronized boolean enqueue(Message m, long when) {
        if (quit) return false;
        m.labSchedule(when);
        queue.add(m);
        notifyAll();
        return true;
    }

    /** An input event from the virtual phone. */
    public void labPostEvent(Runnable r) {
        Message m = Message.labEvent(r);
        enqueue(m, SystemClock.uptimeMillis());
    }

    /** Waits for the next due message; null when the time "until" (0 = never) has come or the looper quit. */
    public synchronized Message labNext(long until) {
        while (true) {
            if (quit) return null;
            long now = SystemClock.uptimeMillis();
            Message m = queue.peek();
            if (m != null && m.labWhen() <= now) return queue.poll();
            if (until != 0 && until <= now) return null;
            long wait = m == null ? Long.MAX_VALUE : m.labWhen() - now;
            if (until != 0) wait = Math.min(wait, until - now);
            try {
                if (wait == Long.MAX_VALUE) wait();
                else wait(Math.max(1, wait));
            } catch (InterruptedException e) {
                // Keep serving the queue.
            }
        }
    }

    /** The next app message that is already due, or null. Input events stay queued. */
    public synchronized Message labNextDue() {
        Message m = queue.peek();
        return m == null || m.labIsEvent() || m.labWhen() > SystemClock.uptimeMillis() ? null : queue.poll();
    }

    synchronized boolean remove(Handler h, Runnable callback, Integer what, Object obj, boolean dry) {
        boolean found = false;
        for (Iterator<Message> it = queue.iterator(); it.hasNext(); ) {
            Message m = it.next();
            if (m.getTarget() != h || m.labIsEvent()) continue;
            if (callback != null && m.getCallback() != callback) continue;
            if (what != null && (m.what != what || m.getCallback() != null)) continue;
            if (obj != null && m.obj != obj) continue;
            found = true;
            if (!dry) it.remove();
        }
        return found;
    }
}
