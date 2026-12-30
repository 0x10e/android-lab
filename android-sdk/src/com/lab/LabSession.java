package com.lab;

import android.content.Intent;
import android.os.Looper;
import android.os.Message;
import android.os.SystemClock;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Long-lived app process behind the virtual phone. Reads one JSON event per stdin line and answers
 * with one JSON screen per stdout line; every line starts with a token so user output cannot be mistaken for it.
 */
public final class LabSession {
    private static final int PUSH_EVERY_MS = 50;
    private static final int DRAIN_MS = 30;

    private static final Capture OUT = new Capture("I", "System.out");
    private static final Capture ERR = new Capture("W", "System.err");

    private static PrintStream wire;
    private static String token = "";
    private static long anrMs = 5000;
    private static String lastCore = "";
    private static LabRuntime.ActivityRecord lastTop;
    private static long lastPush;
    /** How long the last screen took to write: moving pictures come as fast as this allows. */
    private static long lastCost;
    private static boolean dead;

    /** Start of the callback now running on the UI thread, 0 when idle. */
    private static volatile long busySince;
    private static volatile Object currentId;

    private LabSession() {}

    public static void main(String[] args) throws IOException {
        InputStream in = System.in;
        wire = System.out;
        System.setIn(new ByteArrayInputStream(new byte[0]));
        System.setOut(new PrintStream(OUT, true, "UTF-8"));
        System.setErr(new PrintStream(ERR, true, "UTF-8"));

        final BufferedReader reader = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8));
        String first = reader.readLine();
        if (first == null) return;
        final Map<String, Object> init = LabJson.map(LabJson.parse(first));
        token = LabJson.str(init.get("token"));
        anrMs = LabJson.integer(init.get("anrMs"), 5000);
        Looper.labPrepareMain();
        LabRuntime.init(LabJson.map(init.get("spec")), LabJson.map(init.get("prefs")));

        Thread.setDefaultUncaughtExceptionHandler((t, e) -> die("crash", describe(e, t.getName())));
        Runtime.getRuntime().addShutdownHook(new Thread(() -> die("exit", null)));
        daemon("lab-stdin", () -> readEvents(reader));
        // With a debugger the app may stand still on purpose.
        if (anrMs > 0) daemon("lab-watchdog", LabSession::watch);

        handle(init.get("id"), () -> LabRuntime.op(() -> { LabRuntime.startApplication();
            LabRuntime.launch(LabRuntime.launchIntent(), null, -1); }));
        loop();
    }

    private static void daemon(String name, Runnable r) {
        Thread t = new Thread(r, name);
        t.setDaemon(true);
        t.start();
    }

    private static void readEvents(BufferedReader reader) {
        try {
            String line;
            while ((line = reader.readLine()) != null) {
                final Map<String, Object> m = LabJson.map(LabJson.parse(line));
                Looper.getMainLooper().labPostEvent(() -> handle(m.get("id"), () -> LabEvents.dispatch(LabJson.map(m.get("event")))));
            }
        } catch (IOException | RuntimeException e) {
            // A broken pipe means the owner is gone.
        }
        Runtime.getRuntime().halt(0);
    }

    /* ---------- UI thread ---------- */

    private static void loop() {
        Looper main = Looper.getMainLooper();
        long checkAt = 0;
        while (true) {
            Message m = main.labNext(checkAt);
            if (m != null) {
                if (m.labIsEvent()) {
                    m.labRun();
                    checkAt = 0;
                } else {
                    guarded(m::labRun);
                    if (checkAt == 0) checkAt = Math.max(SystemClock.uptimeMillis(), lastPush + (LabFrames.moving() || LabRuntime.isRedrawing() ? Math.max(16, Math.min(PUSH_EVERY_MS * 2, lastCost * 3)) : PUSH_EVERY_MS));
                }
            }
            if (checkAt != 0 && SystemClock.uptimeMillis() >= checkAt) {
                checkAt = 0;
                push();
            }
        }
    }

    /** Runs app code; an exception ends the app like on a real phone. */
    private static void guarded(Runnable r) {
        busySince = System.nanoTime();
        try {
            r.run();
            LabRuntime.runOps();
        } catch (Throwable t) {
            die("crash", describe(t, "main"));
        } finally {
            busySince = 0;
        }
    }

    private static void handle(Object id, Runnable work) {
        currentId = id;
        guarded(work);
        // Work posted by the callback (handler.post, runOnUiThread) belongs to the same screen.
        long until = SystemClock.uptimeMillis() + DRAIN_MS;
        Message m;
        while (SystemClock.uptimeMillis() <= until && (m = Looper.getMainLooper().labNextDue()) != null) guarded(m::labRun);
        send(id);
    }

    private static void push() {
        String core = screen();
        if (core.equals(lastCore) && !LabRuntime.hasOutput()) {
            lastPush = SystemClock.uptimeMillis();
            return;
        }
        send(null, core);
    }

    private static String screen() {
        long from = SystemClock.uptimeMillis();
        LabRuntime.drawn();
        guarded(LabScreen::layout);
        final String[] core = new String[1];
        guarded(() -> core[0] = LabScreen.core());
        lastCost = SystemClock.uptimeMillis() - from;
        return core[0];
    }

    private static void send(final Object id) {
        send(id, screen());
    }

    private static void send(final Object id, String core) {
        lastCore = core;
        lastPush = SystemClock.uptimeMillis();
        boolean navigated = lastTop != null && lastTop != LabRuntime.top();
        lastTop = LabRuntime.top();
        StringBuilder sb = envelope(id);
        LabJson.key(sb, "navigated").append(navigated);
        LabJson.key(sb, "core").append(core);
        currentId = null;
        write(sb.append('}'));
        // Every activity is finished: the app has closed.
        if (lastTop == null && !LabBackground.busy()) Runtime.getRuntime().halt(0);
    }

    private static StringBuilder envelope(Object id) {
        StringBuilder sb = new StringBuilder("{");
        LabJson.write(LabJson.key(sb, "id"), id);
        OUT.endPartial();
        ERR.endPartial();
        LabJson.write(LabJson.key(sb, "out"), LabRuntime.takeOutput());
        String prefs = LabRuntime.takePrefs();
        if (prefs != null) LabJson.key(sb, "prefs").append(prefs);
        return sb;
    }

    private static void write(StringBuilder json) {
        synchronized (wire) {
            wire.print(token + json + "\n");
            wire.flush();
        }
    }

    /* ---------- the end of the process ---------- */

    /** Sends the last message ("crash", "anr" or "exit") and stops the JVM. Callable from any thread. */
    private static synchronized void die(String kind, Map<String, Object> crashed) {
        if (dead) return;
        dead = true;
        try {
            StringBuilder sb = envelope(currentId);
            LabJson.quote(LabJson.key(sb, "end"), kind);
            LabJson.write(LabJson.key(sb, "crashed"), crashed);
            write(sb.append('}'));
        } finally {
            Runtime.getRuntime().halt(0);
        }
    }

    private static void watch() {
        while (true) {
            try {
                Thread.sleep(100);
            } catch (InterruptedException e) {
                return;
            }
            long since = busySince;
            if (since == 0 || (System.nanoTime() - since) / 1_000_000 < anrMs) continue;
            Thread ui = LabRuntime.uiThread;
            Map<String, Object> c = new LinkedHashMap<>();
            c.put("message", "Uygulama yanıt vermiyor (ANR): sonsuz döngü olabilir");
            StackTraceElement[] st = ui.getStackTrace();
            c.put("stack", "ANR in " + LabRuntime.packageName + frames(st));
            locate(c, st);
            LabRuntime.log("E", "ActivityManager", "ANR in " + LabRuntime.packageName + frames(st));
            die("anr", c);
        }
    }

    private static boolean isUser(StackTraceElement e) {
        String c = e.getClassName();
        return e.getLineNumber() > 0 && !c.startsWith("android.") && !c.startsWith("androidx.") && !c.startsWith("com.google.android.material.")
            && !c.startsWith("com.lab.Lab") && !c.startsWith("java.") && !c.startsWith("javax.") && !c.startsWith("jdk.") && !c.startsWith("sun.")
            && !c.startsWith("org.json.") && !LabRuntime.isLibrary(c);
    }

    private static boolean locate(Map<String, Object> out, StackTraceElement[] trace) {
        out.putIfAbsent("file", null);
        out.putIfAbsent("line", 0);
        for (StackTraceElement e : trace) {
            if (!isUser(e)) continue;
            out.put("file", e.getFileName());
            out.put("line", e.getLineNumber());
            out.put("className", e.getClassName());
            return true;
        }
        return false;
    }

    private static String frames(StackTraceElement[] trace) {
        StringBuilder sb = new StringBuilder();
        int n = 0;
        for (StackTraceElement e : trace) {
            String c = e.getClassName();
            if (c.startsWith("com.lab.Lab") || c.startsWith("jdk.internal.") || c.startsWith("java.lang.reflect.")) continue;
            if (++n > 40) {
                sb.append("\n\t... ").append(trace.length - 40).append(" more");
                break;
            }
            sb.append("\n\tat ").append(c).append('.').append(e.getMethodName()).append('(').append(e.getFileName()).append(':').append(e.getLineNumber()).append(')');
        }
        return sb.toString();
    }

    private static Map<String, Object> describe(Throwable t, String thread) {
        Map<String, Object> c = new LinkedHashMap<>();
        List<Throwable> chain = new ArrayList<>();
        for (Throwable x = t; x != null && !chain.contains(x); x = x.getCause()) chain.add(x);
        Throwable root = chain.get(chain.size() - 1);
        String message = root.getClass().getSimpleName() + (root.getMessage() == null ? "" : ": " + root.getMessage());
        if ("Stub!".equals(root.getMessage())) message = "Works only on a real phone or the emulator, the virtual phone does not have this / Yalnızca gerçek telefonda veya emülatörde çalışır: " + root.getStackTrace()[0].getClassName() + "." + root.getStackTrace()[0].getMethodName() + "()";
        if (root instanceof StackOverflowError) message += " (sonsuz özyineleme olabilir)";
        if (root instanceof OutOfMemoryError) message += " (bellek doldu, sonsuz döngü olabilir)";
        StringBuilder stack = new StringBuilder();
        for (Throwable x : chain) stack.append(stack.length() > 0 ? "\nCaused by: " : "").append(x).append(frames(x.getStackTrace()));
        c.put("message", message);
        c.put("stack", stack.toString());
        // The innermost cause that touches user code names the line to fix.
        for (int i = chain.size() - 1; i >= 0; i--) if (locate(c, chain.get(i).getStackTrace())) break;
        LabRuntime.log("E", "AndroidRuntime", "FATAL EXCEPTION: " + thread + "\nProcess: " + LabRuntime.packageName + "\n" + stack);
        return c;
    }

    /** System.out / System.err of the app: each line becomes a log entry. */
    private static final class Capture extends OutputStream {
        private final String level;
        private final String tag;
        private final ByteArrayOutputStream line = new ByteArrayOutputStream();

        Capture(String level, String tag) {
            this.level = level;
            this.tag = tag;
        }

        @Override
        public synchronized void write(int b) {
            if (b == '\n') end("\n");
            else if (line.size() < 100_000) line.write(b);
        }

        @Override
        public synchronized void write(byte[] b, int off, int len) {
            for (int i = off; i < off + len; i++) write(b[i]);
        }

        private void end(String nl) {
            String text = new String(line.toByteArray(), StandardCharsets.UTF_8);
            line.reset();
            if (text.endsWith("\r")) text = text.substring(0, text.length() - 1);
            if (tag.equals("System.out")) LabRuntime.print(text + nl);
            LabRuntime.log(level, tag, text);
        }

        /** Text printed without a newline must not wait for the next one. */
        synchronized void endPartial() {
            if (line.size() > 0) end("");
        }
    }
}
