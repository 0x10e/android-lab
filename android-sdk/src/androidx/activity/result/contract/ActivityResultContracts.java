package androidx.activity.result.contract;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;

public final class ActivityResultContracts {
    public static final class StartActivityForResult extends ActivityResultContract<Intent, ActivityResult> {
        @Override public Intent createIntent(Context context, Intent input) { return input; }
        @Override public ActivityResult parseResult(int resultCode, Intent intent) { return new ActivityResult(resultCode, intent); }
    }

    /** Every permission is granted on the virtual phone. */
    public static final class RequestPermission extends ActivityResultContract<String, Boolean> {
        @Override public Intent createIntent(Context context, String input) { return new Intent(); }
        @Override public Boolean parseResult(int resultCode, Intent intent) { return true; }
        @Override public Boolean labImmediate(String input) { return true; }
    }

    public static class GetContent extends ActivityResultContract<String, Uri> {
        @Override public Intent createIntent(Context context, String input) { return new Intent(Intent.ACTION_GET_CONTENT).setType(input); }
        @Override public Uri parseResult(int resultCode, Intent intent) { return intent == null ? null : intent.getData(); }
    }
}
