import com.sun.source.tree.ClassTree;
import com.sun.source.tree.CompilationUnitTree;
import com.sun.source.tree.MethodTree;
import com.sun.source.tree.Tree;
import com.sun.source.tree.VariableTree;
import com.sun.source.util.JavacTask;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileSystems;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.EnumSet;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.stream.Stream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

import javax.tools.FileObject;
import javax.tools.ForwardingJavaFileManager;
import javax.tools.JavaCompiler;
import javax.tools.JavaFileObject;
import javax.tools.SimpleJavaFileObject;
import javax.tools.StandardJavaFileManager;
import javax.tools.StandardLocation;
import javax.tools.ToolProvider;

/** One named classpath with a warm file manager and a class name index. */
final class LangClasspath {
    static final JavaCompiler COMPILER = ToolProvider.getSystemJavaCompiler();

    final String name;
    final List<Path> entries = new ArrayList<>();
    final Manager manager;
    /** True when the classpath brings its own java.* classes (android.jar). */
    final boolean ownPlatform;
    private final long stamp;
    private long nextStampCheck;
    private Index index;
    private final Map<String, List<String>> parameterNames = new HashMap<>();
    private final Set<String> parsedStubs = new TreeSet<>();
    /** Facts about library classes that do not change between requests, keyed by canonical name. */
    final Map<String, Object> classFacts = new HashMap<>();

    LangClasspath(String name, List<Path> paths) throws IOException {
        if (COMPILER == null) throw new IllegalStateException("This Java runtime has no compiler (a JDK is required)");
        this.name = name;
        for (Path p : paths) if (Files.exists(p)) entries.add(p);
        StandardJavaFileManager std = COMPILER.getStandardFileManager(null, Locale.ENGLISH, StandardCharsets.UTF_8);
        std.setLocationFromPaths(StandardLocation.CLASS_PATH, entries);
        manager = new Manager(std);
        boolean own = false;
        for (Path p : entries) {
            if (!Files.isRegularFile(p)) continue;
            try (ZipFile z = new ZipFile(p.toFile())) {
                own |= z.getEntry("java/lang/Object.class") != null;
            }
        }
        ownPlatform = own;
        stamp = computeStamp();
        nextStampCheck = System.nanoTime() + 2_000_000_000L;
    }

    /** Class folders can be rebuilt while the server runs; checked at most every two seconds. */
    boolean stale() {
        long now = System.nanoTime();
        if (now < nextStampCheck) return false;
        nextStampCheck = now + 2_000_000_000L;
        return computeStamp() != stamp;
    }

    private long computeStamp() {
        long h = 17;
        for (Path p : entries) {
            try {
                if (Files.isRegularFile(p)) {
                    h = h * 31 + Files.size(p) * 7 + Files.getLastModifiedTime(p).toMillis();
                } else {
                    try (Stream<Path> s = Files.walk(p)) {
                        for (Path f : (Iterable<Path>) s::iterator) {
                            if (f.toString().endsWith(".class")) h = h * 31 + Files.size(f) * 7 + Files.getLastModifiedTime(f).toMillis();
                        }
                    }
                }
            } catch (IOException | RuntimeException e) {
                h = h * 31 + 1;
            }
        }
        return h;
    }

    void close() throws IOException {
        manager.close();
    }

    List<String> options() {
        List<String> o = new ArrayList<>(List.of("-source", "11", "-target", "11", "-Xlint:-options", "-proc:none",
                "-encoding", "UTF-8", "-implicit:none"));
        // android.jar carries every java.* package it supports; other JDK modules would only add classes that Android lacks
        if (ownPlatform) o.addAll(List.of("--limit-modules", "java.base"));
        return o;
    }

    synchronized Index index() {
        if (index == null) index = new Index(this);
        return index;
    }

    /** In-memory source file. */
    static final class Source extends SimpleJavaFileObject {
        final String path;
        final String text;

        Source(String path, String text) {
            super(uri(path), Kind.SOURCE);
            this.path = path;
            this.text = text;
        }

        private static URI uri(String path) {
            try {
                return new URI("mem", null, "/" + path, null);
            } catch (java.net.URISyntaxException e) {
                return URI.create("mem:///" + Integer.toHexString(path.hashCode()) + ".java");
            }
        }

        @Override
        public CharSequence getCharContent(boolean ignoreEncodingErrors) {
            return text;
        }

        @Override
        public boolean isNameCompatible(String simpleName, Kind kind) {
            return kind == Kind.SOURCE && path.substring(path.lastIndexOf('/') + 1).equals(simpleName + ".java");
        }
    }

    /** Caches package listings; class output goes to memory. */
    static final class Manager extends ForwardingJavaFileManager<StandardJavaFileManager> {
        private final Map<String, List<JavaFileObject>> lists = new HashMap<>();
        Map<String, ByteArrayOutputStream> output;

