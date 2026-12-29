package com.lab;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.os.Looper;
import android.os.Message;
import android.view.View;
import android.widget.Button;
import android.widget.CompoundButton;
import android.widget.ListView;
import android.widget.ProgressBar;
import android.widget.SeekBar;
import android.widget.Spinner;
import android.widget.TextView;

import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.attribute.FileTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import java.util.stream.Stream;
import javax.tools.JavaCompiler;
import javax.tools.ToolProvider;

public class LabRunner {
    private static String decodeB64(String b64) {
        if (b64 == null || b64.isEmpty()) return "";
        return new String(Base64.getDecoder().decode(b64), StandardCharsets.UTF_8);
    }

    public static void main(String[] args) throws Exception {
        if (args.length < 3) {
            System.err.println("Usage: LabRunner <stateFile> <mainClass> <action>");
            System.exit(2);
        }

        String stateFile = args[0];
        String mainClassName = args[1];
        String action = args[2]; // "RUN" | "CLICK:<id>" | "TOGGLE:<id>" | "ITEMCLICK:<id>:<pos>" | "PROGRESS:<id>:<val>" | "SELECT:<id>:<pos>"

        recompileStale(mainClassName);
        LabHost.reset();
        Looper.labPrepareMain();
        Intent incomingIntent = new Intent();
        List<String> lines = Files.readAllLines(Paths.get(stateFile), StandardCharsets.UTF_8);
        for (String line : lines) {
            if (line.trim().isEmpty()) continue;
            if (line.startsWith("S|")) {
                String[] sp = line.split("\\|", -1);
                if (sp.length >= 4) {
                    LabHost.registerStringResource(Integer.parseInt(sp[1]), decodeB64(sp[3]));
                }
                continue;
            }
            if (line.startsWith("E|")) {
                String[] ep = line.split("\\|", -1);
                if (ep.length >= 3) {
                    incomingIntent.putExtra(ep[1], decodeB64(ep[2]));
                }
                continue;
            }
            if (line.startsWith("P|")) {
                String[] pp = line.split("\\|", -1);
                if (pp.length >= 5) {
                    LabHost.preloadPref(pp[1], pp[2], pp[3], decodeB64(pp[4]));
                }
                continue;
            }

            String[] parts = line.split("\\|", -1);
            if (parts.length < 9) continue;
            String type = parts[0];
            int idInt = Integer.parseInt(parts[1]);
            String idName = parts[2];
            String text = decodeB64(parts[3]);
            String hint = decodeB64(parts[4]);
            boolean checked = Boolean.parseBoolean(parts[5]);
            String onClick = parts[6];
            int visibility = Integer.parseInt(parts[7]);
            boolean enabled = Boolean.parseBoolean(parts[8]);
            int progress = parts.length > 9 && !parts[9].isEmpty() ? Integer.parseInt(parts[9]) : 0;
            int max = parts.length > 10 && !parts[10].isEmpty() ? Integer.parseInt(parts[10]) : 100;

            View v = LabHost.createViewByType(type);
            if (v instanceof TextView) {
                ((TextView) v).setText(text);
                ((TextView) v).setHint(hint);
            }
            if (v instanceof CompoundButton) {
                ((CompoundButton) v).setCheckedSilent(checked);
            }
            if (v instanceof Button && !(v instanceof CompoundButton)) {
                ((Button) v).setOnClickMethod(onClick);
            }
            if (v instanceof ProgressBar) {
                ((ProgressBar) v).setMax(max);
                ((ProgressBar) v).setProgress(progress);
            }
            v.setVisibility(visibility);
            v.setEnabled(enabled);
            LabHost.registerView(idInt, idName, v);
        }

        PrintStream origOut = System.out;
        ByteArrayOutputStream capturedOut = new ByteArrayOutputStream();
        PrintStream captureStream = new PrintStream(capturedOut, true, StandardCharsets.UTF_8);
        System.setOut(captureStream);

        String runtimeError = null;
        try {
            Class<?> clazz = Class.forName(mainClassName);
            Object instance = clazz.getDeclaredConstructor().newInstance();

            if (instance instanceof Activity) {
                ((Activity) instance).setIntent(incomingIntent);
                Method onCreate = findMethodInHierarchy(clazz, "onCreate", Bundle.class);
                if (onCreate != null) {
                    onCreate.setAccessible(true);
                    onCreate.invoke(instance, (Object) null);
                }

                Method runSnippet = findMethodInHierarchy(clazz, "runSnippet");
                if (runSnippet != null) {
                    runSnippet.setAccessible(true);
                    runSnippet.invoke(instance);
                } else if (action.startsWith("CLICK:")) {
                    invokeButtonClick(clazz, instance, action.substring("CLICK:".length()));
                } else if (action.startsWith("TOGGLE:")) {
                    View targetView = LabHost.findViewByName(action.substring("TOGGLE:".length()));
                    if (targetView instanceof CompoundButton) {
                        ((CompoundButton) targetView).triggerCheckedChanged();
                    }
                } else if (action.startsWith("ITEMCLICK:")) {
                    String rest = action.substring("ITEMCLICK:".length());
                    int sep = rest.lastIndexOf(':');
                    if (sep > 0) {
                        String idName = rest.substring(0, sep);
                        int pos = Integer.parseInt(rest.substring(sep + 1));
                        View targetView = LabHost.findViewByName(idName);
                        if (targetView instanceof ListView) {
                            ((ListView) targetView).performItemClick(pos);
                        }
                    }
                } else if (action.startsWith("SELECT:")) {
                    String rest = action.substring("SELECT:".length());
                    int sep = rest.lastIndexOf(':');
                    if (sep > 0) {
                        String idName = rest.substring(0, sep);
                        int pos = Integer.parseInt(rest.substring(sep + 1));
                        View targetView = LabHost.findViewByName(idName);
                        if (targetView instanceof Spinner) {
                            ((Spinner) targetView).setSelection(pos);
                        }
                    }
                } else if (action.startsWith("PROGRESS:")) {
                    String rest = action.substring("PROGRESS:".length());
                    int sep = rest.lastIndexOf(':');
                    if (sep > 0) {
                        String idName = rest.substring(0, sep);
                        int val = Integer.parseInt(rest.substring(sep + 1));
                        View targetView = LabHost.findViewByName(idName);
                        if (targetView instanceof SeekBar) {
                            ((SeekBar) targetView).setProgressFromUser(val);
                        } else if (targetView instanceof ProgressBar) {
                            ((ProgressBar) targetView).setProgress(val);
                        }
                    }
                } else if (action.equals("RUN")) {
                    boolean hasOnCreateOutput = !LabHost.getToasts().isEmpty()
                            || !LabHost.getLogs().isEmpty()
                            || !LabHost.getDialogs().isEmpty()
                            || LabHost.getPendingNavigation() != null
                            || capturedOut.size() > 0;
                    if (!hasOnCreateOutput) {
                        for (View v : LabHost.getAllViews().values()) {
                            if (v instanceof Button && !(v instanceof CompoundButton)) {
                                invokeButtonClick(clazz, instance, v.getIdName());
                                break;
                            }
                        }
                    }
                }

                // handler.post() and view.post() without a delay belong to this run.
                Message m;
                for (int i = 0; i < 1000 && (m = Looper.getMainLooper().labNextDue()) != null; i++) m.labRun();
            } else {
                Method mainMethod = clazz.getMethod("main", String[].class);
                mainMethod.invoke(null, (Object) new String[0]);
            }
        } catch (InvocationTargetException ite) {
            Throwable cause = ite.getCause() != null ? ite.getCause() : ite;
            runtimeError = formatThrowable(cause);
        } catch (Throwable t) {
            runtimeError = formatThrowable(t);
        } finally {
            captureStream.flush();
            System.setOut(origOut);
        }

        String stdoutText = capturedOut.toString(StandardCharsets.UTF_8);
        origOut.println("__LAB_RESULT_JSON__" + LabHost.toResultJson(stdoutText, runtimeError));
    }

