package com.lab;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.RemoteInput;
import android.content.Intent;
import android.graphics.drawable.Icon;
import android.os.Bundle;
import android.service.notification.StatusBarNotification;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** The notifications of the app, as the shade of the phone shows them. */
public final class LabNotifications {
    private static final String PERMISSION = "android.permission.POST_NOTIFICATIONS";

    private static final class Posted {
        String tag;
        int id;
        Notification n;
        long time;
        /** Counts up when the phone should show the notification over the app. */
        int alert;
        String key() { return id + "|" + (tag == null ? "" : tag); }
    }

    private static final Map<String, Posted> posted = new LinkedHashMap<>();
    private static final Map<String, NotificationChannel> channels = new LinkedHashMap<>();
    private static int alerts;

    private LabNotifications() {}

    static synchronized boolean any() { return !posted.isEmpty(); }
    public static boolean allowed() { return LabPermissions.granted(PERMISSION); }

    /* ---------- channels ---------- */

    public static synchronized void create(NotificationChannel c) {
        if (c.getId() == null || c.getId().isEmpty()) throw new IllegalArgumentException("Invalid channel id");
        if (c.getName() == null || c.getName().length() == 0) throw new IllegalArgumentException("Channel name must not be empty");
        NotificationChannel old = channels.get(c.getId());
        // Only the name and the description of a channel can change later, and its importance can go down.
        if (old == null) channels.put(c.getId(), c);
        else {
            old.setName(c.getName());
            old.setDescription(c.getDescription());
            if (c.getImportance() > old.getImportance()) LabRuntime.warn("The importance of an existing channel stays as it was; use a new channel id or clear the app data / Var olan kanalın önemi değişmez: yeni bir kanal kimliği kullan ya da uygulama verisini temizle (" + c.getId() + ")");
            else old.setImportance(c.getImportance());
        }
        // Older apps do not ask themselves; the phone asks for them.
        android.app.Activity a = LabRuntime.topActivity();
        if (LabPermissions.target < 33 && !allowed() && a != null && a.labRecord != null && LabPermissions.declared != null) {
            LabPermissions.declared.add(PERMISSION);
            LabPermissions.ask(a.labRecord, new String[]{PERMISSION}, (g) -> { });
        }
    }

    public static synchronized NotificationChannel channel(String id) { return channels.get(id); }
    public static synchronized List<NotificationChannel> channels() { return new ArrayList<>(channels.values()); }

    public static synchronized void delete(String id) {
        channels.remove(id);
        for (Posted p : new ArrayList<>(posted.values())) if (id.equals(p.n.labChannel)) cancel(p.tag, p.id, true);
    }

    static synchronized int importance(String id) {
        NotificationChannel c = channels.get(id);
        return c == null ? NotificationManager.IMPORTANCE_NONE : c.getImportance();
    }

    /* ---------- post and cancel ---------- */

    /** Why a foreground service cannot show this notification, or null. */
    static String problem(Notification n) {
        if (n.labIcon == null) return "invalid notification (no valid small icon): " + n;
        if (LabPermissions.target >= 26 && channel(n.labChannel) == null) return "invalid channel for service notification: " + n;
        return null;
    }

    public static void notify(String tag, int id, Notification n) {
        if (n == null) throw new NullPointerException("Attempt to read from field 'android.os.Bundle android.app.Notification.extras' on a null object reference");
        if (n.labIcon == null) throw new IllegalArgumentException("Invalid notification (no valid small icon): " + n);
        if (LabPermissions.target >= 26 && channel(n.labChannel) == null) {
            LabRuntime.log("E", "NotificationService", "No Channel found for pkg=" + LabRuntime.packageName + ", channelId=" + n.labChannel + ", id=" + id + ", tag=" + tag + ", opPkg=" + LabRuntime.packageName + ", callingUid=10000, userId=0, notification=" + n);
            LabRuntime.warn("The notification was not shown: create the channel first with createNotificationChannel() / Bildirim gösterilmedi: önce createNotificationChannel() ile kanalı oluştur (" + n.labChannel + ")");
            return;
        }
        post(tag, id, n);
    }

