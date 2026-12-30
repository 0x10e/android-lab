package android.os;

import java.util.ArrayList;
import java.util.List;

public class RemoteCallbackList<E extends IInterface> {
    private final List<E> items = new ArrayList<>();
    private final List<Object> cookies = new ArrayList<>();

    public boolean register(E callback) { return register(callback, null); }
    public synchronized boolean register(E callback, Object cookie) { return items.add(callback) && cookies.add(cookie); }

    public synchronized boolean unregister(E callback) {
        int i = items.indexOf(callback);
        if (i < 0) return false;
        items.remove(i);
        cookies.remove(i);
        return true;
    }

    public void onCallbackDied(E callback) { }
    public void onCallbackDied(E callback, Object cookie) { onCallbackDied(callback); }
    public synchronized int beginBroadcast() { return items.size(); }
    public synchronized E getBroadcastItem(int index) { return items.get(index); }
    public synchronized Object getBroadcastCookie(int index) { return cookies.get(index); }
    public void finishBroadcast() { }
    public synchronized int getRegisteredCallbackCount() { return items.size(); }
    public synchronized void kill() { items.clear(); cookies.clear(); }
}
