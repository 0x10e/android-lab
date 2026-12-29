import com.sun.source.tree.ErroneousTree;
import com.sun.source.tree.IdentifierTree;
import com.sun.source.tree.ImportTree;
import com.sun.source.tree.MemberSelectTree;
import com.sun.source.tree.MethodInvocationTree;
import com.sun.source.util.TreePathScanner;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

import javax.lang.model.element.Element;
import javax.lang.model.element.Modifier;
import javax.lang.model.element.TypeElement;
import javax.lang.model.type.TypeKind;

/** Organize imports and the unused-import check. */
final class LangImports {
    private final LangSession s;

    LangImports(LangSession s) {
        this.s = s;
    }

    /** Names that the code (not the import section) uses without a qualifier, including those in Javadoc. */
    static Set<String> usedNames(LangSession s, LangSession.Unit u) {
        Set<String> names = new HashSet<>();
        int from = 0;
        for (ImportTree i : u.tree.getImports()) from = Math.max(from, s.end(u, i));
        List<LangLexer.Tok> code = u.lexer().code;
        for (int i = u.lexer().firstFrom(from); i < code.size(); i++) {
            LangLexer.Tok t = code.get(i);
            if (t.type == LangLexer.IDENT && (i == 0 || !code.get(i - 1).is("."))) names.add(t.text);
        }
        for (LangLexer.Tok t : u.lexer().all) {
            if (t.type == LangLexer.BLOCK_COMMENT && t.text.startsWith("/**")) {
                for (String w : t.text.split("[^\\p{L}\\p{N}_$]+")) names.add(w);
            }
        }
        return names;
    }

    static List<ImportTree> unused(LangSession s, LangSession.Unit u) {
        List<ImportTree> out = new ArrayList<>();
        if (u.tree == null || u.tree.getImports().isEmpty()) return out;
        Set<String> used = usedNames(s, u);
        Set<String> seen = new HashSet<>();
        for (ImportTree i : u.tree.getImports()) {
            if (s.end(u, i) < 0 || !(i.getQualifiedIdentifier() instanceof MemberSelectTree)) continue;
            MemberSelectTree q = (MemberSelectTree) i.getQualifiedIdentifier();
            String name = q.getIdentifier().toString();
            if (name.equals("<error>")) continue;
            boolean isUsed;
            if (name.equals("*")) {
                isUsed = i.isStatic() || starUsed(s, LangSession.str(q.getExpression()), used);
            } else {
                isUsed = used.contains(name);
            }
            if (!isUsed || !seen.add(i.isStatic() + LangSession.str(q))) out.add(i);
        }
        return out;
    }

    private static boolean starUsed(LangSession s, String pkg, Set<String> used) {
        Collection<LangClasspath.Entry> classes = s.cp.index().inPackage(pkg);
        if (classes.isEmpty()) return true; // project package or nested classes: leave it alone
        for (LangClasspath.Entry e : classes) if (!e.nested() && used.contains(e.simple)) return true;
        return false;
    }

    // ---------------------------------------------------------------- unresolved names

    private static final class Missing {
        int start;
        int end;
        List<String> candidates;
        String best;
    }

