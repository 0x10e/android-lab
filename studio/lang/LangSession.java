import com.sun.source.tree.BinaryTree;
import com.sun.source.tree.BlockTree;
import com.sun.source.tree.CaseTree;
import com.sun.source.tree.ClassTree;
import com.sun.source.tree.CompilationUnitTree;
import com.sun.source.tree.ErroneousTree;
import com.sun.source.tree.ExpressionStatementTree;
import com.sun.source.tree.ExpressionTree;
import com.sun.source.tree.IdentifierTree;
import com.sun.source.tree.ImportTree;
import com.sun.source.tree.MethodInvocationTree;
import com.sun.source.tree.MethodTree;
import com.sun.source.tree.Tree;
import com.sun.source.tree.VariableTree;
import com.sun.source.util.JavacTask;
import com.sun.source.util.SourcePositions;
import com.sun.source.util.TreePath;
import com.sun.source.util.TreePathScanner;
import com.sun.source.util.Trees;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import javax.lang.model.element.Element;
import javax.lang.model.element.TypeElement;
import javax.lang.model.type.TypeKind;
import javax.lang.model.type.TypeMirror;
import javax.lang.model.util.Elements;
import javax.lang.model.util.Types;
import javax.tools.Diagnostic;
import javax.tools.JavaFileObject;
import javax.tools.StandardJavaFileManager;

/** One fully attributed snapshot of the project. */
final class LangSession {
    static final int MAX_DIAGNOSTICS = 200;

    static final class Unit {
        final String path;
        final String text;
        CompilationUnitTree tree;
        final List<Diagnostic<? extends JavaFileObject>> parseErrors = new ArrayList<>();
        private LangLexer lexer;

        Unit(String path, String text) {
            this.path = path;
            this.text = text;
        }

        LangLexer lexer() {
            if (lexer == null) lexer = new LangLexer(text);
            return lexer;
        }

        /** R.java is generated from the resources, so nobody wants hints about it. */
        boolean generated() {
            return path.equals("R.java") || path.endsWith("/R.java") || path.endsWith("/BuildConfig.java");
        }
    }

    final LangClasspath cp;
    final Map<String, Unit> units = new LinkedHashMap<>();
    final Trees trees;
    final Elements elements;
    final Types types;
    final SourcePositions positions;
    private final Map<String, Unit> byUri = new HashMap<>();
    private final List<Diagnostic<? extends JavaFileObject>> semantic = new ArrayList<>();
    private List<Object> result;

    LangSession(LangClasspath cp, Map<String, String> files) throws IOException {
        this.cp = cp;
        List<LangClasspath.Source> sources = new ArrayList<>();
        for (Map.Entry<String, String> e : files.entrySet()) {
            Unit u = new Unit(e.getKey(), e.getValue());
            LangClasspath.Source s = new LangClasspath.Source(u.path, u.text);
            units.put(u.path, u);
            byUri.put(s.toUri().toString(), u);
            sources.add(s);
        }
        List<String> options = cp.options();
        // go on to attribution and flow analysis even when some file does not parse
        options.addAll(List.of("--should-stop=ifError=FLOW", "-Xmaxerrs", "2000", "-Xmaxwarns", "2000",
                "-parameters", "-XDsave-parameter-names"));
        List<Diagnostic<? extends JavaFileObject>> found = new ArrayList<>();
        if (sources.isEmpty()) sources.add(new LangClasspath.Source("Empty.java", ""));
        JavacTask task = (JavacTask) LangClasspath.COMPILER.getTask(null, cp.manager, found::add, options, null, sources);
        for (CompilationUnitTree cu : task.parse()) {
            Unit u = byUri.get(cu.getSourceFile().toUri().toString());
            if (u != null) u.tree = cu;
        }
        for (Diagnostic<? extends JavaFileObject> d : found) {
            Unit u = unit(d);
            if (u != null && d.getKind() == Diagnostic.Kind.ERROR) u.parseErrors.add(d);
            else semantic.add(d);
        }
        found.clear();
        try {
            task.analyze();
        } catch (RuntimeException | AssertionError e) {
            // javac gave up on badly broken input; what was attributed so far is still useful
            if (found.isEmpty()) System.err.println("lang: " + e);
        }
        semantic.addAll(found);
        trees = Trees.instance(task);
        elements = task.getElements();
        types = task.getTypes();
        positions = trees.getSourcePositions();
    }

    private Unit unit(Diagnostic<? extends JavaFileObject> d) {
        return d.getSource() == null ? null : byUri.get(d.getSource().toUri().toString());
    }

