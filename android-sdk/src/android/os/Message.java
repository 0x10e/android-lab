package android.os;

import java.util.Comparator;

public final class Message {
    static final Comparator<Message> ORDER = Comparator.comparingLong((Message m) -> m.when).thenComparingLong(m -> m.order);
    private static long sequence;

    public int what;
    public int arg1;
    public int arg2;
    public Object obj;
    /** Where an answer goes. */
    public Messenger replyTo;
    private Bundle data;
    private Handler target;
    private Runnable callback;
    private boolean event;
    private long when;
    private long order;

    static Message labEvent(Runnable r) {
        Message m = new Message();
        m.callback = r;
        m.event = true;
        return m;
    }

    void labSchedule(long when) {
        this.when = when;
        synchronized (Message.class) {
            order = when == 0 ? -(++sequence) : ++sequence;
        }
    }

    public boolean labIsEvent() { return event; }
    public long labWhen() { return when; }

    public void labRun() {
        if (target != null) target.dispatchMessage(this);
        else if (callback != null) callback.run();
    }

    public static Message obtain() { return new Message(); }

    public static Message obtain(Handler h) {
        Message m = new Message();
        m.target = h;
        return m;
    }

    public static Message obtain(Handler h, Runnable callback) {
        Message m = obtain(h);
        m.callback = callback;
        return m;
    }

    public static Message obtain(Handler h, int what) { return obtain(h, what, 0, 0, null); }
    public static Message obtain(Handler h, int what, Object obj) { return obtain(h, what, 0, 0, obj); }
    public static Message obtain(Handler h, int what, int arg1, int arg2) { return obtain(h, what, arg1, arg2, null); }

    public static Message obtain(Handler h, int what, int arg1, int arg2, Object obj) {
        Message m = obtain(h);
        m.what = what;
        m.arg1 = arg1;
        m.arg2 = arg2;
        m.obj = obj;
        return m;
    }

    public void setTarget(Handler target) { this.target = target; }
    public Handler getTarget() { return target; }
    public Runnable getCallback() { return callback; }
    public void sendToTarget() { target.sendMessage(this); }
    public void setData(Bundle data) { this.data = data; }
    public Bundle peekData() { return data; }
    public long getWhen() { return when; }
    public void recycle() { }
    public void setAsynchronous(boolean async) { }
    public boolean isAsynchronous() { return false; }

    public Bundle getData() {
        if (data == null) data = new Bundle();
        return data;
    }
}