        Manager(StandardJavaFileManager std) {
            super(std);
        }

        @Override
        public Iterable<JavaFileObject> list(Location location, String pkg, Set<JavaFileObject.Kind> kinds, boolean recurse)
                throws IOException {
            if (!kinds.contains(JavaFileObject.Kind.CLASS)) return Collections.emptyList();
            String key = location.getName() + '|' + pkg + '|' + recurse;
            List<JavaFileObject> l = lists.get(key);
            if (l == null) {
                l = new ArrayList<>();
                for (JavaFileObject o : super.list(location, pkg, EnumSet.of(JavaFileObject.Kind.CLASS), recurse)) l.add(o);
                lists.put(key, l);
            }
            return l;
        }

        @Override
        public JavaFileObject getJavaFileForOutput(Location location, String className, JavaFileObject.Kind kind, FileObject sibling) {
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            if (output != null) output.put(className, bytes);
            return new SimpleJavaFileObject(URI.create("mem:///" + className.replace('.', '/').replace("$", "%24") + kind.extension), kind) {
                @Override
                public OutputStream openOutputStream() {
                    return bytes;
                }
            };
        }

        @Override
        public boolean isSameFile(FileObject a, FileObject b) {
            return a == b || a.toUri().equals(b.toUri());
        }

        @Override
        public boolean hasLocation(Location location) {
            return location != StandardLocation.SOURCE_PATH && super.hasLocation(location);
        }

        @Override
        public boolean contains(Location location, FileObject fo) throws IOException {
            return !(fo instanceof Source) && !"mem".equals(fo.toUri().getScheme()) && super.contains(location, fo);
        }
    }

    // ---------------------------------------------------------------- parameter names

    /**
     * Interface methods in android.jar have no parameter names. The SDK ships android-stubs-src.jar next to it,
     * which does; the file is optional.
     */
    List<String> stubParameterNames(String topLevelClass, String methodKey) {
        if (parsedStubs.add(topLevelClass)) {
            for (Path p : entries) {
                Path src = p.resolveSibling("android-stubs-src.jar");
                if (!Files.isRegularFile(p) || !Files.exists(src)) continue;
                try (ZipFile z = new ZipFile(src.toFile())) {
                    ZipEntry e = z.getEntry(topLevelClass.replace('.', '/') + ".java");
                    if (e == null) continue;
                    try (InputStream in = z.getInputStream(e)) {
                        parseStub(topLevelClass, new String(in.readAllBytes(), StandardCharsets.UTF_8));
                    }
                } catch (IOException | RuntimeException ex) {
                    // names are cosmetic
                }
            }
        }
        return parameterNames.get(methodKey);
    }

    private void parseStub(String cls, String text) throws IOException {
        JavacTask task = (JavacTask) COMPILER.getTask(null, manager, d -> { }, List.of("-proc:none"), null,
                List.of(new Source(cls.replace('.', '/') + ".java", text)));
        for (CompilationUnitTree cu : task.parse()) {
            String pkg = cu.getPackageName() == null ? "" : cu.getPackageName() + ".";
            for (Tree t : cu.getTypeDecls()) if (t instanceof ClassTree) collectNames(pkg, (ClassTree) t);
        }
    }

    private void collectNames(String prefix, ClassTree c) {
        String fq = prefix + c.getSimpleName();
        for (Tree m : c.getMembers()) {
            if (m instanceof ClassTree) {
                collectNames(fq + ".", (ClassTree) m);
            } else if (m instanceof MethodTree) {
                MethodTree mt = (MethodTree) m;
                List<String> names = new ArrayList<>();
                StringBuilder key = new StringBuilder(fq).append('#').append(mt.getName()).append('(');
                for (VariableTree v : mt.getParameters()) {
                    names.add(v.getName().toString());
                    key.append(simpleErasure(v.getType().toString())).append(',');
                }
                parameterNames.put(key.append(')').toString(), names);
            }
        }
    }

    static String simpleErasure(String type) {
        StringBuilder sb = new StringBuilder();
        int depth = 0;
        for (int i = 0; i < type.length(); i++) {
            char c = type.charAt(i);
            if (c == '<') depth++;
            else if (c == '>') depth--;
            else if (depth == 0) sb.append(c);
        }
        String s = sb.toString().replace("...", "[]").trim();
        int sp = s.lastIndexOf(' ');
        if (sp >= 0) s = s.substring(sp + 1);
        return s.substring(s.lastIndexOf('.') + 1);
    }

    // ---------------------------------------------------------------- class index

    static final class Entry {
        /** Canonical name with dots, e.g. android.view.View.OnClickListener. */
        final String fq;
        final String simple;
        final String pkg;
        /** Name inside the package, e.g. View.OnClickListener. */
        final String local;
        final int tier;

