package com.lab;

import android.view.View;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.CompoundButton;
import android.widget.EditText;
import android.widget.ListView;
import android.widget.ProgressBar;
import android.widget.RadioButton;
import android.widget.SeekBar;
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

    private static final int MAX_TRACES = 300;
    private static final Map<Integer, View> viewsById = new LinkedHashMap<>();
    private static final Map<String, View> viewsByName = new LinkedHashMap<>();
    private static final List<Toast> createdToasts = new ArrayList<>();
    private static final List<ToastEvent> toasts = new ArrayList<>();
    private static final List<LogEvent> logs = new ArrayList<>();
    private static final List<TraceEvent> traces = new ArrayList<>();
    private static final List<String> warnings = new ArrayList<>();
    private static int layoutId = 0;

    public static void reset() {
        viewsById.clear();
        viewsByName.clear();
        createdToasts.clear();
        toasts.clear();
        logs.clear();
        traces.clear();
        warnings.clear();
        layoutId = 0;
    }

    public static void setLayoutId(int id) { layoutId = id; }
    public static int getLayoutId() { return layoutId; }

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
            case "ListView": return new ListView();
            case "ProgressBar": return new ProgressBar();
            case "SeekBar": return new SeekBar();
            case "TextView":
            default: return new TextView();
        }
    }

    public static String viewTypeName(View v) {
        if (v instanceof EditText) return "EditText";
        if (v instanceof Switch) return "Switch";
        if (v instanceof CheckBox) return "CheckBox";
        if (v instanceof RadioButton) return "RadioButton";
        if (v instanceof Button) return "Button";
        if (v instanceof ListView) return "ListView";
        if (v instanceof SeekBar) return "SeekBar";
        if (v instanceof ProgressBar) return "ProgressBar";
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
                    if (c < 0x20 || c > 0x7E) sb.append(String.format("\\u%04x", (int) c));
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
            String hint = (v instanceof TextView) ? ((TextView) v).getHint() : "";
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
