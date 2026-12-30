package com.lab;

import android.app.Activity;
import android.app.Application;
import android.app.Dialog;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.ContextWrapper;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.widget.Toast;

import java.io.File;
import java.lang.reflect.InvocationTargetException;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Process-wide state of a LabSession: activity stack, dialogs, resources and pending output.
 * Everything except the output queues belongs to the UI thread.
 */
public final class LabRuntime {
    /** One entry of the back stack. */
    public static final class ActivityRecord {
        static final int CREATED = 1, STARTED = 2, RESUMED = 3, PAUSED = 4, STOPPED = 5, DESTROYED = 6;

        public final String className;
        public Intent intent;
        public Activity activity;
        public boolean finishing;
        public int resultCode = Activity.RESULT_CANCELED;
        public Intent resultData;
        int state;
        ActivityRecord caller;
        int requestCode = -1;
        final List<Object[]> results = new ArrayList<>();
        /** True while recreate() replaces the activity. */
        public boolean changing;
        /** View models and other objects that outlive recreate(). */
        public final Map<String, Object> retained = new LinkedHashMap<>();

        ActivityRecord(String className, Intent intent) {
            this.className = className;
            this.intent = intent;
        }

        public boolean isResumed() { return state == RESUMED; }
        public boolean isDestroyed() { return state == DESTROYED; }
    }

    /** True only inside LabSession; LabRunner keeps the flat widget model. */
    public static volatile boolean active;
    public static volatile Thread uiThread;
    public static final LabResources res = new LabResources();
    public static String packageName = "";
    public static String appName = "";
    public static boolean landscape;
    public static boolean background;
    static String launcher = "";
    /** True when a phone draws the screens and reports the sizes; otherwise sizes are estimates. */
    public static volatile boolean measured;
    /** The assets folder of the project, or null. */
    public static File assets;
    /** Corner of the content on the screen, in pixels. */
    public static int originX, originY;

    static final List<ActivityRecord> stack = new ArrayList<>();
    static final List<Dialog> dialogs = new ArrayList<>();
    private static final Map<String, String> labels = new LinkedHashMap<>();
    private static final Map<String, String> modes = new LinkedHashMap<>();
    private static final Map<String, String> parents = new LinkedHashMap<>();
    public static int versionCode = 1;
    public static String versionName = "1.0";
    private static String applicationClass = "";
    private static final ArrayDeque<Runnable> ops = new ArrayDeque<>();
    private static Handler handler;
    private static Application application;

    private static final Object outLock = new Object();
    private static final int MAX_LOGS = 1000;
    private static final int MAX_STDOUT = 200_000;
    private static List<Object> toasts = new ArrayList<>();
    private static List<Object> logs = new ArrayList<>();
    private static List<Object> warnings = new ArrayList<>();
    private static StringBuilder stdout = new StringBuilder();
    private static final Set<String> warned = new HashSet<>();
    private static final List<Toast> unshown = new ArrayList<>();
    private static Map<String, Object> external;
    private static int droppedLogs;
    private static volatile boolean waking;
    static Runnable snackbarAction;

    private static final Map<String, Map<String, Object>> prefs = new LinkedHashMap<>();
    private static boolean prefsChanged = true;

    private LabRuntime() {}

    static void init(Map<String, Object> spec, Map<String, Object> savedPrefs) {
        active = true;
        uiThread = Thread.currentThread();
        packageName = LabJson.str(spec.get("packageName"));
        appName = LabJson.str(spec.get("appName"));
        launcher = LabJson.str(spec.get("launcherActivity"));
        for (Object a : LabJson.list(spec.get("activities"))) {
            Map<String, Object> m = LabJson.map(a);
            labels.put(LabJson.str(m.get("fqName")), LabJson.str(m.get("label")));
            modes.put(LabJson.str(m.get("fqName")), LabJson.str(m.get("launchMode")));
            parents.put(LabJson.str(m.get("fqName")), LabJson.str(m.get("parent")));
        }
        versionCode = LabJson.integer(spec.get("versionCode"), 1);
        versionName = spec.get("versionName") == null ? "1.0" : LabJson.str(spec.get("versionName"));
        applicationClass = LabJson.str(spec.get("application"));
        LabPermissions.init(spec);
        LabBackground.init(spec);
        LabNetwork.init(spec);
        LabProviders.init(spec);
        res.load(spec);
        LabLibraries.prepare();
        loadPrefs(savedPrefs);
        display(spec.get("display"), true);
        if (spec.get("assets") != null) assets = new File(LabJson.str(spec.get("assets")));
    }

