package androidx.core.app;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;

public final class PendingIntentCompat {
    private PendingIntentCompat() { }
    private static int flags(int flags, boolean mutable) { return flags | (mutable ? PendingIntent.FLAG_MUTABLE : PendingIntent.FLAG_IMMUTABLE); }
    public static PendingIntent getActivity(Context context, int requestCode, Intent intent, int flags, boolean isMutable) { return PendingIntent.getActivity(context, requestCode, intent, flags(flags, isMutable)); }
    public static PendingIntent getBroadcast(Context context, int requestCode, Intent intent, int flags, boolean isMutable) { return PendingIntent.getBroadcast(context, requestCode, intent, flags(flags, isMutable)); }
    public static PendingIntent getService(Context context, int requestCode, Intent intent, int flags, boolean isMutable) { return PendingIntent.getService(context, requestCode, intent, flags(flags, isMutable)); }
}
