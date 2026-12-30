package android.provider;

import android.content.ContentResolver;
import android.content.Context;

public final class Settings {
    public static final String ACTION_SETTINGS = "android.settings.SETTINGS";
    public static final String ACTION_APPLICATION_DETAILS_SETTINGS = "android.settings.APPLICATION_DETAILS_SETTINGS";
    public static final String ACTION_APP_NOTIFICATION_SETTINGS = "android.settings.APP_NOTIFICATION_SETTINGS";
    public static final String ACTION_CHANNEL_NOTIFICATION_SETTINGS = "android.settings.CHANNEL_NOTIFICATION_SETTINGS";
    public static final String ACTION_REQUEST_SCHEDULE_EXACT_ALARM = "android.settings.REQUEST_SCHEDULE_EXACT_ALARM";
    public static final String ACTION_WIFI_SETTINGS = "android.settings.WIFI_SETTINGS";
    public static final String ACTION_BLUETOOTH_SETTINGS = "android.settings.BLUETOOTH_SETTINGS";
    public static final String ACTION_LOCATION_SOURCE_SETTINGS = "android.settings.LOCATION_SOURCE_SETTINGS";
    public static final String ACTION_WIRELESS_SETTINGS = "android.settings.WIRELESS_SETTINGS";
    public static final String ACTION_DISPLAY_SETTINGS = "android.settings.DISPLAY_SETTINGS";
    public static final String ACTION_SOUND_SETTINGS = "android.settings.SOUND_SETTINGS";
    public static final String ACTION_DATE_SETTINGS = "android.settings.DATE_SETTINGS";
    public static final String EXTRA_APP_PACKAGE = "android.provider.extra.APP_PACKAGE";
    public static final String EXTRA_CHANNEL_ID = "android.provider.extra.CHANNEL_ID";

    public static class SettingNotFoundException extends android.util.AndroidException {
        public SettingNotFoundException(String msg) { super(msg); }
    }

    /** Every setting has its default value. */
    private static final java.util.Map<String, String> VALUES = java.util.Map.of("airplane_mode_on", "0", "animator_duration_scale", "1", "transition_animation_scale", "1",
        "window_animation_scale", "1", "screen_brightness", "128", "screen_brightness_mode", "0", "accelerometer_rotation", "1", "android_id", "a1b2c3d4e5f60718", "adb_enabled", "0", "font_scale", "1");

    private static String get(String name, String def) { return VALUES.getOrDefault(name, def); }

    private static String need(String name) throws SettingNotFoundException {
        if (!VALUES.containsKey(name)) throw new SettingNotFoundException(name);
        return VALUES.get(name);
    }

    public static final class Global {
        public static final String AIRPLANE_MODE_ON = "airplane_mode_on";
        public static final String ANIMATOR_DURATION_SCALE = "animator_duration_scale";
        public static final String TRANSITION_ANIMATION_SCALE = "transition_animation_scale";
        public static final String WINDOW_ANIMATION_SCALE = "window_animation_scale";
        public static final String ADB_ENABLED = "adb_enabled";
        public static String getString(ContentResolver cr, String name) { return get(name, null); }
        public static int getInt(ContentResolver cr, String name, int def) { return Integer.parseInt(get(name, "" + def)); }
        public static int getInt(ContentResolver cr, String name) throws SettingNotFoundException { return Integer.parseInt(need(name)); }
        public static float getFloat(ContentResolver cr, String name, float def) { return Float.parseFloat(get(name, "" + def)); }
    }

    public static final class System {
        public static final String AIRPLANE_MODE_ON = "airplane_mode_on";
        public static final String ANIMATOR_DURATION_SCALE = "animator_duration_scale";
        public static final String SCREEN_BRIGHTNESS = "screen_brightness";
        public static final String SCREEN_BRIGHTNESS_MODE = "screen_brightness_mode";
        public static final String ACCELEROMETER_ROTATION = "accelerometer_rotation";
        public static final String FONT_SCALE = "font_scale";
        public static final android.net.Uri DEFAULT_RINGTONE_URI = android.net.Uri.parse("content://settings/system/ringtone");
        public static final android.net.Uri DEFAULT_NOTIFICATION_URI = android.net.Uri.parse("content://settings/system/notification_sound");
        public static final android.net.Uri DEFAULT_ALARM_ALERT_URI = android.net.Uri.parse("content://settings/system/alarm_alert");
        public static String getString(ContentResolver cr, String name) { return get(name, null); }
        public static int getInt(ContentResolver cr, String name, int def) { return Integer.parseInt(get(name, "" + def)); }
        public static int getInt(ContentResolver cr, String name) throws SettingNotFoundException { return Integer.parseInt(need(name)); }
        public static float getFloat(ContentResolver cr, String name, float def) { return Float.parseFloat(get(name, "" + def)); }
        public static boolean canWrite(Context context) { return false; }
    }

    public static final class Secure {
        public static final String ANDROID_ID = "android_id";
        public static String getString(ContentResolver cr, String name) { return get(name, null); }
        public static int getInt(ContentResolver cr, String name, int def) { return Integer.parseInt(get(name, "" + def)); }
    }

    public static boolean canDrawOverlays(Context context) { return false; }
}