    /** display: { w, h } in dp of the device, held upright. */
    static void display(Object display, boolean first) {
        Map<String, Object> d = LabJson.map(display);
        int w = LabJson.integer(d.get("w"), 0), h = LabJson.integer(d.get("h"), 0);
        if (w <= 0 || h <= 0) return;
        measured = true;
        LabFormat.SCREEN_W = Math.round(Math.min(w, h) * LabFormat.DENSITY);
        LabFormat.SCREEN_H = Math.round(Math.max(w, h) * LabFormat.DENSITY);
        if (first) landscape = w > h;
    }

    public static boolean isFramework(Class<?> c) {
        String n = c.getName();
        return n.startsWith("android.") || n.startsWith("androidx.") || n.startsWith("com.google.android.material.") || n.startsWith("java.");
    }

    /** Folders of the classes that come from the libraries of the app. */
    private static final java.util.concurrent.ConcurrentHashMap<String, Boolean> fromJar = new java.util.concurrent.ConcurrentHashMap<>();

    /** True for a class that was loaded from a .jar file and not from the project. */
    static boolean isLibrary(String className) {
        return fromJar.computeIfAbsent(className, n -> {
            java.net.URL u = LabRuntime.class.getClassLoader().getResource(n.replace('.', '/') + ".class");
            return u != null && u.getProtocol().equals("jar");
        });
    }

    private static final Map<Class<?>, Map<String, Boolean>> overridden = new java.util.concurrent.ConcurrentHashMap<>();

    /** True when a class of the app, and not of Android, has this method. */
    public static boolean overrides(Class<?> c, String method) {
        if (isFramework(c)) return false;
        return overridden.computeIfAbsent(c, k -> new java.util.concurrent.ConcurrentHashMap<>()).computeIfAbsent(method, k -> {
            for (Class<?> x = c; !isFramework(x); x = x.getSuperclass())
                for (java.lang.reflect.Method m : x.getDeclaredMethods()) if (m.getName().equals(method) && !m.isSynthetic()) return true;
            return false;
        });
    }

    private static final java.util.concurrent.atomic.AtomicBoolean redrawing = new java.util.concurrent.atomic.AtomicBoolean();

    /** The next screen is due; from any thread. */
    public static void redraw() {
        if (!active) return;
        stale = true;
        if (redrawing.compareAndSet(false, true)) handler().post(() -> redrawing.set(false));
    }

    private static volatile boolean stale;
    static boolean isRedrawing() { return stale; }
    static void drawn() { stale = false; }

    private static final List<Runnable> unlaid = new ArrayList<>();

    /** Runs right away once the activity is laid out, otherwise after its first layout. */
    public static boolean whenLaid(Activity a, Runnable r) {
        if (!measured || a == null || a.labLaid) return handler().post(r);
        synchronized (unlaid) { unlaid.add(r); }
        // Nobody may be looking at the phone.
        return handler().postDelayed(() -> { if (take(r)) r.run(); }, 1500);
    }

    private static boolean take(Runnable r) {
        synchronized (unlaid) { return unlaid.remove(r); }
    }

    public static void forget(Runnable r) {
        while (take(r)) { /* also when it was posted twice */ }
        handler().removeCallbacks(r);
    }

    static void laid(Activity a) {
        a.labLaid = true;
        List<Runnable> due;
        synchronized (unlaid) {
            due = new ArrayList<>(unlaid);
            unlaid.clear();
        }
        for (Runnable r : due) handler().post(r);
    }

    public static Application application() {
        if (application == null) application = new Application();
        return application;
    }

    /** Creates the Application class of the manifest before anything else of the app runs. */
    static void startApplication() {
        if (!applicationClass.isEmpty()) application = LabBackground.create(applicationClass, Application.class, "application");
        application().labStart();
        LabProviders.start();
        application().onCreate();
    }

    public static Intent launchIntent() { return new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setClassName(packageName, launcher); }

