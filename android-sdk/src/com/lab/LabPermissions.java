package com.lab;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.util.ArrayDeque;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Consumer;

/** Permissions of the app: what the manifest declares and what the user allowed. */
public final class LabPermissions {
    public static final String ACTION = "androidx.activity.result.contract.action.REQUEST_PERMISSIONS";
    public static final String NAMES = "androidx.activity.result.contract.extra.PERMISSIONS";
    public static final String GRANTS = "androidx.activity.result.contract.extra.PERMISSION_GRANT_RESULTS";
    private static final String P = "android.permission.";

    /** Permission -> what the phone asks, in English and Turkish. */
    private static final Map<String, String[]> DANGEROUS = new HashMap<>();

    private static void group(String en, String tr, String... names) {
        for (String n : names) DANGEROUS.put(P + n, new String[]{en, tr});
    }

    static {
        group("send you notifications", "size bildirim göndermesine", "POST_NOTIFICATIONS");
        group("take pictures and record video", "fotoğraf çekmesine ve video kaydetmesine", "CAMERA");
        group("record audio", "ses kaydetmesine", "RECORD_AUDIO");
        group("access this device's location", "bu cihazın konumuna erişmesine", "ACCESS_FINE_LOCATION", "ACCESS_COARSE_LOCATION", "ACCESS_BACKGROUND_LOCATION");
        group("access your contacts", "kişilerinize erişmesine", "READ_CONTACTS", "WRITE_CONTACTS", "GET_ACCOUNTS");
        group("make and manage phone calls", "telefon etmesine ve aramaları yönetmesine", "CALL_PHONE", "READ_PHONE_STATE", "READ_PHONE_NUMBERS", "ANSWER_PHONE_CALLS");
        group("access your phone call logs", "arama kayıtlarınıza erişmesine", "READ_CALL_LOG", "WRITE_CALL_LOG");
        group("send and view SMS messages", "SMS mesajları göndermesine ve görüntülemesine", "SEND_SMS", "RECEIVE_SMS", "READ_SMS", "RECEIVE_MMS");
        group("access your calendar", "takviminize erişmesine", "READ_CALENDAR", "WRITE_CALENDAR");
        group("access photos and videos on this device", "bu cihazdaki fotoğraf ve videolara erişmesine", "READ_MEDIA_IMAGES", "READ_MEDIA_VIDEO");
        group("access music and audio on this device", "bu cihazdaki müzik ve seslere erişmesine", "READ_MEDIA_AUDIO");
        group("access photos and files on this device", "bu cihazdaki fotoğraf ve dosyalara erişmesine", "READ_EXTERNAL_STORAGE", "WRITE_EXTERNAL_STORAGE");
        group("access your physical activity", "fiziksel aktivitenize erişmesine", "ACTIVITY_RECOGNITION");
        group("access sensor data about your vital signs", "vücut sensörlerine erişmesine", "BODY_SENSORS");
        group("find, connect to and determine the position of nearby devices", "yakındaki cihazları bulup bağlanmasına", "BLUETOOTH_CONNECT", "BLUETOOTH_SCAN", "BLUETOOTH_ADVERTISE", "NEARBY_WIFI_DEVICES");
    }

    /** null: the manifest is not known (tests of single classes), everything is allowed. */
    static Set<String> declared;
    static int target = 35;
    private static Map<String, Object> answers;
    private static final ArrayDeque<Runnable> waiting = new ArrayDeque<>();
    private static boolean asking;

    private LabPermissions() {}

    static void init(Map<String, Object> spec) {
        declared = spec.get("permissions") == null ? null : new HashSet<>();
        if (declared != null) for (Object p : LabJson.list(spec.get("permissions"))) declared.add(LabJson.str(p));
        target = LabJson.integer(spec.get("targetSdk"), 35);
    }

    private static File file() { return new File(LabRuntime.dataDir(), "permissions.json"); }

    private static synchronized Map<String, Object> answers() {
        if (answers == null) {
            answers = new LinkedHashMap<>();
            try { if (file().isFile()) answers.putAll(LabJson.map(LabJson.parse(new String(Files.readAllBytes(file().toPath()), StandardCharsets.UTF_8)))); } catch (IOException | RuntimeException e) { /* asked again */ }
        }
        return answers;
    }

    private static synchronized void remember(String name, int value) {
        answers().put(name, value);
        StringBuilder sb = new StringBuilder();
        LabJson.write(sb, answers);
        try {
            file().getParentFile().mkdirs();
            Files.write(file().toPath(), sb.toString().getBytes(StandardCharsets.UTF_8));
        } catch (IOException e) { /* asked again in the next run */ }
    }