    /**
     * Callers cache compiled user classes by source only. Classes older than this SDK build may be linked
     * against members that have changed since, so they are compiled again from the sources beside them.
     */
    private static void recompileStale(String mainClass) {
        try {
            String rel = mainClass.replace('.', '/') + ".class";
            URL user = LabRunner.class.getClassLoader().getResource(rel);
            URL sdk = LabRunner.class.getResource("LabRunner.class");
            if (user == null || sdk == null || !"file".equals(user.getProtocol()) || !"file".equals(sdk.getProtocol())) return;
            Path userClass = Paths.get(user.toURI());
            FileTime built = Files.getLastModifiedTime(Paths.get(sdk.toURI()));
            if (Files.getLastModifiedTime(userClass).compareTo(built) >= 0) return;
            Path classes = userClass;
            for (int i = rel.split("/").length; i > 0; i--) classes = classes.getParent();
            JavaCompiler javac = ToolProvider.getSystemJavaCompiler();
            if (javac == null || !classes.endsWith("classes")) return;
            List<String> args = new ArrayList<>(Arrays.asList("-encoding", "UTF-8", "-nowarn", "-cp", System.getProperty("java.class.path"), "-d", classes.toString()));
            int options = args.size();
            try (Stream<Path> files = Files.walk(classes.getParent())) {
                files.filter(f -> f.toString().endsWith(".java")).forEach(f -> args.add(f.toString()));
            }
            if (args.size() > options) javac.run(null, new ByteArrayOutputStream(), new ByteArrayOutputStream(), args.toArray(new String[0]));
        } catch (Exception ignored) {
            // The cached classes are used as they are.
        }
    }