    /** android:parentActivityName, or null. */
    public static String parentOf(String className) {
        String p = parents.get(className);
        return p == null || p.isEmpty() ? null : p;
    }

    public static Handler handler() {
        if (handler == null) handler = new Handler(Looper.getMainLooper());
        return handler;
    }

    private static File dataDir;

    /** Private storage of the app: databases, files and cache. */
    public static synchronized File dataDir() {
        if (dataDir == null) {
            String dir = System.getenv("LAB_DATA");
            dataDir = dir != null ? new File(dir) : new File(System.getProperty("java.io.tmpdir"), "mobil-lab-data-" + ProcessHandle.current().pid());
        }
        return dataDir;
    }

    /* ---------- output ---------- */

    public static void warn(String text) {
        synchronized (outLock) {
            if (warned.add(text)) warnings.add(text);
        }
    }

    public static void toast(String text, boolean isLong, String action, Runnable onAction) {
        Map<String, Object> t = new LinkedHashMap<>();
        t.put("text", text);
        t.put("duration", isLong ? "long" : "short");
        if (action != null) t.put("action", action);
        synchronized (outLock) {
            if (toasts.size() < 100) toasts.add(t);
        }
        if (action != null) snackbarAction = onAction;
    }

    public static void toastCreated(Toast t) {
        synchronized (outLock) {
            if (unshown.size() < 100) unshown.add(t);
        }
    }

    public static void log(String level, String tag, String message) {
        Map<String, Object> l = new LinkedHashMap<>();
        l.put("level", level);
        l.put("tag", tag == null ? "" : tag);
        l.put("message", message == null ? "null" : message.length() > 8000 ? message.substring(0, 8000) + "..." : message);
        l.put("time", System.currentTimeMillis());
        synchronized (outLock) {
            if (logs.size() < MAX_LOGS) logs.add(l);
            else droppedLogs++;
        }
        wake();
    }

    /** Makes output or progress of a background thread visible without waiting for the next event. */
    public static void wake() {
        if (!active || waking || Thread.currentThread() == uiThread) return;
        waking = true;
        handler().post(() -> waking = false);
    }

    static void print(String text) {
        synchronized (outLock) {
            if (stdout.length() < MAX_STDOUT) stdout.append(text);
        }
    }

    static boolean hasOutput() {
        synchronized (outLock) {
            return !toasts.isEmpty() || !logs.isEmpty() || !warnings.isEmpty() || stdout.length() > 0 || external != null || LabImages.waiting();
        }
    }

    /** Moves everything collected since the last call into one JSON-ready map. */
    static Map<String, Object> takeOutput() {
        Map<String, Object> out = new LinkedHashMap<>();
        if (LabImages.waiting()) out.put("bitmaps", LabImages.take());
        synchronized (outLock) {
            for (Toast t : unshown) {
                if (!t.isShown()) warnings.add("Toast.makeText(\"" + t.getText() + "\") oluşturuldu ama .show() çağrılmadı.");
            }
            unshown.clear();
            if (droppedLogs > 0) warnings.add(droppedLogs + " log satırı gösterilmedi: çok fazla log yazılıyor.");
            droppedLogs = 0;
            out.put("toasts", toasts);
            out.put("logs", logs);
            out.put("stdout", stdout.toString());
            out.put("warnings", warnings);
            out.put("external", external);
            toasts = new ArrayList<>();
            logs = new ArrayList<>();
            warnings = new ArrayList<>();
            stdout = new StringBuilder();
            external = null;
        }
        return out;
    }

    /* ---------- SharedPreferences ---------- */

    private static void loadPrefs(Map<String, Object> saved) {
        for (Map.Entry<String, Object> file : saved.entrySet()) {
            Map<String, Object> store = new LinkedHashMap<>();
            for (Map.Entry<String, Object> e : LabJson.map(file.getValue()).entrySet()) {
                Map<String, Object> m = LabJson.map(e.getValue());
                Object v = m.get("value");
                String s = LabJson.str(v);
                try {
                    switch (LabJson.str(m.get("type"))) {
                        case "int": store.put(e.getKey(), (int) Double.parseDouble(s)); break;
                        case "long": store.put(e.getKey(), v instanceof Number ? ((Number) v).longValue() : Long.parseLong(s)); break;
                        case "float": store.put(e.getKey(), Float.parseFloat(s)); break;
                        case "boolean": store.put(e.getKey(), Boolean.parseBoolean(s)); break;
                        case "string": store.put(e.getKey(), s); break;
                        case "stringSet":
                            Set<String> set = new LinkedHashSet<>();
                            for (Object x : LabJson.list(v)) set.add(LabJson.str(x));
                            store.put(e.getKey(), set);
                            break;
                        default: break;
                    }
                } catch (NumberFormatException ignored) {
                    // A damaged entry is dropped.
                }
            }
            prefs.put(file.getKey(), store);
        }
    }

