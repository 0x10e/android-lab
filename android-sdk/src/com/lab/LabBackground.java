package com.lab;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.ServiceConnection;
import android.os.BatteryManager;
import android.os.Bundle;
import android.os.IBinder;

import java.lang.reflect.InvocationTargetException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Services and broadcasts of the app, with the limits newer Android versions put on them. */
public final class LabBackground {
    private static final int IDLE_MS = 60_000;
    private static final int START_FOREGROUND_MS = 10_000;

    /** A service or receiver of the manifest. */
    private static final class Declared {
        String name;
        boolean enabled;
        String foreground = "";
        final List<IntentFilter> filters = new ArrayList<>();
    }

    /** A running service. */
    public static final class Running {
        final String name;
        Service service;
        boolean started;
        int startId;
        /** startForegroundService() was called and startForeground() is still missing. */
        boolean promised;
        public int foreground;
        public int type;
        final Map<String, IBinder> binders = new LinkedHashMap<>();
        final Map<String, Boolean> rebind = new HashMap<>();
        final List<Bound> bound = new ArrayList<>();

        Running(String name) { this.name = name; }
        @Override public String toString() { return "ServiceRecord{" + Integer.toHexString(hashCode()) + " u0 " + LabRuntime.packageName + "/" + name + "}"; }
    }

    private static final class Bound {
        ServiceConnection connection;
        Context owner;
        Intent intent;
        String key;
    }

    private static final class Listening {
        BroadcastReceiver receiver;
        IntentFilter filter;
        Context owner;
        android.os.Handler handler;
    }

    private static Map<String, Declared> services;
    private static List<Declared> receivers;
    private static final Map<String, Running> running = new LinkedHashMap<>();
    private static final List<Listening> listening = new ArrayList<>();
    private static final Map<String, Intent> sticky = new HashMap<>();
    /** Alarms, notification taps and system broadcasts let an app start things for a moment. */
    private static long excusedUntil;
    private static long hiddenAt;
    public static int battery = 80;
    public static boolean charging;

    private LabBackground() {}

    /* ---------- manifest ---------- */

    static void init(Map<String, Object> spec) {
        if (spec.get("services") != null) {
            services = new LinkedHashMap<>();
            for (Object o : LabJson.list(spec.get("services"))) { Declared d = declared(LabJson.map(o)); services.put(d.name, d); }
        }
        receivers = new ArrayList<>();
        for (Object o : LabJson.list(spec.get("receivers"))) receivers.add(declared(LabJson.map(o)));
        hasReceivers = spec.get("receivers") != null;
    }

    private static boolean hasReceivers;

    private static Declared declared(Map<String, Object> m) {
        Declared d = new Declared();
        d.name = LabJson.str(m.get("name"));
        d.enabled = !Boolean.FALSE.equals(m.get("enabled"));
        d.foreground = LabJson.str(m.get("foreground"));
        for (Object o : LabJson.list(m.get("filters"))) {
            Map<String, Object> f = LabJson.map(o);
            IntentFilter x = new IntentFilter();
            for (Object a : LabJson.list(f.get("actions"))) x.addAction(LabJson.str(a));
            for (Object a : LabJson.list(f.get("categories"))) x.addCategory(LabJson.str(a));
            for (Object a : LabJson.list(f.get("schemes"))) x.addDataScheme(LabJson.str(a));
            x.setPriority(LabJson.integer(f.get("priority"), 0));
            d.filters.add(x);
        }
        return d;
    }

    public static void enable(String name, boolean on) {
        if (services != null && services.containsKey(name)) services.get(name).enabled = on;
        for (Declared d : receivers) if (d.name.equals(name)) d.enabled = on;
    }

    /* ---------- may the app work now? ---------- */

    static void hidden() {
        hiddenAt = android.os.SystemClock.uptimeMillis();
        LabRuntime.handler().postDelayed(LabBackground::idle, IDLE_MS + 50);
    }

    private static boolean inForeground() {
        for (Running r : running.values()) if (r.foreground != 0) return true;
        return !LabRuntime.background && LabRuntime.top() != null;
    }

    private static boolean mayStart() {
        long now = android.os.SystemClock.uptimeMillis();
        return LabPermissions.target < 26 || inForeground() || now < excusedUntil || now - hiddenAt < IDLE_MS;
    }

