package androidx.core.content;

import android.content.Context;

public final class PermissionChecker {
    public static final int PERMISSION_GRANTED = 0;
    public static final int PERMISSION_DENIED = -1;
    public static final int PERMISSION_DENIED_APP_OP = -2;

    private PermissionChecker() { }

    public static int checkSelfPermission(Context context, String permission) { return context.checkSelfPermission(permission); }
    public static int checkCallingOrSelfPermission(Context context, String permission) { return context.checkSelfPermission(permission); }
}