    public static Map<String, Object> prefStore(String name) {
        synchronized (prefs) {
            return prefs.computeIfAbsent(name, k -> new LinkedHashMap<>());
        }
    }

    public static void prefsChanged() {
        synchronized (prefs) {
            prefsChanged = true;
        }
    }

    /** All files as typed JSON, or null when nothing changed since the last call. */
    static String takePrefs() {
        synchronized (prefs) {
            if (!prefsChanged) return null;
            prefsChanged = false;
            StringBuilder sb = new StringBuilder("{");
            for (Map.Entry<String, Map<String, Object>> f : prefs.entrySet()) {
                LabJson.key(sb, f.getKey()).append('{');
                synchronized (f.getValue()) {
                    for (Map.Entry<String, Object> e : f.getValue().entrySet()) {
                        Object v = e.getValue();
                        String type = v instanceof Integer ? "int" : v instanceof Long ? "long" : v instanceof Float ? "float"
                            : v instanceof Boolean ? "boolean" : v instanceof Set ? "stringSet" : "string";
                        LabJson.key(sb, e.getKey()).append("{\"type\":\"").append(type).append("\",\"value\":");
                        LabJson.write(sb, v).append('}');
                    }
                }
                sb.append('}');
            }
            return sb.append('}').toString();
        }
    }

    /* ---------- activities ---------- */

    public static ActivityRecord top() {
        return stack.isEmpty() ? null : stack.get(stack.size() - 1);
    }

    public static Activity topActivity() {
        ActivityRecord r = top();
        return r == null ? null : r.activity;
    }

    public static boolean isRoot(ActivityRecord r) {
        return !stack.isEmpty() && stack.get(0) == r;
    }

    public static String label(String className) {
        String l = labels.get(className);
        return l == null || l.isEmpty() ? appName : l;
    }

    public static void op(Runnable r) {
        ops.add(r);
    }

    /** Runs queued activity transitions; Android runs them right after the current callback too. */
    static void runOps() {
        int n = 0;
        while (!ops.isEmpty()) {
            if (++n > 200) throw new IllegalStateException("Activity'ler birbirini durmadan başlatıyor (startActivity döngüsü)");
            ops.poll().run();
        }
    }

    /** startActivity(): explicit intents open an activity, the rest is reported as "external". */
    public static void startActivity(Intent intent, final Activity caller, final int requestCode) {
        if (intent == null) throw new NullPointerException("Attempt to invoke virtual method on a null Intent reference");
        final Intent copy = new Intent(intent);
        final ActivityRecord from = caller == null ? null : caller.labRecord;
        String cls = copy.getTargetClassName();
        if (LabPermissions.ACTION.equals(copy.getAction()) && from != null) {
            String[] names = copy.getStringArrayExtra(LabPermissions.NAMES);
            permissionsAsked(names);
            LabPermissions.ask(from, names, (grants) -> deliver(from, requestCode, Activity.RESULT_OK, LabPermissions.result(names, grants)));
            return;
        }
        if (from == null && (copy.getFlags() & Intent.FLAG_ACTIVITY_NEW_TASK) == 0 && LabPermissions.declared != null)
            throw new android.util.AndroidRuntimeException("Calling startActivity() from outside of an Activity context requires the FLAG_ACTIVITY_NEW_TASK flag. Is this really what you want?");
        if (from == null && (background || top() == null)) {
            log("W", "ActivityTaskManager", "Background activity launch blocked! " + copy);
            warn("Since Android 10 an app in the background cannot open a screen; show a notification instead / Android 10'dan beri arka plandaki uygulama ekran açamaz; bunun yerine bildirim göster");
            return;
        }
        if ("android.settings.REQUEST_SCHEDULE_EXACT_ALARM".equals(copy.getAction()) && from != null) {
            exactAlarms(from, requestCode);
            return;
        }
        if (cls.isEmpty()) {
            external = describe(copy);
            log("I", "ActivityTaskManager", "START " + copy);
            if (requestCode >= 0 && from != null) op(() -> deliver(from, requestCode, Activity.RESULT_CANCELED, null));
            return;
        }
        if (!labels.isEmpty() && !labels.containsKey(cls))
            throw new ActivityNotFoundException("Unable to find explicit activity class {" + packageName + "/" + cls
                + "}; have you declared this activity in your AndroidManifest.xml?");
        copy.labCopyExtras();
        op(() -> launch(copy, from, requestCode));
    }

