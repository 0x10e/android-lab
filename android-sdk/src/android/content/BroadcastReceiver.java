package android.content;

import android.os.Bundle;
import android.os.IBinder;
import com.lab.LabBackground;
import com.lab.LabRuntime;

public abstract class BroadcastReceiver {
    /** The answer of a receiver that works on after onReceive(). */
    public static class PendingResult {
        private int code;
        private String data;
        private Bundle extras;
        private boolean abort;
        private final boolean ordered;
        private Runnable next;

        public PendingResult(int code, String data, Bundle extras, boolean ordered, Runnable next) {
            this.code = code;
            this.data = data;
            this.extras = extras;
            this.ordered = ordered;
            this.next = next;
        }

        public final void setResultCode(int code) { this.code = code; }
        public final int getResultCode() { return code; }
        public final void setResultData(String data) { this.data = data; }
        public final String getResultData() { return data; }
        public final void setResultExtras(Bundle extras) { this.extras = extras; }
        public final Bundle getResultExtras(boolean makeMap) { if (extras == null && makeMap) extras = new Bundle(); return extras; }
        public final void setResult(int code, String data, Bundle extras) { this.code = code; this.data = data; this.extras = extras; }
        public final boolean getAbortBroadcast() { return abort; }
        public final void abortBroadcast() { abort = true; }
        public final void clearAbortBroadcast() { abort = false; }

        public final void finish() {
            Runnable r = next;
            if (r == null) throw new IllegalStateException("Broadcast already finished");
            next = null;
            LabRuntime.handler().post(r);
        }
    }

    private PendingResult pending;
    private boolean initial;

    public abstract void onReceive(Context context, Intent intent);

    /** False when the receiver finishes later by itself (goAsync). */
    public final boolean labReceive(Context context, Intent intent, PendingResult result) {
        pending = result;
        onReceive(context, intent);
        boolean done = pending != null;
        pending = null;
        return done;
    }

    /** The last value of a sticky broadcast, right after the receiver was registered. */
    public final void labReceiveSticky(Context context, Intent intent) {
        initial = true;
        labReceive(context, intent, new PendingResult(0, null, null, false, () -> { }));
        initial = false;
    }

    public final PendingResult goAsync() {
        PendingResult r = pending;
        pending = null;
        return r;
    }

    public IBinder peekService(Context myContext, Intent service) { return LabBackground.peek(service); }

    private void check() {
        if (pending == null) throw new IllegalStateException("Call while result is not pending");
        if (!pending.ordered) LabRuntime.log("E", "BroadcastReceiver", "BroadcastReceiver trying to return result during a non-ordered broadcast");
    }

    public final boolean isOrderedBroadcast() { return pending != null && pending.ordered; }
    public final boolean isInitialStickyBroadcast() { return initial; }
    public final void setOrderedHint(boolean isOrdered) { }
    public final void setResultCode(int code) { check(); pending.code = code; }
    public final int getResultCode() { return pending == null ? 0 : pending.code; }
    public final void setResultData(String data) { check(); pending.data = data; }
    public final String getResultData() { return pending == null ? null : pending.data; }
    public final void setResultExtras(Bundle extras) { check(); pending.extras = extras; }
    public final Bundle getResultExtras(boolean makeMap) { return pending == null ? null : pending.getResultExtras(makeMap); }
    public final void setResult(int code, String data, Bundle extras) { check(); pending.setResult(code, data, extras); }
    public final boolean getAbortBroadcast() { return pending != null && pending.abort; }
    public final void abortBroadcast() { check(); pending.abort = true; }
    public final void clearAbortBroadcast() { if (pending != null) pending.abort = false; }
}