    /** Newer Android versions never give these to apps that target them. */
    private static boolean gone(String name) {
        return name.equals(P + "READ_EXTERNAL_STORAGE") && target >= 33 || name.equals(P + "WRITE_EXTERNAL_STORAGE") && target >= 30;
    }

    public static boolean declared(String name) { return declared == null || declared.contains(name); }

    public static boolean granted(String name) {
        if (!LabRuntime.active || declared == null) return true;
        if (!declared.contains(name) || gone(name)) return false;
        if (name.equals(P + "SCHEDULE_EXACT_ALARM") && target >= 33) return LabJson.integer(answers().get(name), 0) == 1;
        return !DANGEROUS.containsKey(name) || LabJson.integer(answers().get(name), 0) == 1;
    }

    public static int check(String name) {
        if (name == null) throw new IllegalArgumentException("permission is null");
        return granted(name) ? PackageManager.PERMISSION_GRANTED : PackageManager.PERMISSION_DENIED;
    }

    /** Denied once: the app should explain why it needs the permission. */
    public static boolean rationale(String name) { return declared != null && declared.contains(name) && !gone(name) && LabJson.integer(answers().get(name), 0) == -1; }

    static void allow(String name) { remember(name, 1); }

    /** Asks for everything that is not allowed yet, one question after another, then reports. */
    static void ask(LabRuntime.ActivityRecord from, String[] names, Consumer<int[]> done) {
        if (names == null || names.length == 0) throw new IllegalArgumentException("Permission array is null or empty");
        LabRuntime.op(() -> {
            waiting.add(() -> next(from, names.clone(), new HashSet<>(), done));
            if (!asking) more();
        });
    }

    private static void more() {
        Runnable r = waiting.poll();
        asking = r != null;
        if (r != null) r.run();
    }

    private static void next(LabRuntime.ActivityRecord from, String[] names, Set<String> asked, Consumer<int[]> done) {
        boolean tr = Locale.getDefault().getLanguage().equals("tr");
        for (String n : names) {
            if (n == null) throw new IllegalArgumentException("Permission cannot be null or empty");
            if (declared != null && !declared.contains(n)) {
                LabRuntime.warn((tr ? "İzin manifestte yok, telefon sormadan reddeder: " : "The permission is not in the manifest, so the phone denies it without asking: ") + "<uses-permission android:name=\"" + n + "\" />");
                continue;
            }
            String[] text = DANGEROUS.get(n);
            if (granted(n) || text == null || gone(n) || asked.contains(text[0]) || LabJson.integer(answers().get(n), 0) <= -2) continue;
            asked.add(text[0]);
            LabRuntime.permissionPause(from);
            AlertDialog.Builder b = new AlertDialog.Builder(LabRuntime.application());
            b.setMessage(tr ? LabRuntime.appName + " uygulamasının " + text[1] + " izin verilsin mi?" : "Allow " + LabRuntime.appName + " to " + text[0] + "?");
            b.setCancelable(false);
            Consumer<Boolean> answer = (yes) -> {
                for (String x : names) if (DANGEROUS.get(x) == text && declared(x) && !granted(x)) remember(x, yes ? 1 : LabJson.integer(answers().get(x), 0) - 1);
                next(from, names, asked, done);
            };
            b.setPositiveButton(tr ? "İzin ver" : "Allow", (d, w) -> answer.accept(true));
            b.setNegativeButton(tr ? "İzin verme" : "Don't allow", (d, w) -> answer.accept(false));
            b.show();
            return;
        }
        int[] grants = new int[names.length];
        for (int i = 0; i < names.length; i++) grants[i] = check(names[i]);
        LabRuntime.op(() -> {
            if (!from.isDestroyed()) done.accept(grants);
            LabRuntime.permissionResume(from);
            more();
        });
    }

    /** The answer of the contracts RequestPermission and RequestMultiplePermissions. */
    static Intent result(String[] names, int[] grants) { return new Intent(ACTION).putExtra(NAMES, names).putExtra(GRANTS, grants); }

    public static void request(Activity a, String[] names, int code, Consumer<int[]> done) {
        LabRuntime.permissionsAsked(names);
        LabRuntime.ActivityRecord r = a.labRecord;
        if (r == null) a.onRequestPermissionsResult(code, names, new int[names.length]);
        else ask(r, names, done != null ? done : (grants) -> r.activity.onRequestPermissionsResult(code, names, grants));
    }

    public static int target() { return target; }

    /** Throws like the system does when a permission is missing. */
    public static void need(Context c, String name, String what) {
        if (!granted(name)) throw new SecurityException(what + ": Neither user 10000 nor current process has " + name + ".");
    }
}
