package android.app;

import android.content.Context;
import android.content.Intent;
import android.content.IntentSender;
import android.os.Bundle;
import android.os.Handler;
import android.os.Parcel;
import android.os.Parcelable;
import com.lab.LabBackground;
import com.lab.LabPermissions;
import com.lab.LabRuntime;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** An intent that somebody else may send later in the name of this app. */
public final class PendingIntent implements Parcelable {
    public static final int FLAG_ONE_SHOT = 1 << 30;
    public static final int FLAG_NO_CREATE = 1 << 29;
    public static final int FLAG_CANCEL_CURRENT = 1 << 28;
    public static final int FLAG_UPDATE_CURRENT = 1 << 27;
    public static final int FLAG_IMMUTABLE = 1 << 26;
    public static final int FLAG_MUTABLE = 1 << 25;

    public static class CanceledException extends android.util.AndroidException {
        public CanceledException() { }
        public CanceledException(String name) { super(name); }
        public CanceledException(Exception cause) { super(cause); }
    }

    public interface OnFinished { void onSendFinished(PendingIntent pendingIntent, Intent intent, int resultCode, String resultData, Bundle resultExtras); }

    private static final List<PendingIntent> KNOWN = new ArrayList<>();

    private final String kind;
    private final int code;
    private final int flags;
    private Intent[] intents;
    private boolean canceled;

    private PendingIntent(String kind, int code, int flags, Intent[] intents) {
        this.kind = kind;
        this.code = code;
        this.flags = flags;
        this.intents = intents;
    }

    private static PendingIntent get(Context c, String kind, int code, int flags, Intent... given) {
        if (c == null) throw new NullPointerException("Attempt to invoke virtual method 'java.lang.String android.content.Context.getPackageName()' on a null object reference");
        boolean fixed = (flags & FLAG_IMMUTABLE) != 0, open = (flags & FLAG_MUTABLE) != 0;
        if (fixed && open) throw new IllegalArgumentException("Cannot set both FLAG_IMMUTABLE and FLAG_MUTABLE for PendingIntent");
        if (!fixed && !open && LabPermissions.target() >= 31)
            throw new IllegalArgumentException(LabRuntime.packageName + ": Targeting S+ (version 31 and above) requires that one of FLAG_IMMUTABLE or FLAG_MUTABLE be specified when creating a PendingIntent.\nStrongly consider using FLAG_IMMUTABLE, only use FLAG_MUTABLE if some functionality depends on the PendingIntent being mutable, e.g. if it needs to be used with inline replies or bubbles.");
        Intent[] intents = new Intent[given.length];
        for (int i = 0; i < given.length; i++) {
            intents[i] = new Intent(given[i]);
            intents[i].labCopyExtras();
        }
        if (open && LabPermissions.target() >= 34 && intents[0].getComponent() == null && intents[0].getPackage() == null && (flags & FLAG_NO_CREATE) == 0)
            throw new IllegalArgumentException(LabRuntime.packageName + ": Targeting U+ (version 34 and above) disallows creating or retrieving a PendingIntent with FLAG_MUTABLE, an implicit Intent within and without FLAG_NO_CREATE and FLAG_ALLOW_UNSAFE_IMPLICIT_INTENT for security reasons. To retrieve an already existing PendingIntent, use FLAG_NO_CREATE, however, to create a new PendingIntent with an implicit Intent use FLAG_IMMUTABLE.");
        synchronized (KNOWN) {
            PendingIntent found = null;
            for (PendingIntent p : KNOWN)
                if (!p.canceled && p.kind.equals(kind) && p.code == code && p.intents.length == intents.length && p.intents[p.intents.length - 1].filterEquals(intents[intents.length - 1])) found = p;
            if ((flags & FLAG_NO_CREATE) != 0) return found;
            if (found != null && (flags & FLAG_CANCEL_CURRENT) != 0) {
                found.cancel();
                found = null;
            }
            if (found != null) {
                if ((flags & FLAG_UPDATE_CURRENT) != 0) for (int i = 0; i < intents.length; i++) found.intents[i].replaceExtras(intents[i]);
                return found;
            }
            PendingIntent p = new PendingIntent(kind, code, flags, intents);
            KNOWN.add(p);
            return p;
        }
    }

    public static PendingIntent getActivity(Context context, int requestCode, Intent intent, int flags) { return get(context, "activity", requestCode, flags, intent); }
    public static PendingIntent getActivity(Context context, int requestCode, Intent intent, int flags, Bundle options) { return get(context, "activity", requestCode, flags, intent); }
    public static PendingIntent getActivities(Context context, int requestCode, Intent[] intents, int flags) { return get(context, "activity", requestCode, flags, intents); }
    public static PendingIntent getActivities(Context context, int requestCode, Intent[] intents, int flags, Bundle options) { return get(context, "activity", requestCode, flags, intents); }
    public static PendingIntent getBroadcast(Context context, int requestCode, Intent intent, int flags) { return get(context, "broadcast", requestCode, flags, intent); }
    public static PendingIntent getService(Context context, int requestCode, Intent intent, int flags) { return get(context, "service", requestCode, flags, intent); }
    public static PendingIntent getForegroundService(Context context, int requestCode, Intent intent, int flags) { return get(context, "foreground", requestCode, flags, intent); }

    public void cancel() {
        canceled = true;
        synchronized (KNOWN) { KNOWN.remove(this); }
    }

    public void send() throws CanceledException { send(null, 0, null, null, null); }
    public void send(int code) throws CanceledException { send(null, code, null, null, null); }
    public void send(Context context, int code, Intent intent) throws CanceledException { send(context, code, intent, null, null); }

    public void send(Context context, int code, Intent more, OnFinished onFinished, Handler handler) throws CanceledException {
        if (canceled) throw new CanceledException();
        if ((flags & FLAG_ONE_SHOT) != 0) cancel();
        Intent[] all = new Intent[intents.length];
        for (int i = 0; i < all.length; i++) all[i] = new Intent(intents[i]);
        Intent last = all[all.length - 1];
        if (more != null && (flags & FLAG_IMMUTABLE) == 0) {
            last.fillIn(more, 0);
            last.putExtras(more);
        }
        LabBackground.sendPending(kind, all);
        if (onFinished != null) (handler == null ? LabRuntime.handler() : handler).post(() -> onFinished.onSendFinished(this, last, 0, null, null));
    }

    public String getCreatorPackage() { return LabRuntime.packageName; }
    public String getTargetPackage() { return LabRuntime.packageName; }
    public boolean isActivity() { return kind.equals("activity"); }
    public boolean isBroadcast() { return kind.equals("broadcast"); }
    public boolean isService() { return kind.equals("service"); }
    public boolean isForegroundService() { return kind.equals("foreground"); }
    public boolean isImmutable() { return (flags & FLAG_IMMUTABLE) != 0; }
    public IntentSender getIntentSender() { return new IntentSender(); }
    @Override public int describeContents() { return 0; }
    @Override public void writeToParcel(Parcel dest, int f) { dest.writeParcelable(this, f); }
    @Override public String toString() { return "PendingIntent{" + kind + " " + code + " " + Arrays.toString(intents) + "}"; }
}