    private static void excuse() {
        excusedUntil = android.os.SystemClock.uptimeMillis() + 10_000;
        // The process ends after that moment when nothing else goes on.
        LabRuntime.handler().postDelayed(() -> { }, 10_050);
    }

    /** About a minute after the user has left, plain services end. */
    private static void idle() {
        if (LabPermissions.target < 26 || inForeground() || android.os.SystemClock.uptimeMillis() - hiddenAt < IDLE_MS) return;
        for (Running r : new ArrayList<>(running.values())) {
            if (!r.started || r.foreground != 0) continue;
            LabRuntime.log("W", "ActivityManager", "Stopping service due to app idle: u0a0 -1m0s0ms " + LabRuntime.packageName + "/" + r.name);
            r.started = false;
            end(r);
        }
    }

    /** True while something of the app goes on without an activity. */
    static boolean busy() { return android.os.SystemClock.uptimeMillis() < excusedUntil || !running.isEmpty() || LabAlarms.waiting() || LabNotifications.any(); }

    interface Action { void run() throws android.app.PendingIntent.CanceledException; }

    static void alarm(Action a) throws android.app.PendingIntent.CanceledException {
        excuse();
        a.run();
    }

    public static void sendPending(String kind, Intent[] intents) {
        Intent last = intents[intents.length - 1];
        switch (kind) {
            case "activity": LabRuntime.openFromOutside(intents); break;
            case "broadcast": broadcast(last, false, null, 0, null, null); break;
            default: start(last, kind.equals("foreground")); break;
        }
    }

    /* ---------- services ---------- */

    private static String target(Intent i) {
        if (i == null) throw new NullPointerException("Attempt to invoke virtual method 'android.content.ComponentName android.content.Intent.getComponent()' on a null object reference");
        String cls = i.getTargetClassName();
        if (cls.isEmpty() && i.getPackage() == null) throw new IllegalArgumentException("Service Intent must be explicit: " + i);
        if (cls.isEmpty() && services != null) for (Declared d : services.values()) for (IntentFilter f : d.filters) if (f.labMatches(i)) return d.name;
        return cls;
    }

    private static boolean known(String name) { return !name.isEmpty() && (services == null || services.containsKey(name) && services.get(name).enabled); }

    public static ComponentName start(Intent intent, boolean foreground) {
        String name = target(intent);
        if (!known(name)) {
            LabRuntime.log("W", "ActivityManager", "Unable to start service " + intent + " U=0: not found");
            LabRuntime.warn("The service is not in AndroidManifest.xml, so Android does not start it / Servis AndroidManifest.xml içinde yok, Android onu başlatmaz: <service android:name=\"" + shorten(name) + "\" />");
            return null;
        }
        if (!foreground && !mayStart()) throw new android.app.BackgroundServiceStartNotAllowedException("Not allowed to start service " + intent + ": app is in background uid UidRecord{u0a0 CAC  idle}");
        if (foreground && LabPermissions.target >= 31 && !mayStart()) throw new android.app.ForegroundServiceStartNotAllowedException("startForegroundService() not allowed due to mAllowStartForeground false: service " + LabRuntime.packageName + "/" + shorten(name));
        Intent copy = new Intent(intent);
        copy.labCopyExtras();
        LabRuntime.handler().post(() -> {
            Running r = running(name);
            r.started = true;
            int id = ++r.startId;
            if (foreground && r.foreground == 0 && !r.promised) {
                r.promised = true;
                LabRuntime.handler().postDelayed(() -> { if (r.promised) broken(r); }, START_FOREGROUND_MS);
            }
            r.service.onStartCommand(copy, 0, id);
        });
        return new ComponentName(LabRuntime.packageName, name);
    }

    private static void broken(Running r) {
        throw new android.app.RemoteServiceException.ForegroundServiceDidNotStartInTimeException("Context.startForegroundService() did not then call Service.startForeground(): " + r);
    }

    private static String shorten(String name) { return name.startsWith(LabRuntime.packageName + ".") ? name.substring(LabRuntime.packageName.length()) : name; }

