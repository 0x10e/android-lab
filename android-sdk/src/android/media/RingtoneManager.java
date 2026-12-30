package android.media;

import android.content.Context;
import android.net.Uri;

public class RingtoneManager {
    public static final int TYPE_RINGTONE = 1;
    public static final int TYPE_NOTIFICATION = 2;
    public static final int TYPE_ALARM = 4;
    public static final int TYPE_ALL = 7;

    public static Uri getDefaultUri(int type) { return Uri.parse("content://settings/system/" + (type == TYPE_ALARM ? "alarm_alert" : type == TYPE_RINGTONE ? "ringtone" : "notification_sound")); }
    public static Uri getActualDefaultRingtoneUri(Context context, int type) { return getDefaultUri(type); }
    public static Ringtone getRingtone(Context context, Uri ringtoneUri) { return new Ringtone(); }
}