    Unit unit(String path) {
        Unit u = units.get(path);
        if (u == null) throw new IllegalArgumentException("No such file in request: " + path);
        return u;
    }

    int start(Unit u, Tree t) {
        return (int) positions.getStartPosition(u.tree, t);
    }

    int end(Unit u, Tree t) {
        return (int) positions.getEndPosition(u.tree, t);
    }

    boolean isErroneous(TypeMirror t) {
        return t == null || t.getKind() == TypeKind.ERROR || t.getKind() == TypeKind.NONE || t.getKind() == TypeKind.OTHER;
    }

    // ---------------------------------------------------------------- parse only

    private static final StandardJavaFileManager PARSE_MANAGER =
            LangClasspath.COMPILER.getStandardFileManager(null, Locale.ENGLISH, StandardCharsets.UTF_8);

    static final class Parsed {
        CompilationUnitTree tree;
        SourcePositions positions;
        Trees trees;
        final List<Diagnostic<? extends JavaFileObject>> errors = new ArrayList<>();

        int start(Tree t) {
            return (int) positions.getStartPosition(tree, t);
        }

        int end(Tree t) {
            return (int) positions.getEndPosition(tree, t);
        }
    }

    /** Parses one file without any classpath. Uses the newest language level unless java11 is set. */
    static Parsed parse(String text, boolean java11) throws IOException {
        Parsed p = new Parsed();
        List<String> options = new ArrayList<>(List.of("-proc:none"));
        if (java11) options.addAll(List.of("-source", "11", "-Xlint:-options"));
        JavacTask task = (JavacTask) LangClasspath.COMPILER.getTask(null, PARSE_MANAGER, d -> {
            if (d.getKind() == Diagnostic.Kind.ERROR) p.errors.add(d);
        }, options, null, List.of(new LangClasspath.Source("Parse.java", text)));
        for (CompilationUnitTree cu : task.parse()) p.tree = cu;
        p.trees = Trees.instance(task);
        p.positions = p.trees.getSourcePositions();
        return p;
    }

    // ---------------------------------------------------------------- class files

    static boolean generate(LangClasspath cp, Map<String, String> files, Path outDir, List<Object> diags) throws IOException {
        List<LangClasspath.Source> sources = new ArrayList<>();
        for (Map.Entry<String, String> e : files.entrySet()) sources.add(new LangClasspath.Source(e.getKey(), e.getValue()));
        Files.createDirectories(outDir);
        if (sources.isEmpty()) return true;
        List<String> options = cp.options();
        options.add("-g");
        List<Diagnostic<? extends JavaFileObject>> found = new ArrayList<>();
        Map<String, ByteArrayOutputStream> output = new LinkedHashMap<>();
        cp.manager.output = output;
        boolean ok;
        try {
            ok = LangClasspath.COMPILER.getTask(null, cp.manager, found::add, options, null, sources).call();
        } finally {
            cp.manager.output = null;
        }
        if (!ok) {
            // errors that only code generation can find, e.g. "code too large"
            for (Diagnostic<? extends JavaFileObject> d : found) {
                if (d.getKind() != Diagnostic.Kind.ERROR) continue;
                String path = d.getSource() instanceof LangClasspath.Source ? ((LangClasspath.Source) d.getSource()).path
                        : files.keySet().iterator().next();
                String text = files.getOrDefault(path, "");
                int s = (int) Math.max(0, d.getPosition());
                diags.add(describe(new Unit(path, text), s, s + 1, "error", d.getCode(), d.getMessage(Locale.ENGLISH)));
            }
            return false;
        }
        for (Map.Entry<String, ByteArrayOutputStream> e : output.entrySet()) {
            Path f = outDir.resolve(e.getKey().replace('.', '/') + ".class");
            Files.createDirectories(f.getParent());
            Files.write(f, e.getValue().toByteArray());
        }
        return true;
    }

    // ---------------------------------------------------------------- diagnostics

    private static final class Diag {
        Unit unit;
        int start;
        int end;
        boolean error;
        String code;
        String message;
    }