    /** An object of a class from the manifest. */
    static <T> T create(String name, Class<T> type, String what) {
        Object o;
        try {
            o = Class.forName(name).getDeclaredConstructor().newInstance();
        } catch (InvocationTargetException e) {
            throw LabRuntime.<RuntimeException>sneaky(e.getCause());
        } catch (ReflectiveOperationException e) {
            throw new RuntimeException("Unable to instantiate " + what + " " + name + ": " + e + (e instanceof NoSuchMethodException ? " (it needs a constructor without parameters)" : ""), e);
        }
        if (!type.isInstance(o)) throw new RuntimeException("Unable to instantiate " + what + " " + name + ": java.lang.ClassCastException: " + name + " cannot be cast to " + type.getName());
        return type.cast(o);
    }

    private static Running running(String name) {
        Running r = running.get(name);
        if (r != null) return r;
        r = new Running(name);
        r.service = create(name, Service.class, "service");
        r.service.labAttach(r);
        running.put(name, r);
        r.service.onCreate();
        return r;
    }

    public static boolean stop(Intent intent) {
        String name = target(intent);
        Running r = running.get(name);
        LabRuntime.handler().post(() -> {
            Running x = running.get(name);
            if (x == null || !x.started) return;
            x.started = false;
            end(x);
        });
        return r != null && r.started;
    }

    public static boolean stopSelf(Service s, int startId) {
        Running r = s.labRunning;
        if (r == null || startId != -1 && startId != r.startId) return false;
        LabRuntime.handler().post(() -> {
            if (startId != -1 && startId != r.startId) return;
            r.started = false;
            end(r);
        });
        return true;
    }

    /** A service ends when nobody has started it and nobody is bound to it. */
    private static void end(Running r) {
        if (r.started || !r.bound.isEmpty() || running.get(r.name) != r) return;
        if (r.promised) broken(r);
        running.remove(r.name);
        if (r.foreground != 0) LabNotifications.cancel(null, r.foreground, true);
        r.foreground = 0;
        r.service.onDestroy();
        LabRuntime.redraw();
    }

    public static boolean bind(Context owner, Intent intent, ServiceConnection c, int flags) {
        if (c == null) throw new IllegalArgumentException("connection is null");
        String name = target(intent);
        if (!known(name)) {
            LabRuntime.log("W", "ActivityManager", "Unable to start service " + intent + " U=0: not found");
            LabRuntime.warn("The service is not in AndroidManifest.xml, so bindService() returns false / Servis AndroidManifest.xml içinde yok, bindService() false döner: <service android:name=\"" + shorten(name) + "\" />");
            return false;
        }
        if ((flags & Context.BIND_AUTO_CREATE) == 0 && !running.containsKey(name)) return true;
        Intent copy = new Intent(intent);
        Bound b = new Bound();
        b.connection = c;
        b.owner = owner;
        b.intent = copy;
        b.key = copy.getAction() + " " + copy.getDataString() + " " + copy.getType();
        pendingBinds.add(b);
        LabRuntime.handler().post(() -> {
            if (!pendingBinds.remove(b)) return; // unbound again before it began
            Running r = running(name);
            r.bound.add(b);
            IBinder binder;
            if (r.binders.containsKey(b.key)) binder = r.binders.get(b.key);
            else {
                binder = r.service.onBind(copy);
                r.binders.put(b.key, binder);
            }
            if (Boolean.TRUE.equals(r.rebind.remove(b.key))) r.service.onRebind(copy);
            ComponentName n = new ComponentName(LabRuntime.packageName, name);
            LabRuntime.handler().post(() -> {
                if (!r.bound.contains(b)) return;
                if (binder == null) c.onNullBinding(n);
                else c.onServiceConnected(n, binder);
            });
        });
        return true;
    }

    private static final List<Bound> pendingBinds = new ArrayList<>();

    public static void unbind(ServiceConnection c) {
        if (c == null) throw new IllegalArgumentException("connection is null");
        boolean found = pendingBinds.removeIf(b -> b.connection == c);
        for (Running r : new ArrayList<>(running.values())) {
            for (Bound b : new ArrayList<>(r.bound)) {
                if (b.connection != c) continue;
                found = true;
                release(r, b);
            }
        }
        if (!found) throw new IllegalArgumentException("Service not registered: " + c);
    }

    private static void release(Running r, Bound b) {
        r.bound.remove(b);
        LabRuntime.handler().post(() -> {
            boolean last = true;
            for (Bound x : r.bound) if (x.key.equals(b.key)) last = false;
            if (last && running.get(r.name) == r) r.rebind.put(b.key, r.service.onUnbind(b.intent));
            end(r);
        });
    }

