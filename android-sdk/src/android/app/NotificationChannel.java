package android.app;

import android.media.AudioAttributes;
import android.net.Uri;

public final class NotificationChannel {
    public static final String DEFAULT_CHANNEL_ID = "miscellaneous";
    private final String id;
    private CharSequence name;
    private int importance;
    private String description;
    private String group;
    private boolean lights, vibration, badge = true, bypassDnd;
    private int lightColor, visibility = -1000;
    private long[] pattern;
    private Uri sound = Uri.parse("content://settings/system/notification_sound");
    private AudioAttributes audio;

    public NotificationChannel(String id, CharSequence name, int importance) {
        this.id = id;
        this.name = name;
        this.importance = importance;
    }

    public String getId() { return id; }
    public CharSequence getName() { return name; }
    public void setName(CharSequence name) { this.name = name; }
    public int getImportance() { return importance; }
    public void setImportance(int importance) { this.importance = importance; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getGroup() { return group; }
    public void setGroup(String groupId) { group = groupId; }
    public void enableLights(boolean lights) { this.lights = lights; }
    public boolean shouldShowLights() { return lights; }
    public void setLightColor(int argb) { lightColor = argb; }
    public int getLightColor() { return lightColor; }
    public void enableVibration(boolean vibration) { this.vibration = vibration; }
    public boolean shouldVibrate() { return vibration; }
    public void setVibrationPattern(long[] vibrationPattern) { pattern = vibrationPattern; vibration = vibrationPattern != null && vibrationPattern.length > 0; }
    public long[] getVibrationPattern() { return pattern; }
    public void setSound(Uri sound, AudioAttributes audioAttributes) { this.sound = sound; audio = audioAttributes; }
    public Uri getSound() { return sound; }
    public AudioAttributes getAudioAttributes() { return audio; }
    public void setShowBadge(boolean showBadge) { badge = showBadge; }
    public boolean canShowBadge() { return badge; }
    public void setBypassDnd(boolean bypassDnd) { this.bypassDnd = bypassDnd; }
    public boolean canBypassDnd() { return bypassDnd; }
    public void setLockscreenVisibility(int lockscreenVisibility) { visibility = lockscreenVisibility; }
    public int getLockscreenVisibility() { return visibility; }
    public void setAllowBubbles(boolean allowBubbles) { }
    @Override public String toString() { return "NotificationChannel{mId='" + id + "', mName=" + name + ", mImportance=" + importance + "}"; }
}