    static synchronized void post(String tag, int id, Notification n) {
        if (!allowed()) {
            LabRuntime.warn(LabPermissions.declared(PERMISSION)
                ? "The notification was not shown: since Android 13 the user must allow notifications. Ask with requestPermissions(POST_NOTIFICATIONS) / Bildirim gösterilmedi: Android 13'ten beri kullanıcı izin vermeli. requestPermissions(POST_NOTIFICATIONS) ile iste"
                : "The notification was not shown: add <uses-permission android:name=\"android.permission.POST_NOTIFICATIONS\" /> to the manifest and ask the user / Bildirim gösterilmedi: bu izni manifeste ekle ve kullanıcıdan iste");
            return;
        }
        int importance = n.labChannel == null ? NotificationManager.IMPORTANCE_DEFAULT + n.priority : importance(n.labChannel);
        if (importance == NotificationManager.IMPORTANCE_NONE) return;
        Posted p = new Posted();
        p.tag = tag;
        p.id = id;
        p.n = n;
        p.time = System.currentTimeMillis();
        Posted old = posted.get(p.key());
        boolean quiet = old != null && (n.flags & Notification.FLAG_ONLY_ALERT_ONCE) != 0;
        p.alert = quiet || importance < NotificationManager.IMPORTANCE_HIGH ? old == null ? 0 : old.alert : ++alerts;
        posted.put(p.key(), p);
        if (n.labTimeout > 0) LabRuntime.handler().postDelayed(() -> { synchronized (LabNotifications.class) { if (posted.get(p.key()) == p) cancel(tag, id, true); } }, n.labTimeout);
        LabRuntime.redraw();
    }

    /** The notification of a foreground service stays until the service lets it go. */
    public static synchronized void cancel(String tag, int id, boolean force) {
        String key = id + "|" + (tag == null ? "" : tag);
        Posted p = posted.get(key);
        if (p == null || !force && (p.n.flags & Notification.FLAG_FOREGROUND_SERVICE) != 0) return;
        posted.remove(key);
        LabRuntime.redraw();
    }

    static synchronized void release(int id) {
        Posted p = posted.get(id + "|");
        if (p != null) p.n.flags &= ~(Notification.FLAG_FOREGROUND_SERVICE | Notification.FLAG_NO_CLEAR);
    }

    public static synchronized void cancelAll(boolean force) { for (Posted p : new ArrayList<>(posted.values())) cancel(p.tag, p.id, force); }

    public static synchronized StatusBarNotification[] active() {
        List<StatusBarNotification> out = new ArrayList<>();
        for (Posted p : posted.values()) out.add(new StatusBarNotification(p.tag, p.id, p.n, p.time));
        return out.toArray(new StatusBarNotification[0]);
    }

    /* ---------- the shade ---------- */

    private static String icon(Icon i) { return i == null ? "" : i.labBitmap() != null ? i.labBitmap().labRef() : LabRuntime.res.ref(i.getResId()); }
    private static void put(Map<String, Object> m, String key, Object value) { if (value != null && !"".equals(value)) m.put(key, value instanceof CharSequence ? value.toString() : value); }
    private static boolean fixed(Notification n) { return (n.flags & (Notification.FLAG_ONGOING_EVENT | Notification.FLAG_NO_CLEAR)) != 0; }