    public static IBinder peek(Intent service) {
        Running r = running.get(service.getTargetClassName());
        return r == null || r.binders.isEmpty() ? null : r.binders.values().iterator().next();
    }

    private static final String[][] TYPES = {{"dataSync", "1", "DATA_SYNC"}, {"mediaPlayback", "2", "MEDIA_PLAYBACK"}, {"phoneCall", "4", "PHONE_CALL"}, {"location", "8", "LOCATION"}, {"connectedDevice", "16", "CONNECTED_DEVICE"},
        {"mediaProjection", "32", "MEDIA_PROJECTION"}, {"camera", "64", "CAMERA"}, {"microphone", "128", "MICROPHONE"}, {"health", "256", "HEALTH"}, {"remoteMessaging", "512", "REMOTE_MESSAGING"},
        {"systemExempted", "1024", "SYSTEM_EXEMPTED"}, {"shortService", "2048", ""}, {"specialUse", "1073741824", "SPECIAL_USE"}};

    public static void foreground(Service s, int id, Notification n, int type) {
        Running r = s.labRunning;
        if (LabPermissions.target >= 28 && !LabPermissions.granted("android.permission.FOREGROUND_SERVICE"))
            throw new SecurityException("Permission Denial: startForeground from pid=" + android.os.Process.myPid() + ", uid=10000 requires android.permission.FOREGROUND_SERVICE");
        if (id == 0) throw new IllegalArgumentException("0 is not a valid notification ID");
        if (n == null) throw new IllegalArgumentException("null notification");
        List<String> declared = Arrays.asList((services == null || services.get(r.name) == null ? "" : services.get(r.name).foreground).split("\\s*\\|\\s*"));
        int all = 0;
        for (String[] t : TYPES) if (declared.contains(t[0])) all |= Integer.parseInt(t[1]);
        if (type == -1) type = all;
        else if ((type & ~all) != 0 && services != null) throw new IllegalArgumentException("foregroundServiceType 0x" + String.format("%08X", type) + " is not a subset of foregroundServiceType attribute 0x" + String.format("%08X", all) + " in service element of manifest file");
        String app = "callerApp=ProcessRecord{" + android.os.Process.myPid() + ":" + LabRuntime.packageName + "/u0a0} targetSDK=" + LabPermissions.target;
        if (LabPermissions.target >= 34 && services != null) {
            if (type == 0) throw new android.app.MissingForegroundServiceTypeException("Starting FGS without a type  " + app);
            for (String[] t : TYPES) {
                String p = "android.permission.FOREGROUND_SERVICE_" + t[2];
                if ((type & Integer.parseInt(t[1])) != 0 && !t[2].isEmpty() && !LabPermissions.granted(p))
                    throw new SecurityException("Starting FGS with type " + t[0] + " " + app + " requires permissions: all of the permissions allOf=true [" + p + "]");
            }
        }
        String bad = LabNotifications.problem(n);
        if (bad != null) throw new android.app.RemoteServiceException.CannotPostForegroundServiceNotificationException("Bad notification for startForeground: " + bad);
        if (r.foreground != 0 && r.foreground != id) LabNotifications.cancel(null, r.foreground, true);
        r.promised = false;
        r.foreground = id;
        r.type = type;
        n.flags |= Notification.FLAG_FOREGROUND_SERVICE | Notification.FLAG_NO_CLEAR;
        LabNotifications.post(null, id, n);
    }

    public static void background(Service s, boolean remove) {
        Running r = s.labRunning;
        if (r.foreground == 0) return;
        if (remove) LabNotifications.cancel(null, r.foreground, true);
        else LabNotifications.release(r.foreground);
        r.foreground = 0;
    }

    /* ---------- broadcasts ---------- */

