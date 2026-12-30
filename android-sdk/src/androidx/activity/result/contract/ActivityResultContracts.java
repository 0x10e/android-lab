package androidx.activity.result.contract;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.lab.LabRuntime;

import java.util.LinkedHashMap;
import java.util.Map;

public final class ActivityResultContracts {
    public static final class StartActivityForResult extends ActivityResultContract<Intent, ActivityResult> {
        @Override public Intent createIntent(Context context, Intent input) { return input; }
        @Override public ActivityResult parseResult(int resultCode, Intent intent) { return new ActivityResult(resultCode, intent); }
    }

    /** Every permission is granted on the virtual phone. */
    public static final class RequestPermission extends ActivityResultContract<String, Boolean> {
        @Override public Intent createIntent(Context context, String input) { return new Intent(); }
        @Override public Boolean parseResult(int resultCode, Intent intent) { return true; }
        @Override public Boolean labImmediate(String input) { LabRuntime.permissionsAsked(input); return true; }
    }

    public static final class RequestMultiplePermissions extends ActivityResultContract<String[], Map<String, Boolean>> {
        @Override public Intent createIntent(Context context, String[] input) { return new Intent(); }
        @Override public Map<String, Boolean> parseResult(int resultCode, Intent intent) { return new LinkedHashMap<>(); }

        @Override
        public Map<String, Boolean> labImmediate(String[] input) {
            LabRuntime.permissionsAsked(input);
            Map<String, Boolean> out = new LinkedHashMap<>();
            for (String p : input) out.put(p, true);
            return out;
        }
    }

    public static class TakePicturePreview extends ActivityResultContract<Void, android.graphics.Bitmap> {
        @Override public Intent createIntent(Context context, Void input) { return new Intent("android.media.action.IMAGE_CAPTURE"); }
        @Override public android.graphics.Bitmap parseResult(int resultCode, Intent intent) { return null; }
    }

    public static class OpenDocument extends ActivityResultContract<String[], Uri> {
        @Override public Intent createIntent(Context context, String[] input) { return new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*"); }
        @Override public Uri parseResult(int resultCode, Intent intent) { return intent == null ? null : intent.getData(); }
    }

    public static class GetContent extends ActivityResultContract<String, Uri> {
        @Override public Intent createIntent(Context context, String input) { return new Intent(Intent.ACTION_GET_CONTENT).setType(input); }
        @Override public Uri parseResult(int resultCode, Intent intent) { return intent == null ? null : intent.getData(); }
    }
}