    /** The settings page where the user allows exact alarms. */
    private static void exactAlarms(ActivityRecord from, int requestCode) {
        boolean tr = java.util.Locale.getDefault().getLanguage().equals("tr");
        op(() -> {
            permissionPause(from);
            Runnable back = () -> op(() -> {
                if (requestCode >= 0) deliver(from, requestCode, Activity.RESULT_CANCELED, null);
                permissionResume(from);
            });
            new android.app.AlertDialog.Builder(application()).setCancelable(false).setTitle(tr ? "Alarmlar ve hatırlatıcılar" : "Alarms & reminders")
                .setMessage(tr ? appName + " uygulamasının alarm kurmasına izin verilsin mi?" : "Allow " + appName + " to set alarms and reminders?")
                .setPositiveButton(tr ? "İzin ver" : "Allow", (d, w) -> { LabPermissions.allow("android.permission.SCHEDULE_EXACT_ALARM"); back.run(); })
                .setNegativeButton(tr ? "İzin verme" : "Don't allow", (d, w) -> back.run()).show();
        });
    }

    /** A question of the system covers the activity. */
    static void permissionPause(ActivityRecord r) { if (r == top() && !r.finishing && !r.isDestroyed()) pause(r); }
    static void permissionResume(ActivityRecord r) { if (r == top() && !background && r.state == ActivityRecord.PAUSED) resume(r); }

    /** A tap on a notification or an alarm: the app comes to the front and the activity opens. */
    static void openFromOutside(Intent[] intents) {
        for (Intent i : intents) {
            String cls = i.getTargetClassName();
            if (cls.isEmpty()) {
                external = describe(i);
                log("I", "ActivityTaskManager", "START " + i);
                continue;
            }
            if (!labels.isEmpty() && !labels.containsKey(cls)) {
                log("E", "ActivityTaskManager", "Unable to find explicit activity class {" + packageName + "/" + cls + "}; have you declared this activity in your AndroidManifest.xml?");
                continue;
            }
            op(() -> {
                boolean was = background;
                background = false;
                if (was) androidx.lifecycle.ProcessLifecycleOwner.labState(true);
                launch(i, null, -1);
            });
        }
    }

    private static Map<String, Object> describe(Intent i) {
        Intent target = i;
        if (Intent.ACTION_CHOOSER.equals(i.getAction())) {
            Object inner = i.getExtrasMap().get(Intent.EXTRA_INTENT);
            if (inner instanceof Intent) target = (Intent) inner;
        }
        Map<String, Object> m = new LinkedHashMap<>();
        Map<String, Object> extras = new LinkedHashMap<>();
        for (Map.Entry<String, Object> e : target.getExtrasMap().entrySet()) extras.put(e.getKey(), LabJson.str(e.getValue()));
        m.put("action", target.getAction());
        m.put("data", target.getDataString());
        m.put("type", target.getType());
        m.put("extras", extras);
        return m;
    }

