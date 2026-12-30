package com.lab;

import android.app.Activity;
import android.app.Dialog;
import android.os.SystemClock;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.AdapterView;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Follows one finger from the first touch until it is lifted. */
public final class LabTouch {
    /** Corner of a view on the screen when the finger came down, and how far the view was moved then. */
    private static final Map<Integer, float[]> origins = new HashMap<>();
    private static List<View> path = new ArrayList<>();
    private static View target;
    private static long downAt;
    private static double clientAt;
    private static float startX, startY;
    private static boolean keep;

    private LabTouch() {}

    private static float number(Object o) { return o instanceof Number ? ((Number) o).floatValue() : 0; }

    /** e: action, key, points [[x, y, ms], ...] in pixels of the screen, origins {key: [x, y]}. */
    static void event(Map<String, Object> e) {
        int action = LabJson.integer(e.get("action"), 0);
        List<Object> points = LabJson.list(e.get("points"));
        if (action == MotionEvent.ACTION_DOWN) {
            origins.clear();
            if (!points.isEmpty()) {
                startX = number(LabJson.list(points.get(0)).get(0));
                startY = number(LabJson.list(points.get(0)).get(1));
            }
            path = new ArrayList<>();
            target = null;
            keep = false;
            downAt = SystemClock.uptimeMillis();
            clientAt = points.isEmpty() ? 0 : number(LabJson.list(points.get(0)).get(2));
            View v = LabScreen.keys.get(LabJson.integer(e.get("key"), -1));
            for (; v != null; v = v.getParent() instanceof View ? (View) v.getParent() : null) path.add(v);
            for (Map.Entry<String, Object> o : LabJson.map(e.get("origins")).entrySet()) {
                View x = LabScreen.keys.get(LabJson.integer(o.getKey(), -1));
                List<Object> at = LabJson.list(o.getValue());
                if (x != null) origins.put(x.labKey(), new float[]{number(at.get(0)), number(at.get(1)), x.getX(), x.getY()});
            }
        }
        for (Object p : points) {
            List<Object> l = LabJson.list(p);
            float x = number(l.get(0)), y = number(l.get(1));
            long t = Math.max(downAt, downAt + Math.round(number(l.get(2)) - clientAt));
            send(MotionEvent.obtain(downAt, t, action, x, y, 0));
        }
    }

    private static void send(MotionEvent ev) {
        Activity a = LabRuntime.topActivity();
        Dialog d = LabRuntime.topDialog();
        if (d != null) toViews(ev);
        else if (a != null) a.dispatchTouchEvent(ev);
        if (ev.getAction() == MotionEvent.ACTION_UP && target == null) row(ev);
        if (ev.getAction() == MotionEvent.ACTION_UP || ev.getAction() == MotionEvent.ACTION_CANCEL) target = null;
    }

    /** Nobody took the finger, so a tap belongs to the list row under it. */
    private static void row(MotionEvent ev) {
        if (Math.hypot(ev.getX() - startX, ev.getY() - startY) > 21) return;
        for (View v : path) {
            if (!(v.getParent() instanceof AdapterView)) continue;
            AdapterView<?> list = (AdapterView<?>) v.getParent();
            list.labItemClick(list.getPositionForView(v));
            return;
        }
    }

    private static MotionEvent local(View v, MotionEvent ev) {
        float[] o = origins.get(v.labKey());
        if (o == null) return ev;
        return ev.labAt(o[0] + v.getX() - o[2], o[1] + v.getY() - o[3]);
    }

    private static boolean intercepts(int i, MotionEvent ev) { return !keep && path.get(i) instanceof ViewGroup && path.get(i).labWantsTouch() && ((ViewGroup) path.get(i)).onInterceptTouchEvent(local(path.get(i), ev)); }

    public static void keepChildren(boolean on) { keep = on; }
    static boolean keeps() { return keep && target != null; }

    /** The innermost view that wants the finger gets it until it is lifted. */
    public static boolean toViews(MotionEvent ev) {
        if (ev.getAction() == MotionEvent.ACTION_DOWN) {
            int from = 0;
            for (int i = path.size() - 1; i > 0; i--) if (intercepts(i, ev)) { from = i; break; }
            for (int i = from; i < path.size(); i++) {
                View v = path.get(i);
                if (!v.dispatchTouchEvent(local(v, ev))) continue;
                target = v;
                return true;
            }
            return false;
        }
        if (target == null) return false;
        for (int i = path.size() - 1; i > path.indexOf(target); i--) {
            if (!intercepts(i, ev)) continue;
            MotionEvent stop = MotionEvent.obtain(ev);
            stop.setAction(MotionEvent.ACTION_CANCEL);
            target.dispatchTouchEvent(local(target, stop));
            target = path.get(i);
            return true;
        }
        return target.dispatchTouchEvent(local(target, ev));
    }
}
