package androidx.core.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;

import java.util.List;

public final class NotificationManagerCompat {
    public static final int IMPORTANCE_NONE = 0;
    public static final int IMPORTANCE_MIN = 1;
    public static final int IMPORTANCE_LOW = 2;
    public static final int IMPORTANCE_DEFAULT = 3;
    public static final int IMPORTANCE_HIGH = 4;
    public static final int IMPORTANCE_MAX = 5;

    private final NotificationManager manager = new NotificationManager();

    private NotificationManagerCompat() { }
    public static NotificationManagerCompat from(Context context) { return new NotificationManagerCompat(); }
    public void notify(int id, Notification notification) { manager.notify(id, notification); }
    public void notify(String tag, int id, Notification notification) { manager.notify(tag, id, notification); }
    public void cancel(int id) { manager.cancel(id); }
    public void cancel(String tag, int id) { manager.cancel(tag, id); }
    public void cancelAll() { manager.cancelAll(); }
    public boolean areNotificationsEnabled() { return manager.areNotificationsEnabled(); }
    public int getImportance() { return manager.getImportance(); }
    public void createNotificationChannel(NotificationChannel channel) { manager.createNotificationChannel(channel); }
    public void createNotificationChannel(NotificationChannelCompat channel) { manager.createNotificationChannel(channel.channel); }
    public void createNotificationChannels(List<NotificationChannel> channels) { manager.createNotificationChannels(channels); }
    public NotificationChannel getNotificationChannel(String channelId) { return manager.getNotificationChannel(channelId); }
    public List<NotificationChannel> getNotificationChannels() { return manager.getNotificationChannels(); }
    public void deleteNotificationChannel(String channelId) { manager.deleteNotificationChannel(channelId); }
}