    static void launch(Intent intent, ActivityRecord caller, int requestCode) {
        String cls = intent.getTargetClassName();
        String mode = modes.getOrDefault(cls, "");
        int flags = intent.getFlags() | (mode.equals("singleTop") ? Intent.FLAG_ACTIVITY_SINGLE_TOP : mode.equals("singleTask") || mode.equals("singleInstance") ? Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP : 0);
        ActivityRecord prev = top();
        List<ActivityRecord> closing = new ArrayList<>();
        if ((flags & Intent.FLAG_ACTIVITY_CLEAR_TASK) != 0) closing.addAll(stack);
        boolean single = (flags & Intent.FLAG_ACTIVITY_SINGLE_TOP) != 0;
        if ((flags & Intent.FLAG_ACTIVITY_CLEAR_TOP) != 0) {
            ActivityRecord found = null;
            for (ActivityRecord r : stack) if (r.className.equals(cls) && !r.finishing) found = r;
            if (found != null) {
                if (prev != found) pause(prev);
                List<ActivityRecord> above = new ArrayList<>(stack.subList(stack.indexOf(found) + (single ? 1 : 0), stack.size()));
                if (single) {
                    stack.removeAll(above);
                    newIntent(found, intent);
                    for (ActivityRecord r : above) destroy(r);
                    return;
                }
                closing.addAll(above);
            }
        } else if (single && prev != null && prev.className.equals(cls) && !prev.finishing) {
            newIntent(prev, intent);
            return;
        }
        if (prev != null) pause(prev);
        ActivityRecord r = new ActivityRecord(cls, intent);
        r.caller = caller;
        r.requestCode = requestCode;
        stack.removeAll(closing);
        stack.add(r);
        create(r, null);
        if (!r.finishing && !background) {
            start(r);
            resume(r);
        }
        for (ActivityRecord c : closing) destroy(c);
        if (prev != null && !closing.contains(prev) && !prev.finishing && prev.state == ActivityRecord.PAUSED) stop(prev);
    }

    private static void newIntent(ActivityRecord r, Intent intent) {
        pause(r);
        r.intent = intent;
        if (r.state == ActivityRecord.STOPPED) {
            r.activity.labCall("onRestart", null);
            start(r);
        }
        r.activity.labNewIntent(intent);
        resume(r);
    }

    static void create(ActivityRecord r, Bundle saved) {
        Object o;
        try {
            o = Class.forName(r.className).getDeclaredConstructor().newInstance();
        } catch (InvocationTargetException e) {
            throw LabRuntime.<RuntimeException>sneaky(e.getCause());
        } catch (ReflectiveOperationException e) {
            throw new RuntimeException("Unable to instantiate activity ComponentInfo{" + packageName + "/" + r.className + "}: " + e, e);
        }
        if (!(o instanceof Activity)) throw new ClassCastException(r.className + " bir Activity sınıfı değil (extends AppCompatActivity eksik)");
        r.activity = (Activity) o;
        r.activity.labAttach(r);
        r.state = ActivityRecord.CREATED;
        r.activity.labCall("onCreate", saved);
    }

    @SuppressWarnings("unchecked")
    static <T extends Throwable> T sneaky(Throwable t) throws T {
        throw (T) t;
    }

    private static void start(ActivityRecord r) {
        r.state = ActivityRecord.STARTED;
        r.activity.labCall("onStart", null);
    }

    private static void resume(ActivityRecord r) {
        if (r.finishing) return;
        List<Object[]> results = new ArrayList<>(r.results);
        r.results.clear();
        for (Object[] x : results) r.activity.labResult((Integer) x[0], (Integer) x[1], (Intent) x[2]);
        if (r.finishing) return;
        r.state = ActivityRecord.RESUMED;
        r.activity.labCall("onResume", null);
    }

    private static void pause(ActivityRecord r) {
        if (r.state != ActivityRecord.RESUMED) return;
        r.state = ActivityRecord.PAUSED;
        r.activity.labCall("onPause", null);
    }

    private static void stop(ActivityRecord r) {
        if (r.state != ActivityRecord.PAUSED && r.state != ActivityRecord.STARTED) return;
        r.state = ActivityRecord.STOPPED;
        r.activity.labContent().labWindow(true, false);
        r.activity.labCall("onStop", null);
        if (!r.finishing) r.activity.labSave(new Bundle());
    }

    private static void destroy(ActivityRecord r) {
        r.finishing = true;
        if (r.state == ActivityRecord.DESTROYED) return;
        pause(r);
        stop(r);
        r.state = ActivityRecord.DESTROYED;
        r.activity.labCall("onDestroy", null);
        r.activity.labContent().labWindow(false, false);
        dismissOwned(r.activity);
        LabBackground.ownerGone(r.activity);
        if (stack.isEmpty()) LabBackground.hidden();
    }

