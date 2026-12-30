package com.lab;

import android.os.Looper;
import android.os.SystemClock;

import java.util.ArrayList;
import java.util.List;

/** Calls running animations about sixty times a second on the UI thread. */
public final class LabFrames {
    private static final int EVERY_MS = 16;

    public interface Frame {
        /** False when the animation is over. */
        boolean frame(long now);
    }

    private static final List<Frame> running = new ArrayList<>();
    private static boolean posted;

    private LabFrames() {}

    public static void add(Frame f) {
        if (running.contains(f)) return;
        running.add(f);
        post();
    }

    public static void remove(Frame f) { running.remove(f); }
    static boolean moving() { return !running.isEmpty(); }

    public static void check() {
        if (Looper.myLooper() == null) throw new android.util.AndroidRuntimeException("Animators may only be run on Looper threads");
    }

    private static void post() {
        if (posted) return;
        posted = true;
        LabRuntime.handler().postDelayed(LabFrames::run, EVERY_MS);
    }

    private static void run() {
        posted = false;
        long now = SystemClock.uptimeMillis();
        for (Frame f : new ArrayList<>(running)) if (running.contains(f) && !f.frame(now)) running.remove(f);
        if (!running.isEmpty()) post();
    }
}