    /** Broadcasts only the system may send. */
    private static final Set<String> SYSTEM = new HashSet<>(Arrays.asList(Intent.ACTION_BOOT_COMPLETED, "android.intent.action.LOCKED_BOOT_COMPLETED", Intent.ACTION_BATTERY_CHANGED, Intent.ACTION_BATTERY_LOW, Intent.ACTION_BATTERY_OKAY,
        Intent.ACTION_POWER_CONNECTED, Intent.ACTION_POWER_DISCONNECTED, Intent.ACTION_SCREEN_ON, Intent.ACTION_SCREEN_OFF, Intent.ACTION_USER_PRESENT, Intent.ACTION_TIME_TICK, Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED,
        Intent.ACTION_DATE_CHANGED, Intent.ACTION_AIRPLANE_MODE_CHANGED, Intent.ACTION_HEADSET_PLUG, Intent.ACTION_LOCALE_CHANGED, Intent.ACTION_SHUTDOWN, Intent.ACTION_PACKAGE_ADDED, Intent.ACTION_PACKAGE_REMOVED,
        "android.net.conn.CONNECTIVITY_CHANGE", "android.net.wifi.WIFI_STATE_CHANGED", "android.net.wifi.STATE_CHANGE", "android.bluetooth.adapter.action.STATE_CHANGED", "android.media.RINGER_MODE_CHANGED",
        "android.media.VOLUME_CHANGED_ACTION", "android.provider.Telephony.SMS_RECEIVED", "android.intent.action.PHONE_STATE"));
    /** The ones that still reach a receiver of the manifest. */
    private static final Set<String> FOR_MANIFEST = new HashSet<>(Arrays.asList(Intent.ACTION_BOOT_COMPLETED, "android.intent.action.LOCKED_BOOT_COMPLETED", Intent.ACTION_TIME_CHANGED, Intent.ACTION_TIMEZONE_CHANGED,
        Intent.ACTION_LOCALE_CHANGED, Intent.ACTION_HEADSET_PLUG, "android.provider.Telephony.SMS_RECEIVED", "android.intent.action.PHONE_STATE"));

    public static Intent batteryIntent() {
        return new Intent(Intent.ACTION_BATTERY_CHANGED).putExtra(BatteryManager.EXTRA_LEVEL, battery).putExtra(BatteryManager.EXTRA_SCALE, 100)
            .putExtra(BatteryManager.EXTRA_STATUS, charging ? battery >= 100 ? BatteryManager.BATTERY_STATUS_FULL : BatteryManager.BATTERY_STATUS_CHARGING : BatteryManager.BATTERY_STATUS_DISCHARGING)
            .putExtra(BatteryManager.EXTRA_PLUGGED, charging ? BatteryManager.BATTERY_PLUGGED_AC : 0).putExtra(BatteryManager.EXTRA_HEALTH, BatteryManager.BATTERY_HEALTH_GOOD)
            .putExtra(BatteryManager.EXTRA_PRESENT, true).putExtra(BatteryManager.EXTRA_VOLTAGE, 4100).putExtra(BatteryManager.EXTRA_TEMPERATURE, 280)
            .putExtra(BatteryManager.EXTRA_TECHNOLOGY, "Li-ion").putExtra(BatteryManager.EXTRA_BATTERY_LOW, battery <= 15);
    }

    public static Intent register(Context owner, BroadcastReceiver receiver, IntentFilter filter, android.os.Handler handler, int flags) {
        Intent last = null;
        boolean onlySystem = true;
        for (int i = 0; i < filter.countActions(); i++) {
            String a = filter.getAction(i);
            if (a.equals(Intent.ACTION_BATTERY_CHANGED)) last = batteryIntent();
            else if (sticky.containsKey(a)) last = new Intent(sticky.get(a));
            if (!SYSTEM.contains(a)) onlySystem = false;
        }
        if (receiver == null) return last;
        boolean exported = (flags & Context.RECEIVER_EXPORTED) != 0, own = (flags & Context.RECEIVER_NOT_EXPORTED) != 0;
        if (exported && own) throw new IllegalArgumentException("Receiver can't specify both RECEIVER_EXPORTED and RECEIVER_NOT_EXPORTED flag");
        if (!exported && !own && !onlySystem && LabPermissions.target >= 34)
            throw new SecurityException(LabRuntime.packageName + ": One of RECEIVER_EXPORTED or RECEIVER_NOT_EXPORTED should be specified when a receiver isn't being registered exclusively for system broadcasts");
        Listening l = new Listening();
        l.receiver = receiver;
        l.filter = new IntentFilter(filter);
        l.owner = owner;
        l.handler = handler;
        synchronized (listening) { listening.add(l); }
        if (last != null) {
            Intent first = last;
            LabRuntime.handler().post(() -> { if (listens(l)) receiver.labReceiveSticky(owner, new Intent(first)); });
        }
        return last;
    }

    private static boolean listens(Listening l) { synchronized (listening) { return listening.contains(l); } }