    private static void invokeButtonClick(Class<?> clazz, Object instance, String targetId) throws Exception {
        View targetView = LabHost.findViewByName(targetId);
        if (targetView == null) return;
        if (targetView.getOnClickListener() != null) {
            targetView.performClick();
            return;
        }
        if (targetView instanceof Button) {
            String methodName = ((Button) targetView).getOnClickMethod();
            if (methodName != null && !methodName.isEmpty()) {
                Method m = findMethodInHierarchy(clazz, methodName, View.class);
                if (m != null) {
                    m.setAccessible(true);
                    m.invoke(instance, targetView);
                    return;
                }
                Method mNoArgs = findMethodInHierarchy(clazz, methodName);
                if (mNoArgs != null) {
                    mNoArgs.setAccessible(true);
                    mNoArgs.invoke(instance);
                }
            }
        }
    }

    private static Method findMethodInHierarchy(Class<?> clazz, String name, Class<?>... params) {
        Class<?> cur = clazz;
        while (cur != null && cur != Object.class) {
            try {
                return cur.getDeclaredMethod(name, params);
            } catch (NoSuchMethodException ignored) {
                cur = cur.getSuperclass();
            }
        }
        return null;
    }

    private static String formatThrowable(Throwable t) {
        StringBuilder sb = new StringBuilder();
        sb.append(t.getClass().getSimpleName());
        if (t.getMessage() != null) sb.append(": ").append(t.getMessage());
        for (StackTraceElement el : t.getStackTrace()) {
            if (el.getClassName().startsWith("com.lab.") || el.getClassName().startsWith("java.base/")
                    || el.getClassName().startsWith("jdk.")) continue;
            sb.append("\n  at ").append(el.getClassName()).append(".")
              .append(el.getMethodName()).append("(")
              .append(el.getFileName()).append(":").append(el.getLineNumber()).append(")");
        }
        return sb.toString();
    }
}