    /** Simple names that look like classes and do not resolve, with their first position. */
    private Map<String, int[]> unresolved(LangSession.Unit u) {
        Map<String, int[]> out = new LinkedHashMap<>();
        Set<String> known = new HashSet<>();
        for (ImportTree i : u.tree.getImports()) {
            if (i.getQualifiedIdentifier() instanceof MemberSelectTree) {
                known.add(((MemberSelectTree) i.getQualifiedIdentifier()).getIdentifier().toString());
            }
        }
        new TreePathScanner<Void, Void>() {
            @Override
            public Void visitImport(ImportTree t, Void v) {
                return null;
            }

            @Override
            public Void visitErroneous(ErroneousTree t, Void v) {
                return scan(t.getErrorTrees(), v);
            }

            @Override
            public Void visitIdentifier(IdentifierTree t, Void v) {
                String n = t.getName().toString();
                int b = s.start(u, t);
                if (b < 0 || !Character.isUpperCase(n.charAt(0)) || known.contains(n) || out.containsKey(n)
                        || !u.text.startsWith(n, b)) return null;
                if (getCurrentPath().getParentPath().getLeaf() instanceof MethodInvocationTree
                        && ((MethodInvocationTree) getCurrentPath().getParentPath().getLeaf()).getMethodSelect() == t) return null;
                Element e = s.trees.getElement(getCurrentPath());
                if (e != null && e.asType().getKind() != TypeKind.ERROR) return null;
                if (e != null && !(e instanceof TypeElement) && e.asType().getKind() == TypeKind.ERROR
                        && !e.getKind().isClass()) return null; // a variable of an unknown type
                if (declared(u, n)) return null;
                out.put(n, new int[] {b, b + n.length()});
                return null;
            }
        }.scan(u.tree, null);
        return out;
    }

    /** Code that javac skipped has no elements, so also check the places a class can come from. */
    private boolean declared(LangSession.Unit u, String n) {
        if (s.elements.getTypeElement("java.lang." + n) != null) return true;
        String pkg = pkg(u);
        TypeElement own = s.elements.getTypeElement(pkg.isEmpty() ? n : pkg + "." + n);
        if (own != null) return true;
        List<LangLexer.Tok> code = u.lexer().code;
        for (int i = 1; i < code.size(); i++) {
            if (!code.get(i).text.equals(n)) continue;
            LangLexer.Tok p = code.get(i - 1);
            if (p.is("class") || p.is("interface") || p.is("enum")) return true;
        }
        return false;
    }

    private static String pkg(LangSession.Unit u) {
        return LangSession.str(u.tree.getPackageName());
    }

    /** Fills candidates best first; best is set when one of them is the obvious choice. */
    private Missing candidates(LangSession.Unit u, String name) {
        Missing m = new Missing();
        m.candidates = new ArrayList<>();
        for (LangSession.Unit x : s.units.values()) {
            if (x.tree == null || pkg(x).isEmpty()) continue;
            for (com.sun.source.tree.ClassTree c : LangSession.topLevel(x.tree)) {
                if (c.getSimpleName().contentEquals(name)
                        && (c.getModifiers().getFlags().contains(Modifier.PUBLIC))) m.candidates.add(pkg(x) + "." + name);
            }
        }
        if (m.candidates.size() == 1) m.best = m.candidates.get(0);
        if (name.equals("R")) return m; // never android.R
        List<LangClasspath.Entry> found = new ArrayList<>();
        for (LangClasspath.Entry e : s.cp.index().named(name)) {
            if (e.pkg.isEmpty() || e.pkg.equals("java.lang")) continue;
            TypeElement t = s.elements.getTypeElement(e.fq);
            if (t != null && publicChain(t)) found.add(e);
        }
        found.sort((a, b) -> {
            int c = Boolean.compare(a.nested(), b.nested());
            if (c == 0) c = Integer.compare(a.tier, b.tier);
            return c != 0 ? c : a.fq.compareTo(b.fq);
        });
        for (LangClasspath.Entry e : found) if (!m.candidates.contains(e.fq)) m.candidates.add(e.fq);
        if (m.best == null && !found.isEmpty()) {
            LangClasspath.Entry a = found.get(0);
            LangClasspath.Entry b = found.size() > 1 ? found.get(1) : null;
            if (b == null || a.nested() != b.nested() || a.tier < b.tier) m.best = a.fq;
        }
        return m;
    }

    static boolean publicChain(TypeElement t) {
        for (Element e = t; e instanceof TypeElement; e = e.getEnclosingElement()) {
            if (!e.getModifiers().contains(Modifier.PUBLIC)) return false;
        }
        return true;
    }

    // ---------------------------------------------------------------- organize

