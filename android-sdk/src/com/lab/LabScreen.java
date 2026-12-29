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
                if (r.isResumed()) r.activity.labEnsureMenu();
            }
            for (Dialog d : new ArrayList<>(LabRuntime.dialogs)) if (d.labView() != null) changed |= d.labView().labLayout();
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
        LabJson.key(sb, "alive").append(a != null);
        LabJson.quote(LabJson.key(sb, "title"), a == null ? LabRuntime.appName : a.labTitle());
        LabJson.quote(LabJson.key(sb, "activity"), r == null ? "" : r.className);
        LabJson.key(sb, "stackDepth").append(LabRuntime.stack.size());
        LabJson.quote(LabJson.key(sb, "orientation"), LabRuntime.landscape ? "landscape" : "portrait");
        LabJson.key(sb, "background").append(LabRuntime.background);
        LabBar bar = a == null ? new LabBar() : a.labBar;
        LabJson.key(sb, "actionBar").append('{');
        LabJson.key(sb, "visible").append(!bar.hidden);
        LabJson.quote(LabJson.key(sb, "subtitle"), bar.subtitle);
        LabJson.key(sb, "homeAsUp").append(bar.up);
        LabJson.quote(LabJson.key(sb, "background"), bar.background);
        LabJson.key(sb, "toolbar").append(bar.toolbar == null ? "null" : bar.toolbar.labKey());
        sb.append('}');
        View root = a == null ? null : a.labContent().getChildAt(0);
        LabJson.key(sb, "tree");
        if (root == null) sb.append("null");
        else if (a.labContent().getChildCount() > 1) node(sb, a.labContent());
        else node(sb, root);
        LabJson.key(sb, "menu").append('[');
        if (a != null) {
            boolean[] first = {true};
            menu(sb, a.labMenu(), first);
            for (View v : new ArrayList<>(keys.values()))
                if (v instanceof Toolbar && v != bar.toolbar) menu(sb, ((Toolbar) v).labMenu(), first);
        }
        sb.append(']');
        LabJson.key(sb, "dialog");
        dialog(sb, LabRuntime.topDialog());
        return sb.append('}').toString();
    }

    private static void menu(StringBuilder sb, LabMenu m, boolean[] first) {
        if (m == null) return;
        for (LabMenu.Item it : m.items) {
            if (!it.isVisible()) continue;
            if (!first[0]) sb.append(',');
            first[0] = false;
            sb.append('{');
            LabJson.key(sb, "id").append(it.screenId());
            LabJson.quote(LabJson.key(sb, "idName"), LabRuntime.res.idName(it.getItemId()));
            LabJson.quote(LabJson.key(sb, "title"), it.getTitle());
            LabJson.quote(LabJson.key(sb, "icon"), it.icon);
            LabJson.quote(LabJson.key(sb, "showAsAction"), it.showAsAction);
            LabJson.key(sb, "enabled").append(it.isEnabled());
            LabJson.key(sb, "checkable").append(it.isCheckable());
            LabJson.key(sb, "checked").append(it.isChecked());
            LabJson.key(sb, "items").append('[');
            menu(sb, it.sub, new boolean[]{true});
            sb.append("]}");
        }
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
        sb.append('{');
        LabJson.key(sb, "key").append(v.labKey());
        LabJson.quote(LabJson.key(sb, "tag"), v.labTag());
        LabJson.quote(LabJson.key(sb, "base"), base(v));
        LabJson.quote(LabJson.key(sb, "idName"), v.getIdName());
        LabJson.write(LabJson.key(sb, "attrs"), v.labSnapshot());
        LabJson.key(sb, "hasClick").append(v.hasOnClickListeners() || v.labTouchable());
        LabJson.key(sb, "hasLongClick").append(v.labLongClickable());
        if (v.isFocused()) LabJson.key(sb, "focused").append(true);
        List<View> rows = null;
        if (v instanceof AdapterView) {
            AdapterView<?> av = (AdapterView<?>) v;
            LabJson.write(LabJson.key(sb, "items"), av.labItems());
            if (v instanceof Spinner) LabJson.key(sb, "selected").append(av.getSelectedItemPosition());
            if (v instanceof AbsListView && ((AbsListView) v).getChoiceMode() != 0)
                LabJson.write(LabJson.key(sb, "checkedItems"), ((AbsListView) v).labChecked());
            rows = av.labCustomRows();
        } else if (v instanceof RecyclerView) {
            rows = ((RecyclerView) v).labRows();
        }
        if (rows != null) {
            LabJson.key(sb, "itemViews");
            nodes(sb, rows);
        }
        LabJson.key(sb, "children");
        nodes(sb, v instanceof ViewGroup ? ((ViewGroup) v).labChildren() : new ArrayList<>());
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
