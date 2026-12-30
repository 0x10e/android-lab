package com.lab;

import android.app.Activity;
import android.app.Dialog;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewParent;
import android.widget.AdapterView;
import android.widget.CalendarView;
import android.widget.CompoundButton;
import android.widget.DatePicker;
import android.widget.EditText;
import android.widget.NumberPicker;
import android.widget.RadioButton;
import android.widget.RatingBar;
import android.widget.SeekBar;
import android.widget.Spinner;
import android.widget.TextView;
import android.widget.TimePicker;
import androidx.appcompat.widget.Toolbar;
import androidx.drawerlayout.widget.DrawerLayout;
import androidx.recyclerview.widget.RecyclerView;
import com.google.android.material.textfield.TextInputLayout;

import java.util.ArrayList;
import java.util.Map;

/** Turns user input from the virtual phone into view callbacks. */
final class LabEvents {
    private LabEvents() {}

    static void dispatch(Map<String, Object> e) {
        String type = LabJson.str(e.get("type"));
        if (type.equals("poll")) return;
        if (type.equals("home")) { LabRuntime.goHome(); return; }
        if (type.equals("resume")) { LabRuntime.comeBack(); return; }
        if (type.equals("notification")) { LabNotifications.event(e); return; }
        if (type.equals("system")) { LabBackground.system(e); return; }
        Activity a = LabRuntime.topActivity();
        if (a == null || LabRuntime.background) return;
        switch (type) {
            case "touch": LabTouch.event(e); return;
            case "bounds": bounds(a, e); return;
            case "back": back(a); return;
            case "menu": menu(a, LabJson.integer(e.get("id"), 0)); return;
            case "dialog": dialog(e); return;
            case "recreate":
                LabRuntime.display(e.get("display"), false);
                LabRuntime.landscape = e.get("orientation") == null ? !LabRuntime.landscape : "landscape".equals(e.get("orientation"));
                LabRuntime.recreate(a.labRecord);
                return;
            case "snackbarAction":
                Runnable r = LabRuntime.snackbarAction;
                LabRuntime.snackbarAction = null;
                if (r != null) r.run();
                return;
            default: break;
        }
        View v = LabScreen.keys.get(LabJson.integer(e.get("key"), -1));
        if (v == null) return;
        int pos = LabJson.integer(e.get("position"), -1);
        int value = LabJson.integer(e.get("value"), 0);
        switch (type) {
            case "click": click(v); break;
            case "longClick": longClick(v); break;
            case "text":
                if (v instanceof TextInputLayout) v = ((TextInputLayout) v).getEditText();
                if (v instanceof EditText && v.isEnabled()) {
                    v.requestFocus();
                    ((EditText) v).labType(LabJson.str(e.get("value")));
                }
                break;
            case "editorAction":
                if (v instanceof TextView) ((TextView) v).onEditorAction(LabJson.integer(e.get("action"), 6));
                break;
            case "toggle":
                if (v instanceof CompoundButton && v.isEnabled()) {
                    CompoundButton b = (CompoundButton) v;
                    boolean on = Boolean.TRUE.equals(e.get("checked"));
                    // A tapped radio button stays on; the others flip when they differ.
                    if (b.isChecked() != on || b instanceof RadioButton) b.performClick();
                }
                break;
            case "itemClick":
                if (v instanceof AdapterView && v.isEnabled()) ((AdapterView<?>) v).labItemClick(pos);
                else if (v instanceof RecyclerView && row((RecyclerView) v, pos) != null) click(row((RecyclerView) v, pos));
                break;
            case "itemLongClick":
                if (v instanceof AdapterView && v.isEnabled()) ((AdapterView<?>) v).labItemLongClick(pos);
                else if (v instanceof RecyclerView && row((RecyclerView) v, pos) != null) longClick(row((RecyclerView) v, pos));
                break;
            case "select":
                if (v instanceof Spinner && v.isEnabled()) ((Spinner) v).labSelect(pos);
                break;
            case "progress":
                if (!v.isEnabled()) break;
                if (v instanceof RatingBar) ((RatingBar) v).labRate(value);
                else if (v instanceof SeekBar) ((SeekBar) v).setProgressFromUser(value);
                else if (v instanceof NumberPicker) ((NumberPicker) v).labPick(value);
                break;
            case "rating":
                if (v instanceof RatingBar && v.isEnabled()) ((RatingBar) v).labRate(e.get("value") instanceof Number ? ((Number) e.get("value")).floatValue() : 0);
                break;
            case "date":
                if (v instanceof DatePicker) ((DatePicker) v).labPick(LabJson.integer(e.get("year"), 2000), LabJson.integer(e.get("month"), 0), LabJson.integer(e.get("day"), 1));
                else if (v instanceof CalendarView) ((CalendarView) v).labPick(LabJson.integer(e.get("year"), 2000), LabJson.integer(e.get("month"), 0), LabJson.integer(e.get("day"), 1));
                break;
            case "sheet":
                com.google.android.material.bottomsheet.BottomSheetBehavior.labDrag(v, "expanded".equals(e.get("state")));
                break;
            case "time":
                if (v instanceof TimePicker) ((TimePicker) v).labPick(LabJson.integer(e.get("hour"), 0), LabJson.integer(e.get("minute"), 0));
                break;
            default:
                if (!v.labEvent(type, e)) LabRuntime.warn("Bilinmeyen olay: " + type);
        }
    }