    private static void deliver(ActivityRecord to, int requestCode, int resultCode, Intent data) {
        if (to.isDestroyed()) return;
        if (to.state == ActivityRecord.RESUMED) to.activity.labResult(requestCode, resultCode, data);
        else to.results.add(new Object[]{requestCode, resultCode, data});
    }

    public static void finish(final ActivityRecord r) {
        if (r == null || r.finishing) return;
        r.finishing = true;
        op(() -> finishNow(r));
    }

    public static void finishAll() {
        for (ActivityRecord r : new ArrayList<>(stack)) finish(r);
    }

    private static void finishNow(ActivityRecord r) {
        int at = stack.indexOf(r);
        if (at < 0) return;
        boolean wasTop = at == stack.size() - 1;
        pause(r);
        stack.remove(r);
        if (r.caller != null && r.requestCode >= 0) deliver(r.caller, r.requestCode, r.resultCode, r.resultData);
        ActivityRecord next = top();
        if (wasTop && next != null && !next.finishing && !background) bringUp(next);
        destroy(r);
    }

    private static void bringUp(ActivityRecord r) {
        if (r.state == ActivityRecord.STOPPED) r.activity.labCall("onRestart", null);
        if (r.state == ActivityRecord.STOPPED || r.state == ActivityRecord.CREATED) start(r);
        if (r.state != ActivityRecord.RESUMED) resume(r);
    }

    static void goHome() {
        if (background) return;
        background = true;
        ActivityRecord r = top();
        if (r == null) return;
        r.activity.labLeave();
        pause(r);
        stop(r);
        androidx.lifecycle.ProcessLifecycleOwner.labState(false);
        LabBackground.hidden();
    }

    static void comeBack() {
        boolean was = background;
        background = false;
        ActivityRecord r = top();
        if (r == null) op(() -> launch(launchIntent(), null, -1));
        else if (was) bringUp(r);
        if (was || r == null) androidx.lifecycle.ProcessLifecycleOwner.labState(true);
    }

    public static void moveToBack() {
        op(LabRuntime::goHome);
    }

    public static void recreate(final ActivityRecord r) {
        op(() -> {
            if (r.finishing || r.isDestroyed()) return;
            boolean front = r == top() && !background;
            r.changing = true;
            pause(r);
            if (r.state != ActivityRecord.STOPPED) stop(r);
            Bundle saved = r.activity.labSaved();
            r.state = ActivityRecord.DESTROYED;
            r.activity.labCall("onDestroy", null);
            r.activity.labContent().labWindow(false, false);
            dismissOwned(r.activity);
            LabBackground.ownerGone(r.activity);
            r.changing = false;
            create(r, saved);
            if (r.finishing) return;
            start(r);
            r.activity.labRestore(saved);
            if (front) resume(r);
            else stop(r);
        });
    }

    public static void setLandscape(boolean on) {
        if (landscape == on) return;
        landscape = on;
        if (top() != null) recreate(top());
    }

    private static final Set<String> asked = new HashSet<>();

    /** The request is remembered for warnings. */
    public static void permissionsAsked(String... names) {
        asked.addAll(java.util.Arrays.asList(names));
    }

    static boolean wasAsked(String permission) {
        return asked.contains(permission);
    }

    /* ---------- dialogs ---------- */

    public static Dialog topDialog() {
        return dialogs.isEmpty() ? null : dialogs.get(dialogs.size() - 1);
    }

    public static void dialogShown(Dialog d) {
        dialogs.remove(d);
        dialogs.add(d);
    }

    public static void dialogClosed(Dialog d) {
        dialogs.remove(d);
    }

    private static void dismissOwned(Activity a) {
        for (Dialog d : new ArrayList<>(dialogs)) {
            if (d.getOwnerActivity() != a) continue;
            dialogs.remove(d);
            log("E", "WindowManager", "Activity " + a.getClass().getName() + " has leaked window: dialog was still open in onDestroy()");
        }
    }

    /** The activity behind a view or dialog context. */
    public static Activity activityOf(Context c) {
        for (Context x = c; x != null; x = x instanceof ContextWrapper ? ((ContextWrapper) x).getBaseContext() : null) {
            if (x instanceof Activity) return (Activity) x;
        }
        return null;
    }
}
