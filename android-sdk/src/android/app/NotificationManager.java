package android.app;

import android.service.notification.StatusBarNotification;
import com.lab.LabNotifications;

import java.util.List;

public class NotificationManager {
    public static final int IMPORTANCE_UNSPECIFIED = -1000;
    public static final int IMPORTANCE_NONE = 0;
    public static final int IMPORTANCE_MIN = 1;
    public static final int IMPORTANCE_LOW = 2;
    public static final int IMPORTANCE_DEFAULT = 3;
    public static final int IMPORTANCE_HIGH = 4;
    public static final int IMPORTANCE_MAX = 5;
    public static final int INTERRUPTION_FILTER_ALL = 1;

    public void notify(int id, Notification notification) { notify(null, id, notification); }
    public void notify(String tag, int id, Notification notification) { LabNotifications.notify(tag, id, notification); }
    public void cancel(int id) { cancel(null, id); }
    public void cancel(String tag, int id) { LabNotifications.cancel(tag, id, false); }
    public void cancelAll() { LabNotifications.cancelAll(false); }
    public void createNotificationChannel(NotificationChannel channel) { LabNotifications.create(channel); }
    public void createNotificationChannels(List<NotificationChannel> channels) { for (NotificationChannel c : channels) createNotificationChannel(c); }
    public void createNotificationChannelGroup(NotificationChannelGroup group) { }
    public void createNotificationChannelGroups(List<NotificationChannelGroup> groups) { }
    public NotificationChannel getNotificationChannel(String channelId) { return LabNotifications.channel(channelId); }
    public List<NotificationChannel> getNotificationChannels() { return LabNotifications.channels(); }
    public void deleteNotificationChannel(String channelId) { LabNotifications.delete(channelId); }
    public boolean areNotificationsEnabled() { return LabNotifications.allowed(); }
    public int getImportance() { return areNotificationsEnabled() ? IMPORTANCE_DEFAULT : IMPORTANCE_NONE; }
    public StatusBarNotification[] getActiveNotifications() { return LabNotifications.active(); }
    public int getCurrentInterruptionFilter() { return INTERRUPTION_FILTER_ALL; }
    public boolean isNotificationPolicyAccessGranted() { return false; }
    public boolean canUseFullScreenIntent() { return true; }
}
