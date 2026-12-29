import java.io.BufferedInputStream;
import java.io.DataInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Warm Java language engine.
 *
 * <p>Protocol (both directions): one ASCII line with the byte length of the body, then the body as UTF-8 JSON.
 * Request: {id, method, params}. Response: {id, result} or {id, error}. Requests are answered in order.
 */
public final class LangServer {
    private final Map<String, LangClasspath> classpaths = new HashMap<>();
    private final Map<String, List<Path>> classpathConfig = new HashMap<>();
    /** Most recently used analysed projects, so hover/definition/references after a check are instant. */
    private final Map<String, LangSession> sessions = new LinkedHashMap<>(8, 0.75f, true) {
        @Override
        protected boolean removeEldestEntry(Map.Entry<String, LangSession> eldest) {
            return size() > 3;
        }
    };

    public static void main(String[] args) throws Exception {
        Locale.setDefault(Locale.ENGLISH);
        OutputStream out = System.out;
        System.setOut(new PrintStream(System.err, true, "UTF-8"));
        InputStream in = System.in;
        // javac recurses deeply on long expressions, so use a generous stack
        Thread t = new Thread(null, () -> new LangServer().loop(in, out), "lang", 256L << 20);
        t.start();
        t.join();
        System.exit(0);
    }

    private void loop(InputStream rawIn, OutputStream out) {
        try (DataInputStream in = new DataInputStream(new BufferedInputStream(rawIn, 1 << 16))) {
            while (true) {
                int len = 0;
                int c;
                while ((c = in.read()) != '\n') {
                    if (c < 0) return;
                    if (c >= '0' && c <= '9') len = len * 10 + (c - '0');
                }
                byte[] body = new byte[len];
                in.readFully(body);
                Object id = null;
                Map<String, Object> response;
                try {
                    Map<String, Object> req = map(LangJson.parse(new String(body, StandardCharsets.UTF_8)));
                    id = req.get("id");
                    Object result = handle((String) req.get("method"), map(req.get("params")));
                    response = new LinkedHashMap<>();
                    response.put("id", id);
                    response.put("result", result);
                } catch (Throwable e) {
                    sessions.clear();
                    response = new LinkedHashMap<>();
                    response.put("id", id);
                    response.put("error", describe(e));
                }
                byte[] reply = LangJson.write(response).getBytes(StandardCharsets.UTF_8);
                out.write((reply.length + "\n").getBytes(StandardCharsets.US_ASCII));
                out.write(reply);
                out.flush();
            }
        } catch (IOException e) {
            // the parent process went away
        }
    }

    private static String describe(Throwable e) {
        StringBuilder sb = new StringBuilder(e.toString());
        StackTraceElement[] st = e.getStackTrace();
        for (int i = 0; i < Math.min(6, st.length); i++) sb.append("\n  at ").append(st[i]);
        return sb.toString();
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> map(Object o) {
        return o == null ? new HashMap<>() : (Map<String, Object>) o;
    }

    private Object handle(String method, Map<String, Object> p) throws Exception {
        switch (method) {
            case "init": return init(p);
            case "sleep": {
                Thread.sleep(((Number) p.get("ms")).longValue());
                return true;
            }
            case "fail": throw new IllegalStateException("requested failure");
            case "format": return LangJson.obj("text", LangFormatter.format((String) p.get("text")));
            case "outline": return LangOutline.outline(file(p));
            case "check": {
                long t0 = System.nanoTime();
                List<Object> diags = session(p).diagnostics();
                return LangJson.obj("ms", millis(t0), "diagnostics", diags);
            }
            case "complete": return new LangComplete(classpath(p), files(p), (String) p.get("path"), offset(p)).run();
            case "signature": return new LangSignature(classpath(p), files(p), (String) p.get("path"), offset(p)).run();
            case "hover": return new LangNav(session(p)).hover((String) p.get("path"), offset(p));
            case "definition": return new LangNav(session(p)).definition((String) p.get("path"), offset(p));
            case "references": return new LangNav(session(p)).references((String) p.get("path"), offset(p));
            case "imports": return new LangImports(session(p)).organize((String) p.get("path"));
            case "compile": {
                long t0 = System.nanoTime();
                List<Object> diags = new ArrayList<>(session(p).diagnostics());
                boolean ok = diags.stream().noneMatch(d -> "error".equals(map(d).get("severity")));
                if (ok) ok = LangSession.generate(classpath(p), files(p), Paths.get((String) p.get("outDir")), diags);
                return LangJson.obj("ok", ok, "diagnostics", diags, "ms", millis(t0));
            }
            default: throw new IllegalArgumentException("Unknown method " + method);
        }
    }

    private static long millis(long t0) {
        return Math.round((System.nanoTime() - t0) / 1e6);
    }

    private Object init(Map<String, Object> p) {
        for (Map.Entry<String, Object> e : map(p.get("classpaths")).entrySet()) {
            List<Path> list = new ArrayList<>();
            for (Object o : (List<?>) e.getValue()) list.add(Paths.get((String) o));
            classpathConfig.put(e.getKey(), list);
        }
        return true;
    }

    private static int offset(Map<String, Object> p) {
        return ((Number) p.get("offset")).intValue();
    }

    private static String file(Map<String, Object> p) {
        String path = (String) p.get("path");
        String text = files(p).get(path);
        if (text == null) throw new IllegalArgumentException("No such file in request: " + path);
        return text;
    }

    static Map<String, String> files(Map<String, Object> p) {
        Map<String, String> m = new LinkedHashMap<>();
        for (Object o : (List<?>) p.get("files")) {
            Map<String, Object> f = map(o);
            m.put((String) f.get("path"), (String) f.get("text"));
        }
        return m;
    }

    private LangClasspath classpath(Map<String, Object> p) throws IOException {
        String name = p.get("cp") == null ? "android" : (String) p.get("cp");
        List<Path> paths = classpathConfig.get(name);
        if (paths == null) throw new IllegalArgumentException("Unknown classpath '" + name + "'");
        LangClasspath cp = classpaths.get(name);
        if (cp == null || cp.stale()) {
            if (cp != null) {
                sessions.clear();
                cp.close();
            }
            cp = new LangClasspath(name, paths);
            classpaths.put(name, cp);
        }
        return cp;
    }

    private LangSession session(Map<String, Object> p) throws IOException {
        LangClasspath cp = classpath(p);
        Map<String, String> files = files(p);
        StringBuilder key = new StringBuilder(cp.name);
        for (Map.Entry<String, String> e : files.entrySet()) {
            key.append('\0').append(e.getKey()).append('\0').append(e.getValue());
        }
        LangSession s = sessions.get(key.toString());
        if (s == null) {
            s = new LangSession(cp, files);
            sessions.put(key.toString(), s);
        }
        return s;
    }
}