    Object organize(String path) {
        LangSession.Unit u = s.unit(path);
        List<Object> edits = new ArrayList<>();
        List<Object> open = new ArrayList<>();
        if (u.tree == null) return LangJson.obj("edits", edits, "unresolved", open);

        Set<String> add = new TreeSet<>();
        for (Map.Entry<String, int[]> e : unresolved(u).entrySet()) {
            Missing m = candidates(u, e.getKey());
            if (m.best != null) {
                add.add(m.best);
            } else {
                open.add(LangJson.obj("name", e.getKey(), "candidates", m.candidates, "start", e.getValue()[0], "end", e.getValue()[1]));
            }
        }
        String eol = u.text.contains("\r\n") ? "\r\n" : "\n";
        List<? extends ImportTree> imports = u.tree.getImports();
        List<ImportTree> unused = unused(s, u);
        List<int[]> ranges = new ArrayList<>();
        Set<String> lines = new HashSet<>(add);
        for (ImportTree i : imports) {
            ranges.add(new int[] {s.start(u, i), s.end(u, i)});
            if (!unused.contains(i)) lines.add((i.isStatic() ? "static " : "") + LangSession.str(i.getQualifiedIdentifier()));
        }
        if (imports.isEmpty()) {
            if (!add.isEmpty()) {
                String block = block(lines, eol);
                if (u.tree.getPackageName() != null) {
                    int at = s.end(u, u.tree.getPackage());
                    edits.add(edit(at, at, eol + eol + block));
                } else {
                    edits.add(edit(0, 0, block + eol + eol));
                }
            }
            return LangJson.obj("edits", edits, "unresolved", open);
        }

        int first = ranges.get(0)[0];
        int last = ranges.get(ranges.size() - 1)[1];
        boolean plain = true;
        for (LangLexer.Tok t : u.lexer().all) if (t.comment() && t.start >= first && t.start < last) plain = false;
        for (LangSession.Unit x : List.of(u)) {
            for (javax.tools.Diagnostic<?> d : x.parseErrors) if (d.getPosition() >= first && d.getPosition() <= last) plain = false;
        }
        if (plain) {
            String block = lines.isEmpty() ? "" : block(lines, eol);
            if (block.isEmpty()) last = skipBlank(u.text, last);
            if (!u.text.substring(first, last).equals(block)) edits.add(edit(first, last, block));
        } else {
            // comments between the imports: keep the order, only remove and append lines
            for (int i = 0; i < imports.size(); i++) {
                if (!unused.contains(imports.get(i))) continue;
                int e = ranges.get(i)[1];
                if (u.text.startsWith("\r\n", e)) e += 2;
                else if (u.text.startsWith("\n", e)) e += 1;
                edits.add(edit(ranges.get(i)[0], e, ""));
            }
            if (!add.isEmpty()) {
                int eolAt = last;
                while (eolAt < u.text.length() && u.text.charAt(eolAt) != '\n' && u.text.charAt(eolAt) != '\r') eolAt++;
                edits.add(edit(eolAt, eolAt, eol + block(add, eol)));
            }
        }
        return LangJson.obj("edits", edits, "unresolved", open);
    }

    private static int skipBlank(String t, int i) {
        while (i < t.length() && Character.isWhitespace(t.charAt(i))) i++;
        return i;
    }

    private static Object edit(int start, int end, String text) {
        return LangJson.obj("start", start, "end", end, "text", text);
    }

    private static int group(String name) {
        if (name.startsWith("static ")) return 5;
        if (name.startsWith("android.")) return 0;
        if (name.startsWith("androidx.")) return 1;
        if (name.startsWith("java.")) return 3;
        if (name.startsWith("javax.")) return 4;
        return 2;
    }

    /** Android first, then androidx, the rest, java, javax and finally static imports. */
    private static String block(Collection<String> names, String eol) {
        List<String> l = new ArrayList<>(names);
        l.sort((a, b) -> group(a) != group(b) ? Integer.compare(group(a), group(b)) : a.compareTo(b));
        StringBuilder sb = new StringBuilder();
        for (String n : l) {
            if (sb.length() > 0) sb.append(eol);
            sb.append("import ").append(n).append(';');
        }
        return sb.toString();
    }
}