    /** The newest first. */
    static synchronized List<Object> json() {
        List<Object> out = new ArrayList<>();
        for (Posted p : posted.values()) {
            Notification n = p.n;
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("key", p.key());
            put(m, "icon", icon(n.labIcon));
            put(m, "title", n.extras.getCharSequence(Notification.EXTRA_TITLE));
            put(m, "text", n.extras.getCharSequence(Notification.EXTRA_TEXT));
            put(m, "sub", n.labSummary != null ? n.labSummary : n.extras.getCharSequence(Notification.EXTRA_SUB_TEXT));
            put(m, "bigTitle", n.labBigTitle);
            put(m, "big", n.labBig);
            if (n.labLines != null) { List<Object> l = new ArrayList<>(); for (CharSequence c : n.labLines) l.add(String.valueOf(c)); m.put("lines", l); }
            put(m, "large", icon(n.labLarge));
            if (n.labPicture != null) m.put("picture", n.labPicture.labRef());
            if (n.color != 0) m.put("color", String.format("#%06X", n.color & 0xFFFFFF));
            if (n.labShowWhen) m.put("when", n.when > 0 ? n.when : p.time);
            if (n.labChronometer) m.put("chronometer", true);
            if (n.labMax > 0 || n.labEndless) { m.put("max", n.labMax); m.put("progress", n.labProgress); m.put("endless", n.labEndless); }
            if (n.number > 1) m.put("number", n.number);
            if (n.contentIntent != null) m.put("opens", true);
            if (fixed(n)) m.put("fixed", true);
            if (p.alert > 0) m.put("alert", p.alert);
            if (importance(n) <= NotificationManager.IMPORTANCE_LOW) m.put("quiet", true);
            if (n.actions != null) {
                List<Object> list = new ArrayList<>();
                for (Notification.Action a : n.actions) {
                    Map<String, Object> x = new LinkedHashMap<>();
                    x.put("title", String.valueOf(a.title));
                    if (a.getRemoteInputs() != null) x.put("reply", a.getRemoteInputs()[0].getLabel() == null ? "" : a.getRemoteInputs()[0].getLabel().toString());
                    list.add(x);
                }
                m.put("actions", list);
            }
            out.add(0, m);
        }
        return out;
    }

    private static int importance(Notification n) { return n.labChannel == null ? NotificationManager.IMPORTANCE_DEFAULT + n.priority : importance(n.labChannel); }

    /** What the user does in the shade: { key, op: open | action | dismiss | clear, index, text }. */
    static void event(Map<String, Object> e) {
        String op = LabJson.str(e.get("op"));
        Posted p;
        synchronized (LabNotifications.class) {
            if (op.equals("clear")) {
                for (Posted x : new ArrayList<>(posted.values())) if (!fixed(x.n)) dismiss(x);
                return;
            }
            p = posted.get(LabJson.str(e.get("key")));
        }
        if (p == null) return;
        Notification n = p.n;
        switch (op) {
            case "dismiss": if (!fixed(n)) dismiss(p); break;
            case "action":
                int i = LabJson.integer(e.get("index"), -1);
                if (n.actions == null || i < 0 || i >= n.actions.length || n.actions[i].actionIntent == null) return;
                Intent more = null;
                RemoteInput[] inputs = n.actions[i].getRemoteInputs();
                if (inputs != null && e.get("text") != null) {
                    Bundle answers = new Bundle();
                    answers.putCharSequence(inputs[0].getResultKey(), LabJson.str(e.get("text")));
                    more = new Intent().putExtra(RemoteInput.EXTRA_RESULTS_DATA, answers);
                    if (n.actions[i].actionIntent.isImmutable()) LabRuntime.warn("A reply needs a PendingIntent with FLAG_MUTABLE, otherwise the text is lost / Yanıt için PendingIntent FLAG_MUTABLE olmalı, yoksa yazı kaybolur");
                }
                tap(n.actions[i].actionIntent, more);
                break;
            default:
                if (n.contentIntent == null) return;
                tap(n.contentIntent, null);
                if ((n.flags & Notification.FLAG_AUTO_CANCEL) != 0) cancel(p.tag, p.id, false);
                break;
        }
    }

    private static void dismiss(Posted p) {
        cancel(p.tag, p.id, false);
        if (p.n.deleteIntent != null) tap(p.n.deleteIntent, null);
    }

    private static void tap(PendingIntent i, Intent more) {
        try {
            LabBackground.alarm(() -> i.send(LabRuntime.application(), 0, more));
        } catch (PendingIntent.CanceledException e) {
            LabRuntime.log("W", "NotificationService", "Sending contentIntent failed: " + e);
        }
    }
}