        Entry(String pkg, String local) {
            this.pkg = pkg;
            this.local = local;
            this.fq = pkg.isEmpty() ? local : pkg + "." + local;
            this.simple = local.substring(local.lastIndexOf('.') + 1);
            this.tier = tier(pkg);
        }

        boolean nested() {
            return local.length() != simple.length();
        }
    }

    private static final Map<String, Integer> TIERS = new HashMap<>();

    static {
        String[][] t = {
            {"android.widget", "android.view", "android.app", "android.content", "java.util", "android.os", "android.util",
                "androidx.appcompat.app", "androidx.core.content"},
            {"java.io", "java.text", "java.math", "java.time", "java.util.function", "java.util.stream", "android.graphics",
                "android.text", "android.net", "android.database", "android.database.sqlite", "android.media", "java.net",
                "android.graphics.drawable", "android.view.animation", "java.util.concurrent", "java.util.regex",
                "android.hardware", "android.location", "android.provider", "android.webkit", "java.time.format"},
        };
        for (int i = 0; i < t.length; i++) for (String p : t[i]) TIERS.put(p, i);
    }

    static int tier(String pkg) {
        Integer t = TIERS.get(pkg);
        if (t != null) return t;
        if (pkg.startsWith("androidx.")) return 1;
        return pkg.startsWith("android.") ? 2 : 3;
    }

    static final class Index {
        final List<Entry> classes = new ArrayList<>();
        final Map<String, List<Entry>> bySimple = new HashMap<>();
        final Map<String, List<Entry>> byPackage = new TreeMap<>();
        final Set<String> packages = new TreeSet<>();

        Index(LangClasspath cp) {
            Set<String> seen = new TreeSet<>();
            for (Path p : cp.entries) {
                try {
                    if (Files.isRegularFile(p)) {
                        try (ZipFile z = new ZipFile(p.toFile())) {
                            Enumeration<? extends ZipEntry> en = z.entries();
                            while (en.hasMoreElements()) add(en.nextElement().getName(), seen);
                        }
                    } else {
                        try (Stream<Path> s = Files.walk(p)) {
                            s.filter(Files::isRegularFile).forEach(f -> add(p.relativize(f).toString().replace('\\', '/'), seen));
                        }
                    }
                } catch (IOException | RuntimeException e) {
                    // an unreadable entry simply contributes nothing
                }
            }
            if (!cp.ownPlatform) {
                Path base = FileSystems.getFileSystem(URI.create("jrt:/")).getPath("/modules/java.base");
                try (Stream<Path> s = Files.walk(base.resolve("java"))) {
                    s.forEach(f -> add(base.relativize(f).toString(), seen));
                } catch (IOException | RuntimeException e) {
                    // no runtime image: java.* classes are just not offered for import
                }
            }
        }

        private void add(String file, Set<String> seen) {
            if (!file.endsWith(".class") || file.startsWith("META-INF")) return;
            int slash = file.lastIndexOf('/');
            String local = file.substring(slash + 1, file.length() - 6);
            if (local.indexOf('-') >= 0 || !seen.add(file)) return;
            for (int i = local.indexOf('$'); i >= 0; i = local.indexOf('$', i + 1)) {
                if (i + 1 >= local.length() || Character.isDigit(local.charAt(i + 1))) return;
            }
            String pkg = slash < 0 ? "" : file.substring(0, slash).replace('/', '.');
            Entry e = new Entry(pkg, local.replace('$', '.'));
            classes.add(e);
            bySimple.computeIfAbsent(e.simple, k -> new ArrayList<>(2)).add(e);
            byPackage.computeIfAbsent(pkg, k -> new ArrayList<>()).add(e);
            for (String q = pkg; !q.isEmpty(); q = q.indexOf('.') < 0 ? "" : q.substring(0, q.lastIndexOf('.'))) {
                if (!packages.add(q)) break;
            }
        }

        Collection<Entry> named(String simple) {
            return bySimple.getOrDefault(simple, Collections.emptyList());
        }

        Collection<Entry> inPackage(String pkg) {
            return byPackage.getOrDefault(pkg, Collections.emptyList());
        }

        /** Direct sub-packages: for "android" -> "app", "content", ... */
        Collection<String> subPackages(String pkg) {
            Set<String> out = new TreeSet<>();
            String prefix = pkg.isEmpty() ? "" : pkg + ".";
            for (String p : packages) {
                if (p.length() > prefix.length() && p.startsWith(prefix)) {
                    String rest = p.substring(prefix.length());
                    int dot = rest.indexOf('.');
                    out.add(dot < 0 ? rest : rest.substring(0, dot));
                }
            }
            return out;
        }
    }
}