    List<Object> diagnostics() {
        if (result != null) return result;
        List<Diag> all = new ArrayList<>();
        Map<Unit, List<Diag>> syntax = new HashMap<>();
        for (Unit u : units.values()) {
            List<Diag> l = syntaxErrors(u);
            syntax.put(u, l);
            all.addAll(l);
        }
        Set<String> brokenNames = new HashSet<>();
        for (Unit u : units.values()) {
            if (u.parseErrors.isEmpty()) continue;
            for (LangLexer.Tok t : u.lexer().code) if (t.type == LangLexer.IDENT) brokenNames.add(t.text);
        }
        for (Diagnostic<? extends JavaFileObject> d : semantic) {
            Diagnostic.Kind k = d.getKind();
            if (k != Diagnostic.Kind.ERROR && k != Diagnostic.Kind.WARNING && k != Diagnostic.Kind.MANDATORY_WARNING) continue;
            Unit u = unit(d);
            if (u == null) continue;
            Diag g = convert(u, d);
            // newer compilers take members after a stray "}" for a class without a header
            if (g.code.contains("implicit.class") || g.code.contains("unnamed.class")) continue;
            if (!syntax.get(u).isEmpty()) {
                if (followUp(u, g, syntax.get(u))) continue;
            } else if (!brokenNames.isEmpty() && g.code.startsWith("compiler.err.cant.resolve")
                    && brokenNames.contains(word(u, g.start, g.end))) {
                continue; // probably declared in the part of another file that did not parse
            }
            all.add(g);
        }
        for (Unit u : units.values()) if (!u.generated()) new Lint(u, all).run();

        Set<String> seen = new HashSet<>();
        List<Diag> unique = new ArrayList<>();
        for (Diag d : all) if (seen.add(d.unit.path + '\0' + d.start + '\0' + d.code + '\0' + d.message)) unique.add(d);
        List<Unit> order = new ArrayList<>(units.values());
        if (unique.size() > MAX_DIAGNOSTICS) {
            unique.sort(Comparator.comparing((Diag d) -> !d.error));
            unique = new ArrayList<>(unique.subList(0, MAX_DIAGNOSTICS));
        }
        Map<Unit, Integer> rank = new HashMap<>();
        for (Unit u : order) rank.put(u, rank.size());
        unique.sort(Comparator.comparingInt((Diag d) -> rank.get(d.unit)).thenComparingInt(d -> d.start).thenComparing(d -> !d.error));
        List<Object> out = new ArrayList<>();
        for (Diag d : unique) out.add(describe(d.unit, d.start, d.end, d.error ? "error" : "warning", d.code, d.message));
        return result = out;
    }

    private static String word(Unit u, int s, int e) {
        return s >= 0 && e <= u.text.length() && s <= e ? u.text.substring(s, e) : "";
    }

    static Map<String, Object> describe(Unit u, int s, int e, String severity, String code, String message) {
        int n = u.text.length();
        s = Math.max(0, Math.min(s, n));
        e = Math.max(s, Math.min(e, n));
        if (s == e && n > 0) {
            if (s < n && u.text.charAt(s) != '\n' && u.text.charAt(s) != '\r') e = s + 1;
            else if (s > 0) s--;
            else e = 1;
        }
        int[] a = lineCol(u.text, s);
        int[] b = lineCol(u.text, e);
        return LangJson.obj("path", u.path, "start", s, "end", e, "line", a[0], "col", a[1], "endLine", b[0], "endCol", b[1],
                "severity", severity, "code", code, "message", message);
    }

    static int[] lineCol(String t, int offset) {
        int line = 1;
        int begin = 0;
        for (int i = 0; i < offset; i++) {
            char c = t.charAt(i);
            if (c == '\n' || c == '\r' && (i + 1 >= t.length() || t.charAt(i + 1) != '\n')) {
                line++;
                begin = i + 1;
            }
        }
        return new int[] {line, offset - begin + 1};
    }

    private static int lineOf(Unit u, int offset) {
        return lineCol(u.text, Math.max(0, Math.min(offset, u.text.length())))[0];
    }

    private List<Diag> syntaxErrors(Unit u) {
        List<Diag> out = new ArrayList<>();
        if (u.parseErrors.isEmpty()) return out;
        boolean balanced = u.lexer().balanced();
        Set<Integer> lines = new HashSet<>();
        for (Diagnostic<? extends JavaFileObject> d : u.parseErrors) {
            Diag g = convert(u, d);
            if (!lines.add(lineOf(u, g.start))) continue; // one syntax error per line is enough
            boolean eof = "compiler.err.premature.eof".equals(g.code);
            if (!out.isEmpty() && !eof && (!balanced || "compiler.err.expected4".equals(g.code))) continue;
            out.add(g);
        }
        return out;
    }

