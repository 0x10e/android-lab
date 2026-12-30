package com.lab;

import android.app.Activity;
import android.app.Dialog;
import android.view.View;
import android.view.ViewGroup;
import android.widget.AbsListView;
import android.widget.AdapterView;
import android.widget.Spinner;
import androidx.appcompat.widget.Toolbar;
import androidx.recyclerview.widget.RecyclerView;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Lays out the visible views and writes them as the Screen JSON. */
final class LabScreen {
    /** Views that can receive events: the current window only. */
    static Map<Integer, View> keys = new HashMap<>();

    private LabScreen() {}

    /** Binds adapter rows, fires initial selections and creates the options menu. */
    static void layout() {
        LabRuntime.ActivityRecord r = LabRuntime.top();
        for (int pass = 0; pass < 6; pass++) {
            boolean changed = false;
            if (r != null && r.activity != null && !r.isDestroyed()) {
                changed = r.activity.labContent().labLayout();
                if (r.isResumed()) {
                    r.activity.labEnsureMenu();
                    changed |= r.activity.labContent().labWindow(true, !LabRuntime.background);
                }
            }
            for (Dialog d : new ArrayList<>(LabRuntime.dialogs)) if (d.labView() != null) changed |= d.labView().labLayout() | d.labView().labWindow(true, true);
            LabRuntime.runOps();
            if (LabRuntime.top() != r) {
                r = LabRuntime.top();
                changed = true;
            }
            if (!changed) return;
        }
    }

    /** Everything except the one-shot output (toasts, logs ...). */
    static String core() {
        keys = new HashMap<>();
        LabRuntime.ActivityRecord r = LabRuntime.top();
        Activity a = r == null ? null : r.activity;
        StringBuilder sb = new StringBuilder(4096).append('{');
        LabJson.key(sb, "alive").append(a != null || LabBackground.busy());
        LabJson.quote(LabJson.key(sb, "title"), a == null ? LabRuntime.appName : a.labTitle());
        LabJson.quote(LabJson.key(sb, "activity"), r == null ? "" : r.className);
        LabJson.key(sb, "stackDepth").append(LabRuntime.stack.size());
        LabJson.quote(LabJson.key(sb, "orientation"), LabRuntime.landscape ? "landscape" : "portrait");
        LabJson.key(sb, "background").append(LabRuntime.background || a == null);
        List<Object> notes = LabNotifications.json();
        if (!notes.isEmpty()) LabJson.write(LabJson.key(sb, "notifications"), notes);
        LabBar bar = a == null ? new LabBar() : a.labBar;
        LabJson.key(sb, "actionBar").append('{');
        LabJson.key(sb, "visible").append(!bar.hidden);
        LabJson.quote(LabJson.key(sb, "subtitle"), bar.subtitle);
        LabJson.key(sb, "homeAsUp").append(bar.up);
        LabJson.quote(LabJson.key(sb, "homeIcon"), bar.homeIcon);
        LabJson.key(sb, "hideTitle").append(bar.hideTitle);
        LabJson.quote(LabJson.key(sb, "background"), bar.background);
        LabJson.key(sb, "toolbar").append(bar.toolbar == null ? "null" : bar.toolbar.labKey());
        sb.append('}');
        if (a != null && (LabRuntime.overrides(a.getClass(), "onTouchEvent") || LabRuntime.overrides(a.getClass(), "dispatchTouchEvent"))) LabJson.key(sb, "touch").append(true);
        if (LabTouch.keeps()) LabJson.key(sb, "keep").append(true);
        View root = a == null ? null : a.labContent().getChildAt(0);
        LabJson.key(sb, "tree");
        if (root == null) sb.append("null");
        else if (a.labContent().getChildCount() > 1) node(sb, a.labContent());
        else node(sb, root);
        List<Object> menu = new ArrayList<>();
        if (a != null) {
            if (a.labMenu() != null) menu.addAll(a.labMenu().labJson());
            for (View v : new ArrayList<>(keys.values()))
                if (v instanceof Toolbar && v != bar.toolbar && ((Toolbar) v).labMenu() != null) menu.addAll(((Toolbar) v).labMenu().labJson());
        }
        LabJson.write(LabJson.key(sb, "menu"), menu);
        LabJson.key(sb, "dialog");
        dialog(sb, LabRuntime.topDialog());
        return sb.append('}').toString();
    }

