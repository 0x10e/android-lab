package com.lab;

import android.database.sqlite.SQLiteCantOpenDatabaseException;
import android.database.sqlite.SQLiteConstraintException;
import android.database.sqlite.SQLiteDatabaseCorruptException;
import android.database.sqlite.SQLiteDatabaseLockedException;
import android.database.sqlite.SQLiteException;

import java.io.BufferedReader;
import java.io.File;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** The link between android.database.sqlite and the SQLite helper process (vscode-extension/lib/sqlite.js). */
public final class LabSql {
    /** What one statement returned. Values are Long, Double, String, byte[] or null. */
    public static final class Result {
        public final String[] columns;
        public final List<Object[]> rows = new ArrayList<>();
        public final int changes;
        public final long lastId;

        Result(Map<String, Object> m) {
            columns = names(m);
            for (Object r : LabJson.list(m.get("rows"))) {
                List<Object> cells = LabJson.list(r);
                Object[] row = new Object[cells.size()];
                for (int i = 0; i < row.length; i++) row[i] = decode((String) cells.get(i));
                rows.add(row);
            }
            changes = LabJson.integer(m.get("changes"), 0);
            lastId = Long.parseLong(LabJson.str(m.get("last")));
        }
    }

    private static final Pattern LOCALIZED = Pattern.compile("('(?:[^']|'')*')|\\bCOLLATE\\s+(?:LOCALIZED|UNICODE)\\b", Pattern.CASE_INSENSITIVE);
    private static Writer out;
    private static BufferedReader in;

    private LabSql() {}

    public static int open(File file, boolean readOnly) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("op", "open");
        m.put("file", file.getAbsolutePath());
        m.put("readOnly", readOnly);
        return LabJson.integer(send(m).get("db"), 0);
    }

    public static void close(int db) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("op", "close");
        m.put("db", db);
        send(m);
    }

    /** Compiles a statement without running it, so that mistakes show up; returns its column names. */
    public static String[] check(int db, String sql) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("op", "check");
        m.put("db", db);
        m.put("sql", collation(sql));
        return names(send(m));
    }

    public static Result run(int db, String sql, Object... args) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("op", "run");
        m.put("db", db);
        m.put("sql", collation(sql));
        List<Object> values = new ArrayList<>();
        for (Object a : args) values.add(encode(a));
        m.put("args", values);
        Map<String, Object> r = send(m);
        String rest = LabJson.str(r.get("rest"));
        if (!rest.isEmpty()) {
            LabRuntime.warn("SQL metninde birden fazla komut var; Android yalnız ilkini çalıştırır. Çalışmayan kısım: "
                + (rest.length() > 80 ? rest.substring(0, 80) + "..." : rest));
        }
        return new Result(r);
    }

    private static String[] names(Map<String, Object> m) {
        return LabJson.list(m.get("cols")).toArray(new String[0]);
    }

    /** The two collations that only Android has. */
    private static String collation(String sql) {
        Matcher m = LOCALIZED.matcher(sql);
        StringBuffer sb = new StringBuffer();
        boolean found = false;
        while (m.find()) {
            boolean text = m.group(1) != null;
            found |= !text;
            m.appendReplacement(sb, Matcher.quoteReplacement(text ? m.group() : "COLLATE NOCASE"));
        }
        if (!found) return sql;
        LabRuntime.warn("COLLATE LOCALIZED sanal telefonda NOCASE gibi çalışır: Türkçe harflerin sırası gerçek telefondakinden farklı olabilir.");
        return m.appendTail(sb).toString();
    }

    private static String encode(Object v) {
        if (v == null) return null;
        if (v instanceof byte[]) return "b" + Base64.getEncoder().encodeToString((byte[]) v);
        if (v instanceof Boolean) return (Boolean) v ? "i1" : "i0";
        if (v instanceof Float || v instanceof Double) return "d" + v;
        if (v instanceof Number) return "i" + ((Number) v).longValue();
        return "s" + v;
    }

    private static Object decode(String s) {
        if (s == null) return null;
        String v = s.substring(1);
        switch (s.charAt(0)) {
            case 'i': return Long.parseLong(v);
            case 'd': return Double.parseDouble(v);
            case 'b': return Base64.getDecoder().decode(v);
            default: return v;
        }
    }

    private static synchronized Map<String, Object> send(Map<String, Object> request) {
        try {
            if (in == null) start();
            out.write(LabJson.write(new StringBuilder(), request).append('\n').toString());
            out.flush();
            return answer(in.readLine());
        } catch (IOException e) {
            in = null;
            throw new SQLiteCantOpenDatabaseException("SQLite: " + e.getMessage());
        }
    }

    private static void start() throws IOException {
        String node = System.getenv("LAB_NODE");
        String helper = System.getenv("LAB_SQLITE");
        if (node == null || helper == null) throw new SQLiteCantOpenDatabaseException("SQLite bu ortamda kullanılamıyor");
        ProcessBuilder pb = new ProcessBuilder(node, "--no-warnings", helper);
        pb.environment().put("ELECTRON_RUN_AS_NODE", "1"); // inside VS Code the program is VS Code itself
        pb.redirectError(ProcessBuilder.Redirect.DISCARD);
        Process p = pb.start();
        out = new OutputStreamWriter(p.getOutputStream(), StandardCharsets.UTF_8);
        BufferedReader r = new BufferedReader(new InputStreamReader(p.getInputStream(), StandardCharsets.UTF_8));
        String hello = r.readLine();
        String error = hello == null ? "SQLite başlatılamadı" : LabJson.str(LabJson.map(LabJson.parse(hello)).get("error"));
        if (!error.isEmpty()) throw new SQLiteCantOpenDatabaseException(error);
        in = r;
    }

    private static Map<String, Object> answer(String line) throws IOException {
        if (line == null) throw new IOException("SQLite kapandı");
        Map<String, Object> m = LabJson.map(LabJson.parse(line));
        Object error = m.get("error");
        if (error == null) return m;
        String text = error.toString();
        switch (LabJson.integer(m.get("code"), 0) & 255) {
            case 5: case 6: throw new SQLiteDatabaseLockedException(text);
            case 11: case 26: throw new SQLiteDatabaseCorruptException(text);
            case 14: throw new SQLiteCantOpenDatabaseException(text);
            case 19: throw new SQLiteConstraintException(text);
            case 25: throw new IllegalArgumentException("Too many bind arguments. SQL içindeki ? sayısından fazla değer verildi.");
            default: throw new SQLiteException(text);
        }
    }
}