    /** Decides whether a semantic error in a file with syntax errors is only a consequence of those. */
    private boolean followUp(Unit u, Diag g, List<Diag> syntax) {
        boolean flow = g.code.startsWith("compiler.err.var.might") || g.code.startsWith("compiler.err.missing.ret")
                || g.code.startsWith("compiler.err.unreachable") || g.code.startsWith("compiler.err.unreported")
                || g.code.startsWith("compiler.err.initializer") || g.code.startsWith("compiler.err.not.stmt")
                || g.code.startsWith("compiler.err.local.var") || g.code.startsWith("compiler.err.cant.ref");
        int first = Integer.MAX_VALUE;
        for (Diag s : syntax) first = Math.min(first, s.start);
        if (!u.lexer().balanced()) {
            if (flow || g.code.startsWith("compiler.err.doesnt.exist") || lineOf(u, g.start) >= lineOf(u, first) || g.code.contains("does.not.override.abstract")) return true;
            if (g.code.startsWith("compiler.err.cant.resolve")) {
                String w = word(u, g.start, g.end);
                for (LangLexer.Tok t : u.lexer().code) if (t.start >= first && t.text.equals(w)) return true;
            }
            return false;
        }
        int line = lineOf(u, g.start);
        int endLine = lineOf(u, g.end);
        for (Diag s : syntax) {
            int l = lineOf(u, s.start);
            if (l >= line - 1 && l <= endLine + 1) return true;
            if (flow && sameMember(u, s.start, g.start)) return true;
        }
        return false;
    }

    private boolean sameMember(Unit u, int a, int b) {
        boolean[] found = {false};
        new TreePathScanner<Void, Void>() {
            @Override
            public Void visitMethod(MethodTree m, Void v) {
                int s = start(u, m);
                int e = end(u, m);
                if (s <= a && a <= e && s <= b && b <= e) found[0] = true;
                return super.visitMethod(m, v);
            }
        }.scan(u.tree, null);
        return found[0];
    }

    private Diag convert(Unit u, Diagnostic<? extends JavaFileObject> d) {
        Diag g = new Diag();
        g.unit = u;
        g.error = d.getKind() == Diagnostic.Kind.ERROR;
        g.code = d.getCode() == null ? "javac" : d.getCode();
        g.message = d.getMessage(Locale.ENGLISH);
        if (g.code.startsWith("compiler.err.feature.not.supported") && g.message.contains("implicitly declared classes")) {
            g.message = "class, interface, or enum expected (is there one '}' too many above?)";
        }
        int n = u.text.length();
        int s = (int) d.getStartPosition();
        int e = (int) d.getEndPosition();
        int p = (int) d.getPosition();
        if (p < 0) p = 0;
        if (s < 0) s = p;
        if (e < s) e = s;
        s = Math.min(s, n);
        e = Math.min(e, n);
        LangLexer lx = u.lexer();
        if (g.code.startsWith("compiler.err.cant.resolve") && p > s && p < e) {
            // "tv.foo": only the unknown name is wrong, not the receiver
            for (int i = lx.firstFrom(p); i < lx.code.size() && lx.code.get(i).start < e; i++) {
                LangLexer.Tok t = lx.code.get(i);
                if (t.type == LangLexer.IDENT) {
                    s = t.start;
                    e = t.end;
                    break;
                }
            }
        } else if (s < e && lineOf(u, s) != lineOf(u, e) && !(g.code.contains("incompatible") || g.code.contains("cant.apply"))) {
            // a whole class or method: mark its name instead
            LangLexer.Tok w = null;
            for (int i = Math.max(0, lx.firstFrom(p)); i < lx.code.size() && lx.code.get(i).start < e; i++) {
                LangLexer.Tok t = lx.code.get(i);
                if (t.type == LangLexer.IDENT) w = t;
                if (t.type != LangLexer.KEYWORD) break;
            }
            if (w != null) {
                s = w.start;
                e = w.end;
            } else {
                s = Math.min(p, n);
                int eol = s;
                while (eol < e && u.text.charAt(eol) != '\n' && u.text.charAt(eol) != '\r') eol++;
                e = eol;
            }
        } else if (s >= n && n > 0) {
            int last = lx.code.size() - 1;
            if (last >= 0) {
                s = lx.code.get(last).start;
                e = lx.code.get(last).end;
            }
        }
        g.start = s;
        g.end = e;
        return g;
    }

    // ---------------------------------------------------------------- own warnings

    private final class Lint extends TreePathScanner<Void, Void> {
        private final Unit u;
        private final List<Diag> out;
        private final Set<Element> used = new HashSet<>();
        private final Map<Element, VariableTree> locals = new LinkedHashMap<>();

        Lint(Unit u, List<Diag> out) {
            this.u = u;
            this.out = out;
        }

