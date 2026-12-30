package android.service.notification;

import android.app.Notification;

public class StatusBarNotification {
    private final String tag;
    private final int id;
    private final Notification notification;
    private final long time;

    public StatusBarNotification(String tag, int id, Notification notification, long time) { this.tag = tag; this.id = id; this.notification = notification; this.time = time; }
    public String getPackageName() { return com.lab.LabRuntime.packageName; }
    public int getId() { return id; }
    public String getTag() { return tag; }
    public Notification getNotification() { return notification; }
    public long getPostTime() { return time; }
    public String getKey() { return "0|" + getPackageName() + "|" + id + "|" + tag + "|10000"; }
    public boolean isOngoing() { return (notification.flags & Notification.FLAG_ONGOING_EVENT) != 0; }
    public boolean isClearable() { return (notification.flags & (Notification.FLAG_ONGOING_EVENT | Notification.FLAG_NO_CLEAR)) == 0; }
}