    public static void unregister(BroadcastReceiver receiver) {
        boolean found;
        synchronized (listening) { found = listening.removeIf(l -> l.receiver == receiver); }
        if (!found) throw new IllegalArgumentException("Receiver not registered: " + receiver);
    }

    /** What an activity or a service forgot to give back. */
    static void leaked(Context owner, String what) {
        List<Listening> lost = new ArrayList<>();
        synchronized (listening) { for (Listening l : listening) if (l.owner == owner) lost.add(l); listening.removeAll(lost); }
        for (Listening l : lost) LabRuntime.log("E", "ActivityThread", what + " " + owner.getClass().getName() + " has leaked IntentReceiver " + l.receiver + " that was originally registered here. Are you missing a call to unregisterReceiver()?");
        pendingBinds.removeIf(b -> b.owner == owner);
        for (Running r : new ArrayList<>(running.values())) for (Bound b : new ArrayList<>(r.bound)) {
            if (b.owner != owner) continue;
            LabRuntime.log("E", "ActivityThread", what + " " + owner.getClass().getName() + " has leaked ServiceConnection " + b.connection + " that was originally bound here");
            release(r, b);
        }
    }

    public static void send(Intent intent, boolean ordered, BroadcastReceiver last, int code, String data, Bundle extras) {
        if (SYSTEM.contains(intent.getAction())) throw new SecurityException("Permission Denial: not allowed to send broadcast " + intent.getAction() + " from pid=" + android.os.Process.myPid() + ", uid=10000");
        Intent copy = new Intent(intent);
        copy.labCopyExtras();
        broadcast(copy, ordered, last, code, data, extras);
    }

    public static void sendSticky(Intent intent) {
        LabPermissions.need(null, "android.permission.BROADCAST_STICKY", "Permission Denial: broadcastIntent()");
        sticky.put(intent.getAction(), new Intent(intent));
        send(intent, false, null, 0, null, null);
    }

    public static void removeSticky(Intent intent) { sticky.remove(intent.getAction()); }

    private static final class Stop {
        final int priority;
        final BroadcastReceiver live;
        final Listening listening;
        final String declared;

        Stop(int priority, Listening l, String declared) {
            this.priority = priority;
            listening = l;
            live = l == null ? null : l.receiver;
            this.declared = declared;
        }
    }

    private static void broadcast(Intent intent, boolean ordered, BroadcastReceiver last, int code, String data, Bundle extras) {
        List<Stop> stops = new ArrayList<>();
        String cls = intent.getTargetClassName();
        if (cls.isEmpty()) synchronized (listening) { for (Listening l : listening) if (l.filter.labMatches(intent)) stops.add(new Stop(l.filter.getPriority(), l, null)); }
        boolean direct = !cls.isEmpty() || intent.getPackage() != null;
        boolean known = false;
        for (Declared d : receivers) {
            int priority = 0;
            boolean fits = d.name.equals(cls);
            known |= fits;
            if (cls.isEmpty()) for (IntentFilter f : d.filters) if (f.labMatches(intent)) { fits = true; priority = f.getPriority(); }
            if (!fits || !d.enabled) continue;
            if (intent.getAction() != null && intent.getAction().contains("BOOT_COMPLETED") && !LabPermissions.granted("android.permission.RECEIVE_BOOT_COMPLETED")) {
                LabRuntime.log("W", "BroadcastQueue", "Permission Denial: receiving " + intent + " to " + LabRuntime.packageName + "/" + shorten(d.name) + " requires android.permission.RECEIVE_BOOT_COMPLETED due to sender android (uid 1000)");
                LabRuntime.warn("BOOT_COMPLETED needs <uses-permission android:name=\"android.permission.RECEIVE_BOOT_COMPLETED\" /> / BOOT_COMPLETED için bu izin manifestte olmalı");
                continue;
            }
            if (!direct && LabPermissions.target >= 26 && !FOR_MANIFEST.contains(intent.getAction())) {
                LabRuntime.log("W", "BroadcastQueue", "Background execution not allowed: receiving " + intent + " to " + LabRuntime.packageName + "/" + shorten(d.name));
                LabRuntime.warn("Since Android 8 this broadcast does not reach receivers of the manifest: register it in code, or name the receiver in the intent / Android 8'den beri bu yayın manifestteki alıcıya ulaşmaz: kodda registerReceiver() kullan ya da Intent'te alıcıyı belirt (" + intent.getAction() + ")");
                continue;
            }
            stops.add(new Stop(priority, null, d.name));
        }
        if (!cls.isEmpty() && !known) {
            if (hasReceivers) LabRuntime.warn("The receiver is not in AndroidManifest.xml, so nothing happens / Alıcı AndroidManifest.xml içinde yok, hiçbir şey olmaz: <receiver android:name=\"" + shorten(cls) + "\" />");
            else stops.add(new Stop(0, null, cls));
        }
        if (ordered) stops.sort((a, b) -> Integer.compare(b.priority, a.priority));
        BroadcastReceiver.PendingResult state = new BroadcastReceiver.PendingResult(code, data, extras, ordered, null);
        if (ordered) LabRuntime.handler().post(() -> step(stops, 0, intent, state, last));
        else for (Stop s : stops) (s.listening == null || s.listening.handler == null ? LabRuntime.handler() : s.listening.handler).post(() -> receive(s, intent, new BroadcastReceiver.PendingResult(code, data, extras, false, () -> { })));
    }