    private static void dialog(StringBuilder sb, Dialog d) {
        if (d == null) {
            sb.append("null");
            return;
        }
        // Only the dialog can be touched while it is open.
        keys = new HashMap<>();
        LabAlert al = d.labAlert;
        sb.append('{');
        LabJson.quote(LabJson.key(sb, "title"), d.labTitle());
        LabJson.quote(LabJson.key(sb, "message"), al == null || al.message == null ? "" : al.message);
        LabJson.quote(LabJson.key(sb, "positive"), al == null ? "" : al.text(-1));
        LabJson.quote(LabJson.key(sb, "negative"), al == null ? "" : al.text(-2));
        LabJson.quote(LabJson.key(sb, "neutral"), al == null ? "" : al.text(-3));
        LabJson.write(LabJson.key(sb, "items"), al == null ? new ArrayList<>() : al.items);
        LabJson.key(sb, "sheet").append(d.labIsSheet());
        LabJson.key(sb, "cancelable").append(d.labCancelable());
        LabJson.quote(LabJson.key(sb, "choice"), al == null ? "none" : al.choice);
        LabJson.write(LabJson.key(sb, "checked"), al == null ? new ArrayList<>() : al.checked);
        LabJson.key(sb, "view");
        if (d.labView() == null) sb.append("null");
        else node(sb, d.labView());
        sb.append('}');
    }

    private static String base(View v) {
        Class<?> c = v.getClass();
        while (!LabInflater.isFramework(c)) c = c.getSuperclass();
        return c.getSimpleName();
    }

    private static void node(StringBuilder sb, View v) {
        keys.put(v.labKey(), v);
        v.labMeasure();
        String[] draw = LabRuntime.background || !v.isShown() ? new String[2] : v.labDraw();
        sb.append('{');
        LabJson.key(sb, "key").append(v.labKey());
        LabJson.quote(LabJson.key(sb, "tag"), v.labTag());
        LabJson.quote(LabJson.key(sb, "base"), base(v));
        LabJson.quote(LabJson.key(sb, "idName"), v.getIdName());
        LabJson.write(LabJson.key(sb, "attrs"), v.labSnapshot());
        LabJson.key(sb, "hasClick").append(v.hasOnClickListeners() || v.labTouchable());
        LabJson.key(sb, "hasLongClick").append(v.labLongClickable());
        if (v.labWantsTouch() && v.isEnabled()) LabJson.key(sb, "touch").append(true);
        if (draw[0] != null) LabJson.key(sb, "draw").append(draw[0]);
        if (draw[1] != null) LabJson.key(sb, "back").append(draw[1]);
        if (v.labAnimating() != null) LabJson.write(LabJson.key(sb, "anim"), v.labAnimating());
        if (v.isFocused()) LabJson.key(sb, "focused").append(true);
        Map<String, Object> extra = new LinkedHashMap<>();
        v.labExtra(extra);
        for (Map.Entry<String, Object> e : extra.entrySet()) LabJson.write(LabJson.key(sb, e.getKey()), e.getValue());
        List<View> rows = null;
        if (v instanceof AdapterView) {
            AdapterView<?> av = (AdapterView<?>) v;
            LabJson.write(LabJson.key(sb, "items"), av.labItems());
            if (v instanceof Spinner) LabJson.key(sb, "selected").append(av.getSelectedItemPosition());
            if (v instanceof AbsListView && ((AbsListView) v).getChoiceMode() != 0)
                LabJson.write(LabJson.key(sb, "checkedItems"), ((AbsListView) v).labChecked());
            if (v instanceof AbsListView && av.getAdapter() instanceof android.widget.ArrayAdapter && !((android.widget.ArrayAdapter<?>) av.getAdapter()).labMark().isEmpty())
                LabJson.quote(LabJson.key(sb, "mark"), ((android.widget.ArrayAdapter<?>) av.getAdapter()).labMark());
            rows = av.labCustomRows();
        } else if (v instanceof RecyclerView) {
            rows = ((RecyclerView) v).labRows();
        }
        if (rows != null) {
            LabJson.key(sb, "itemViews");
            nodes(sb, rows);
        }
        LabJson.key(sb, "children");
        nodes(sb, v instanceof ViewGroup ? ((ViewGroup) v).labShownChildren() : new ArrayList<>());
        sb.append('}');
    }

    private static void nodes(StringBuilder sb, List<View> views) {
        sb.append('[');
        for (int i = 0; i < views.size(); i++) {
            if (i > 0) sb.append(',');
            node(sb, views.get(i));
        }
        sb.append(']');
    }
}
