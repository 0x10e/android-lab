package androidx.activity.result.contract;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.lab.LabPermissions;
import com.lab.LabRuntime;

import java.util.LinkedHashMap;
import java.util.Map;

public final class ActivityResultContracts {
    public static final class StartActivityForResult extends ActivityResultContract<Intent, ActivityResult> {
        @Override public Intent createIntent(Context context, Intent input) { return input; }
        @Override public ActivityResult parseResult(int resultCode, Intent intent) { return new ActivityResult(resultCode, intent); }
    }

    public static final class RequestPermission extends ActivityResultContract<String, Boolean> {
        @Override public Intent createIntent(Context context, String input) { return new Intent(LabPermissions.ACTION).putExtra(LabPermissions.NAMES, new String[]{input}); }

        @Override
        public Boolean parseResult(int resultCode, Intent intent) {
            int[] grants = intent == null ? null : intent.getIntArrayExtra(LabPermissions.GRANTS);
            return grants != null && grants.length > 0 && grants[0] == 0;
        }

        @Override public Boolean labImmediate(String input) { LabRuntime.permissionsAsked(input); return LabPermissions.granted(input) ? true : null; }
    }

    public static final class RequestMultiplePermissions extends ActivityResultContract<String[], Map<String, Boolean>> {
        public static final String ACTION_REQUEST_PERMISSIONS = LabPermissions.ACTION;

        @Override public Intent createIntent(Context context, String[] input) { return new Intent(LabPermissions.ACTION).putExtra(LabPermissions.NAMES, input); }

        @Override
        public Map<String, Boolean> parseResult(int resultCode, Intent intent) {
            Map<String, Boolean> out = new LinkedHashMap<>();
            String[] names = intent == null ? null : intent.getStringArrayExtra(LabPermissions.NAMES);
            int[] grants = intent == null ? null : intent.getIntArrayExtra(LabPermissions.GRANTS);
            if (names != null && grants != null) for (int i = 0; i < names.length; i++) out.put(names[i], grants[i] == 0);
            return out;
        }

        @Override
        public Map<String, Boolean> labImmediate(String[] input) {
            LabRuntime.permissionsAsked(input);
            Map<String, Boolean> out = new LinkedHashMap<>();
            for (String p : input) {
                if (!LabPermissions.granted(p)) return null;
                out.put(p, true);
            }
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
