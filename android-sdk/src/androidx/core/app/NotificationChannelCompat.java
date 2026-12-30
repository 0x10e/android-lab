package androidx.core.app;

import android.app.NotificationChannel;

public class NotificationChannelCompat {
    final NotificationChannel channel;
    private NotificationChannelCompat(NotificationChannel channel) { this.channel = channel; }
    public String getId() { return channel.getId(); }

    public static class Builder {
        private final NotificationChannel channel;
        public Builder(String id, int importance) { channel = new NotificationChannel(id, null, importance); }
        public Builder setName(CharSequence name) { channel.setName(name); return this; }
        public Builder setDescription(String description) { channel.setDescription(description); return this; }
        public Builder setShowBadge(boolean showBadge) { channel.setShowBadge(showBadge); return this; }
        public Builder setLightsEnabled(boolean lights) { channel.enableLights(lights); return this; }
        public Builder setLightColor(int argb) { channel.setLightColor(argb); return this; }
        public Builder setVibrationEnabled(boolean vibration) { channel.enableVibration(vibration); return this; }
        public Builder setVibrationPattern(long[] pattern) { channel.setVibrationPattern(pattern); return this; }
        public NotificationChannelCompat build() { return new NotificationChannelCompat(channel); }
    }
}