    /** list: { key: [left, top, width, height] } in pixels of the parent, outer views first. */
    private static void bounds(Activity a, Map<String, Object> e) {
        LabRuntime.display(e.get("display"), false);
        if (e.get("origin") instanceof java.util.List) {
            LabRuntime.originX = LabJson.integer(LabJson.list(e.get("origin")).get(0), 0);
            LabRuntime.originY = LabJson.integer(LabJson.list(e.get("origin")).get(1), 0);
        }
        Map<View, int[]> old = new java.util.LinkedHashMap<>();
        boolean mine = false;
        for (Map.Entry<String, Object> x : LabJson.map(e.get("list")).entrySet()) {
            View v = LabScreen.keys.get(LabJson.integer(x.getKey(), -1));
            if (v == null) continue;
            java.util.List<Object> l = LabJson.list(x.getValue());
            int[] was = v.labPlace(LabJson.integer(l.get(0), 0), LabJson.integer(l.get(1), 0), LabJson.integer(l.get(2), 0), LabJson.integer(l.get(3), 0));
            mine |= LabRuntime.activityOf(v.getContext()) == a || v.getRootView() == a.labContent();
            if (was != null) old.put(v, was);
        }
        if (!mine) return;
        for (Map.Entry<View, int[]> x : old.entrySet()) x.getKey().labPlaced(x.getValue());
        if (!old.isEmpty()) android.view.ViewTreeObserver.labLaid(a);
        if (!a.labLaid) LabRuntime.laid(a);
    }

    private static View row(RecyclerView v, int pos) {
        return pos >= 0 && pos < v.labRows().size() ? v.labRows().get(pos) : null;
    }

    /** Like touch dispatch: the innermost view that wants the tap gets it. */
    private static void click(View v) {
        for (View x = v; x != null; ) {
            if (!x.isEnabled() && x.isClickable()) return;
            if (x.isEnabled() && x.labTouch()) return;
            if (x.isEnabled() && x.isClickable()) {
                if (x instanceof EditText) x.requestFocus();
                x.performClick();
                return;
            }
            ViewParent p = x.getParent();
            if (p instanceof AdapterView) {
                AdapterView<?> av = (AdapterView<?>) p;
                av.labItemClick(av.getPositionForView(x));
                return;
            }
            x = p instanceof View ? (View) p : null;
        }
    }

    private static void longClick(View v) {
        for (View x = v; x != null; ) {
            if (x.isEnabled() && x.performLongClick()) return;
            ViewParent p = x.getParent();
            if (p instanceof AdapterView) {
                AdapterView<?> av = (AdapterView<?>) p;
                av.labItemLongClick(av.getPositionForView(x));
                return;
            }
            x = p instanceof View ? (View) p : null;
        }
        click(v);
    }

    private static void back(Activity a) {
        Dialog d = LabRuntime.topDialog();
        if (d != null) {
            d.onBackPressed();
            return;
        }
        for (View v : new ArrayList<>(LabScreen.keys.values())) if (v instanceof DrawerLayout && ((DrawerLayout) v).labBack()) return;
        KeyEvent down = new KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_BACK);
        if (a.onKeyDown(KeyEvent.KEYCODE_BACK, down)) return;
        if (!a.onKeyUp(KeyEvent.KEYCODE_BACK, new KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_BACK))) a.onBackPressed();
    }

    private static void menu(Activity a, int id) {
        if (LabRuntime.topDialog() != null) return;
        if (id == android.R.id.home) {
            a.labMenuClick(new LabMenu(a).add(0, id, 0, a.getTitle()));
            return;
        }
        LabMenu.Item it = a.labMenu() == null ? null : a.labMenu().find(id);
        if (it != null) {
            if (it.isEnabled() && !it.labClick()) a.labMenuClick(it);
            return;
        }
        for (View v : new ArrayList<>(LabScreen.keys.values())) {
            if (!(v instanceof Toolbar) || ((Toolbar) v).labMenu() == null) continue;
            it = ((Toolbar) v).labMenu().find(id);
            if (it != null && it.isEnabled()) {
                if (!it.labClick()) ((Toolbar) v).labMenuClick(it);
                return;
            }
        }
    }

    private static void dialog(Map<String, Object> e) {
        Dialog d = LabRuntime.topDialog();
        if (d == null) return;
        String b = LabJson.str(e.get("button"));
        if (b.equals("cancel")) {
            if (d.labCancelable()) d.cancel();
        } else if (d.labAlert != null) {
            switch (b) {
                case "positive": d.labAlert.click(d, -1); break;
                case "negative": d.labAlert.click(d, -2); break;
                case "neutral": d.labAlert.click(d, -3); break;
                case "item": d.labAlert.item(d, LabJson.integer(e.get("index"), -1)); break;
                default: break;
            }
        }
    }
}
