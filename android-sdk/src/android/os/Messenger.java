package android.os;

/** Sends messages to a handler, also through the binder of a service. */
public final class Messenger {
    private static final class Target extends Binder {
        private final Handler handler;
        Target(Handler handler) { this.handler = handler; }
    }

    private final Target target;

    public Messenger(Handler target) { this.target = new Target(target); }
    public Messenger(IBinder target) { this.target = (Target) target; }

    public void send(Message message) throws RemoteException {
        Message m = Message.obtain(target.handler, message.what, message.arg1, message.arg2, message.obj);
        m.replyTo = message.replyTo;
        if (message.peekData() != null) m.setData(new Bundle(message.peekData()));
        target.handler.sendMessage(m);
    }

    public IBinder getBinder() { return target; }
    @Override public boolean equals(Object o) { return o instanceof Messenger && ((Messenger) o).target == target; }
    @Override public int hashCode() { return target.hashCode(); }
}