    private static boolean receive(Stop s, Intent intent, BroadcastReceiver.PendingResult result) {
        if (s.listening != null && !listens(s.listening)) return true;
        BroadcastReceiver r = s.live != null ? s.live : create(s.declared, BroadcastReceiver.class, "receiver");
        return r.labReceive(s.listening != null ? s.listening.owner : LabRuntime.application(), new Intent(intent), result);
    }

    private static void step(List<Stop> stops, int at, Intent intent, BroadcastReceiver.PendingResult state, BroadcastReceiver last) {
        if (at >= stops.size() || state.getAbortBroadcast()) {
            if (last != null) last.labReceive(LabRuntime.application(), new Intent(intent), new BroadcastReceiver.PendingResult(state.getResultCode(), state.getResultData(), state.getResultExtras(false), true, () -> { }));
            return;
        }
        BroadcastReceiver.PendingResult[] mine = new BroadcastReceiver.PendingResult[1];
        Runnable next = () -> {
            state.setResult(mine[0].getResultCode(), mine[0].getResultData(), mine[0].getResultExtras(false));
            if (mine[0].getAbortBroadcast()) state.abortBroadcast();
            step(stops, at + 1, intent, state, last);
        };
        mine[0] = new BroadcastReceiver.PendingResult(state.getResultCode(), state.getResultData(), state.getResultExtras(false), true, next);
        if (receive(stops.get(at), intent, mine[0])) next.run();
    }

    /* ---------- things that happen to the phone ---------- */

    /** Something the user does with the virtual phone: { action, on, level }. */
    static void system(Map<String, Object> e) {
        String action = LabJson.str(e.get("action"));
        boolean on = Boolean.TRUE.equals(e.get("on"));
        Intent i = new Intent(action);
        excuse();
        switch (action) {
            case Intent.ACTION_BATTERY_CHANGED:
                int was = battery;
                boolean plugged = charging;
                battery = Math.max(0, Math.min(100, LabJson.integer(e.get("level"), battery)));
                if (e.get("on") != null) charging = on;
                broadcast(batteryIntent(), false, null, 0, null, null);
                if (plugged != charging) broadcast(new Intent(charging ? Intent.ACTION_POWER_CONNECTED : Intent.ACTION_POWER_DISCONNECTED), false, null, 0, null, null);
                if (was > 15 && battery <= 15 && !charging) broadcast(new Intent(Intent.ACTION_BATTERY_LOW), false, null, 0, null, null);
                if (was <= 15 && battery > 15) broadcast(new Intent(Intent.ACTION_BATTERY_OKAY), false, null, 0, null, null);
                return;
            case Intent.ACTION_AIRPLANE_MODE_CHANGED: i.putExtra("state", on); break;
            case Intent.ACTION_HEADSET_PLUG: i.putExtra("state", on ? 1 : 0).putExtra("name", "headset").putExtra("microphone", 1); break;
            default: break;
        }
        broadcast(i, false, null, 0, null, null);
    }

    static void ownerGone(Activity a) { leaked(a, "Activity"); }
    static int importance(String channel) { return channel == null ? NotificationManager.IMPORTANCE_DEFAULT : LabNotifications.importance(channel); }
}
