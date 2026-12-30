package androidx.localbroadcastmanager.content;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import com.lab.LabRuntime;

import java.util.ArrayList;
import java.util.List;

/** Broadcasts that stay inside the app. */
@Deprecated
public final class LocalBroadcastManager {
    private static LocalBroadcastManager instance;
    private final List<Object[]> receivers = new ArrayList<>();
    private final Context context;

    private LocalBroadcastManager(Context context) { this.context = context; }

    public static synchronized LocalBroadcastManager getInstance(Context context) {
        if (instance == null) instance = new LocalBroadcastManager(context.getApplicationContext());
        return instance;
    }

    public void registerReceiver(BroadcastReceiver receiver, IntentFilter filter) { synchronized (receivers) { receivers.add(new Object[]{receiver, filter}); } }
    public void unregisterReceiver(BroadcastReceiver receiver) { synchronized (receivers) { receivers.removeIf(r -> r[0] == receiver); } }

    private List<BroadcastReceiver> matching(Intent intent) {
        List<BroadcastReceiver> out = new ArrayList<>();
        synchronized (receivers) { for (Object[] r : receivers) if (((IntentFilter) r[1]).labMatches(intent) && !out.contains(r[0])) out.add((BroadcastReceiver) r[0]); }
        return out;
    }

    public boolean sendBroadcast(Intent intent) {
        List<BroadcastReceiver> list = matching(intent);
        if (list.isEmpty()) return false;
        LabRuntime.handler().post(() -> deliver(list, intent));
        return true;
    }

    public void sendBroadcastSync(Intent intent) { deliver(matching(intent), intent); }

    private void deliver(List<BroadcastReceiver> list, Intent intent) {
        for (BroadcastReceiver r : list) {
            synchronized (receivers) { if (receivers.stream().noneMatch(x -> x[0] == r)) continue; }
            r.onReceive(context, intent);
        }
    }
}
