package com.lab;

import android.content.Intent;
import android.content.SharedPreferences;
import android.view.View;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.CompoundButton;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.ListView;
import android.widget.ProgressBar;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.SeekBar;
import android.widget.Spinner;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class LabHost {
    public static class ToastEvent {
        public final String text;
        public final String duration;
        public ToastEvent(String text, String duration) { this.text = text; this.duration = duration; }
    }

    public static class LogEvent {
        public final String level;
        public final String tag;
        public final String message;
        public LogEvent(String level, String tag, String message) {
            this.level = level;
            this.tag = tag == null ? "" : tag;
            this.message = message == null ? "null" : message;
        }
    }

    public static class TraceEvent {
        public final int step;
        public final int line;
        public final String name;
        public final String value;
        public TraceEvent(int step, int line, String name, String value) {
            this.step = step;
            this.line = line;
            this.name = name;
            this.value = value;
        }
    }

    public static class DialogEvent {
        public final String title;
        public final String message;
        public final String positive;
        public final String negative;
        public DialogEvent(String title, String message, String positive, String negative) {
            this.title = title == null ? "" : title;
            this.message = message == null ? "" : message;
            this.positive = positive == null ? "" : positive;
            this.negative = negative == null ? "" : negative;
        }
    }

    private static final int MAX_TRACES = 300;
    private static final Map<Integer, View> viewsById = new LinkedHashMap<>();
    private static final Map<String, View> viewsByName = new LinkedHashMap<>();
    private static final Map<Integer, String> stringResources = new LinkedHashMap<>();
    private static final Map<String, Map<String, Object>> prefStores = new LinkedHashMap<>();
    private static final List<Toast> createdToasts = new ArrayList<>();
    private static final List<ToastEvent> toasts = new ArrayList<>();
    private static final List<LogEvent> logs = new ArrayList<>();
    private static final List<TraceEvent> traces = new ArrayList<>();
    private static final List<DialogEvent> dialogs = new ArrayList<>();
    private static final List<String> warnings = new ArrayList<>();
    private static int layoutId = 0;
    private static String activityTitle = "";
    private static Intent pendingNavigation = null;
    private static boolean finished = false;

    public static void reset() {
        viewsById.clear();
        viewsByName.clear();
        stringResources.clear();
        prefStores.clear();
        createdToasts.clear();
        toasts.clear();
        logs.clear();
        traces.clear();
        dialogs.clear();
        warnings.clear();
        layoutId = 0;
        activityTitle = "";
        pendingNavigation = null;
        finished = false;
    }

    public static void setLayoutId(int id) { layoutId = id; }
    public static int getLayoutId() { return layoutId; }

    public static void setActivityTitle(String title) { activityTitle = title == null ? "" : title; }
    public static String getActivityTitle() { return activityTitle; }

    public static void registerStringResource(int id, String value) {
        stringResources.put(id, value == null ? "" : value);
    }

    public static String getStringResource(int id) {
        String s = stringResources.get(id);
        return s != null ? s : ("@string/" + id);
    }

    /** setText(int) and friends: a known string resource, otherwise the number itself. */
    public static String labText(int id) {
        String s = stringResources.get(id);
        return s != null ? s : String.valueOf(id);
    }

    public static SharedPreferences getSharedPreferences(String name) {
        String key = (name == null || name.isEmpty()) ? "default" : name;
        Map<String, Object> store = prefStores.computeIfAbsent(key, k -> new LinkedHashMap<>());
        return new SharedPreferences.InMemory(store);
    }

    public static void preloadPref(String prefName, String key, String type, String rawVal) {
        String pKey = (prefName == null || prefName.isEmpty()) ? "default" : prefName;
        Map<String, Object> store = prefStores.computeIfAbsent(pKey, k -> new LinkedHashMap<>());
        if ("int".equals(type)) {
            try { store.put(key, Integer.parseInt(rawVal)); return; } catch (Exception ignored) {}
        } else if ("boolean".equals(type)) {
            store.put(key, Boolean.parseBoolean(rawVal));
            return;
        } else if ("double".equals(type) || "float".equals(type)) {
            try { store.put(key, Double.parseDouble(rawVal)); return; } catch (Exception ignored) {}
        }
        store.put(key, rawVal);
    }

    public static void recordStartActivity(Intent intent) {
        pendingNavigation = intent;
        if (intent != null && intent.getTargetClassName() != null && !intent.getTargetClassName().isEmpty()) {
            trace(0, "Intent", intent.getTargetClassName());
        }
    }

    public static void recordFinish() {
        finished = true;
    }

    public static void recordDialog(String title, String message, String positive, String negative) {
        dialogs.add(new DialogEvent(title, message, positive, negative));
    }

    public static void registerView(int id, String idName, View view) {
        view.setId(id);
        view.setIdName(idName);
        viewsById.put(id, view);
        viewsByName.put(idName, view);
    }

    public static View findViewById(int id) { return viewsById.get(id); }
    public static View findViewByName(String name) { return viewsByName.get(name); }
    public static Map<String, View> getAllViews() { return viewsByName; }

    public static void registerCreatedToast(Toast t) { createdToasts.add(t); }
    public static void recordToast(String text, String duration) {
        toasts.add(new ToastEvent(text, duration));
        trace(0, "Toast", text);
    }
    public static void recordLog(String level, String tag, String message) {
        logs.add(new LogEvent(level, tag, message));
    }
    public static void trace(int line, String name, Object value) {
        if (traces.size() >= MAX_TRACES) return;
        String str = value == null ? "null" : String.valueOf(value);
        if (str.length() > 140) str = str.substring(0, 140) + "...";
        traces.add(new TraceEvent(traces.size() + 1, line, name, str));
    }
    public static void addWarning(String w) { warnings.add(w); }

    public static List<ToastEvent> getToasts() { return toasts; }
    public static List<LogEvent> getLogs() { return logs; }
    public static List<DialogEvent> getDialogs() { return dialogs; }
    public static Intent getPendingNavigation() { return pendingNavigation; }

    public static List<String> getWarnings() {
        List<String> all = new ArrayList<>(warnings);
        for (Toast t : createdToasts) {
            if (!t.isShown()) {
                all.add("Toast.makeText(..., \"" + t.getText() + "\", ...) oluşturuldu ama .show() çağrılmadı! Sınavda .show() unutulursa puan kırılır.");
            }
        }
        return all;
    }

    public static View createViewByType(String type) {
        switch (type) {
            case "EditText": return new EditText();
            case "Button": return new Button();
            case "Switch": return new Switch();
            case "CheckBox": return new CheckBox();
            case "RadioButton": return new RadioButton();
            case "RadioGroup": return new RadioGroup();
            case "ListView": return new ListView();
            case "Spinner": return new Spinner();
            case "ProgressBar": return new ProgressBar();
            case "SeekBar": return new SeekBar();
            case "ImageView": return new ImageView();
            case "TextView":
            default: return new TextView();
        }
    }

    public static String viewTypeName(View v) {
        if (v instanceof EditText) return "EditText";
        if (v instanceof Switch) return "Switch";
        if (v instanceof CheckBox) return "CheckBox";
        if (v instanceof RadioButton) return "RadioButton";
        if (v instanceof RadioGroup) return "RadioGroup";
        if (v instanceof Button) return "Button";
        if (v instanceof ListView) return "ListView";
        if (v instanceof Spinner) return "Spinner";
        if (v instanceof SeekBar) return "SeekBar";
        if (v instanceof ProgressBar) return "ProgressBar";
        if (v instanceof ImageView) return "ImageView";
        if (v instanceof TextView) return "TextView";
        return "View";
    }

    public static String escapeJson(String s) {
        if (s == null) return "";
        StringBuilder sb = new StringBuilder(s.length() + 16);
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': sb.append("\\\""); break;
                case '\\': sb.append("\\\\"); break;
                case '\b': sb.append("\\b"); break;
                case '\f': sb.append("\\f"); break;
                case '\n': sb.append("\\n"); break;
                case '\r': sb.append("\\r"); break;
                case '\t': sb.append("\\t"); break;
                default:
                    if (c < 0x20 || c > 0x7E) {
                        sb.append("\\u");
                        for (int shift = 12; shift >= 0; shift -= 4) sb.append(Character.forDigit((c >> shift) & 0xF, 16));
                    }
                    else sb.append(c);
            }
        }
        return sb.toString();
    }

    public static String toResultJson(String stdoutText, String runtimeError) {
        StringBuilder sb = new StringBuilder();
        sb.append("{");
        sb.append("\"stdout\":\"").append(escapeJson(stdoutText)).append("\",");
        sb.append("\"runtimeError\":").append(runtimeError == null ? "null" : "\"" + escapeJson(runtimeError) + "\"").append(",");
        sb.append("\"title\":\"").append(escapeJson(activityTitle)).append("\",");
        sb.append("\"finished\":").append(finished).append(",");

        if (pendingNavigation != null) {
            sb.append("\"navigation\":{");
            sb.append("\"targetClass\":\"").append(escapeJson(pendingNavigation.getTargetClassName())).append("\",");
            sb.append("\"action\":\"").append(escapeJson(pendingNavigation.getAction())).append("\",");
            sb.append("\"extras\":{");
            int ei = 0;
            for (Map.Entry<String, Object> ex : pendingNavigation.getExtrasMap().entrySet()) {
                if (ei++ > 0) sb.append(",");
                sb.append("\"").append(escapeJson(ex.getKey())).append("\":\"")
                  .append(escapeJson(ex.getValue() == null ? "" : String.valueOf(ex.getValue()))).append("\"");
            }
            sb.append("}},");
        } else {
            sb.append("\"navigation\":null,");
        }

        sb.append("\"dialogs\":[");
        for (int i = 0; i < dialogs.size(); i++) {
            if (i > 0) sb.append(",");
            DialogEvent de = dialogs.get(i);
            sb.append("{\"title\":\"").append(escapeJson(de.title))
              .append("\",\"message\":\"").append(escapeJson(de.message))
              .append("\",\"positive\":\"").append(escapeJson(de.positive))
              .append("\",\"negative\":\"").append(escapeJson(de.negative)).append("\"}");
        }
        sb.append("],");

        sb.append("\"prefs\":{");
        int pi = 0;
        for (Map.Entry<String, Map<String, Object>> pf : prefStores.entrySet()) {
            if (pi++ > 0) sb.append(",");
            sb.append("\"").append(escapeJson(pf.getKey())).append("\":{");
            int ki = 0;
            for (Map.Entry<String, Object> kv : pf.getValue().entrySet()) {
                if (ki++ > 0) sb.append(",");
                sb.append("\"").append(escapeJson(kv.getKey())).append("\":\"")
                  .append(escapeJson(kv.getValue() == null ? "" : String.valueOf(kv.getValue()))).append("\"");
            }
            sb.append("}");
        }
        sb.append("},");

        sb.append("\"toasts\":[");
        for (int i = 0; i < toasts.size(); i++) {
            if (i > 0) sb.append(",");
            ToastEvent te = toasts.get(i);
            sb.append("{\"text\":\"").append(escapeJson(te.text))
              .append("\",\"duration\":\"").append(escapeJson(te.duration)).append("\"}");
        }
        sb.append("],");

        sb.append("\"logs\":[");
        for (int i = 0; i < logs.size(); i++) {
            if (i > 0) sb.append(",");
            LogEvent le = logs.get(i);
            sb.append("{\"level\":\"").append(escapeJson(le.level))
              .append("\",\"tag\":\"").append(escapeJson(le.tag))
              .append("\",\"message\":\"").append(escapeJson(le.message)).append("\"}");
        }
        sb.append("],");

        sb.append("\"traces\":[");
        for (int i = 0; i < traces.size(); i++) {
            if (i > 0) sb.append(",");
            TraceEvent tr = traces.get(i);
            sb.append("{\"step\":").append(tr.step)
              .append(",\"line\":").append(tr.line)
              .append(",\"name\":\"").append(escapeJson(tr.name))
              .append("\",\"value\":\"").append(escapeJson(tr.value)).append("\"}");
        }
        sb.append("],");

        List<String> warns = getWarnings();
        sb.append("\"warnings\":[");
        for (int i = 0; i < warns.size(); i++) {
            if (i > 0) sb.append(",");
            sb.append("\"").append(escapeJson(warns.get(i))).append("\"");
        }
        sb.append("],");

        sb.append("\"views\":[");
        int idx = 0;
        for (Map.Entry<String, View> entry : viewsByName.entrySet()) {
            if (idx++ > 0) sb.append(",");
            View v = entry.getValue();
            String type = viewTypeName(v);
            String text = (v instanceof TextView) ? ((TextView) v).getText().toString() : "";
            CharSequence h = (v instanceof TextView) ? ((TextView) v).getHint() : null;
            String hint = h == null ? "" : h.toString();
            boolean checked = (v instanceof CompoundButton) && ((CompoundButton) v).isChecked();
            String onClick = (v instanceof Button) ? ((Button) v).getOnClickMethod() : "";
            int progress = (v instanceof ProgressBar) ? ((ProgressBar) v).getProgress() : 0;
            int max = (v instanceof ProgressBar) ? ((ProgressBar) v).getMax() : 100;

            sb.append("{")
              .append("\"id\":\"").append(escapeJson(entry.getKey())).append("\",")
              .append("\"type\":\"").append(escapeJson(type)).append("\",")
              .append("\"text\":\"").append(escapeJson(text)).append("\",")
              .append("\"hint\":\"").append(escapeJson(hint)).append("\",")
              .append("\"checked\":").append(checked).append(",")
              .append("\"onClick\":\"").append(escapeJson(onClick)).append("\",")
              .append("\"progress\":").append(progress).append(",")
              .append("\"max\":").append(max).append(",")
              .append("\"items\":[");
            if (v instanceof ListView) {
                List<String> items = ((ListView) v).getItems();
                for (int k = 0; k < items.size(); k++) {
                    if (k > 0) sb.append(",");
                    sb.append("\"").append(escapeJson(items.get(k))).append("\"");
                }
            } else if (v instanceof Spinner) {
                List<String> items = ((Spinner) v).getItems();
                for (int k = 0; k < items.size(); k++) {
                    if (k > 0) sb.append(",");
                    sb.append("\"").append(escapeJson(items.get(k))).append("\"");
                }
            }
            sb.append("],")
              .append("\"visibility\":").append(v.getVisibility()).append(",")
              .append("\"enabled\":").append(v.isEnabled())
              .append("}");
        }
        sb.append("]}");
        return sb.toString();
    }
}