        void run() {
            if (u.tree == null) return;
            scan(u.tree, null);
            if (u.parseErrors.isEmpty()) {
                for (Map.Entry<Element, VariableTree> e : locals.entrySet()) {
                    if (used.contains(e.getKey())) continue;
                    LangLexer.Tok n = LangNav.variableName(LangSession.this, u, e.getValue());
                    if (n != null) warn(n.start, n.end, "lab.unused-local", "Local variable '" + n.text + "' is never used");
                }
            }
            for (ImportTree i : LangImports.unused(LangSession.this, u)) {
                String name = str(i.getQualifiedIdentifier());
                warn(start(u, i), end(u, i), "lab.unused-import", "Unused import: " + name);
            }
        }

        private void warn(int s, int e, String code, String message) {
            if (s < 0 || e < s) return;
            Diag d = new Diag();
            d.unit = u;
            d.start = s;
            d.end = e;
            d.code = code;
            d.message = message;
            out.add(d);
        }

        @Override
        public Void visitErroneous(ErroneousTree t, Void v) {
            return scan(t.getErrorTrees(), v);
        }

        @Override
        public Void visitIdentifier(IdentifierTree t, Void v) {
            Element e = trees.getElement(getCurrentPath());
            if (e != null) used.add(e);
            return null;
        }

        @Override
        public Void visitVariable(VariableTree t, Void v) {
            Tree parent = getCurrentPath().getParentPath().getLeaf();
            if (parent instanceof BlockTree || parent instanceof CaseTree) {
                Element e = trees.getElement(getCurrentPath());
                if (e != null && !t.getName().contentEquals("<error>")) locals.put(e, t);
            }
            return super.visitVariable(t, v);
        }

        @Override
        public Void visitBinary(BinaryTree t, Void v) {
            if ((t.getKind() == Tree.Kind.EQUAL_TO || t.getKind() == Tree.Kind.NOT_EQUAL_TO)
                    && isString(t.getLeftOperand()) && isString(t.getRightOperand())) {
                boolean eq = t.getKind() == Tree.Kind.EQUAL_TO;
                warn(start(u, t), end(u, t), "lab.string-equality",
                        "Strings are compared with " + (eq ? "==" : "!=") + "; use " + (eq ? "" : "!") + "a.equals(b) to compare the text");
            }
            return super.visitBinary(t, v);
        }

        private boolean isString(ExpressionTree t) {
            TypeMirror m = trees.getTypeMirror(new TreePath(getCurrentPath(), t));
            return m != null && m.getKind() == TypeKind.DECLARED
                    && ((TypeElement) types.asElement(m)).getQualifiedName().contentEquals("java.lang.String");
        }

        @Override
        public Void visitExpressionStatement(ExpressionStatementTree t, Void v) {
            if (t.getExpression() instanceof MethodInvocationTree) {
                Element m = trees.getElement(new TreePath(getCurrentPath(), t.getExpression()));
                if (m != null && m.getSimpleName().contentEquals("makeText") && m.getEnclosingElement() instanceof TypeElement
                        && ((TypeElement) m.getEnclosingElement()).getQualifiedName().contentEquals("android.widget.Toast")) {
                    warn(start(u, t.getExpression()), end(u, t.getExpression()), "lab.toast-no-show",
                            "The toast is created but never shown; add .show()");
                }
            }
            return super.visitExpressionStatement(t, v);
        }
    }

    /** Source text of a tree. Tree.toString() writes every non-ASCII letter as a unicode escape. */
    static String str(Object tree) {
        return tree == null ? "" : unescape(tree.toString());
    }

    static String unescape(String s) {
        int i = s.indexOf("\\u");
        if (i < 0) return s;
        StringBuilder sb = new StringBuilder();
        int from = 0;
        for (; i >= 0; i = s.indexOf("\\u", Math.max(from, i + 2))) {
            if (i + 6 > s.length() || !s.substring(i + 2, i + 6).matches("[0-9a-fA-F]{4}")) continue;
            sb.append(s, from, i).append((char) Integer.parseInt(s.substring(i + 2, i + 6), 16));
            from = i + 6;
        }
        return sb.append(s.substring(from)).toString();
    }

    /** Type declarations of a unit; an unparsable unit has none. */
    static List<ClassTree> topLevel(CompilationUnitTree cu) {
        if (cu == null) return Collections.emptyList();
        List<ClassTree> l = new ArrayList<>();
        for (Tree t : cu.getTypeDecls()) if (t instanceof ClassTree) l.add((ClassTree) t);
        return l;
    }
}
