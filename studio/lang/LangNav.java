import com.sun.source.tree.ClassTree;
import com.sun.source.tree.ErroneousTree;
import com.sun.source.tree.IdentifierTree;
import com.sun.source.tree.ImportTree;
import com.sun.source.tree.MemberReferenceTree;
import com.sun.source.tree.MemberSelectTree;
import com.sun.source.tree.MethodTree;
import com.sun.source.tree.NewClassTree;
import com.sun.source.tree.Tree;
import com.sun.source.tree.TypeParameterTree;
import com.sun.source.tree.VariableTree;
import com.sun.source.util.TreePath;
import com.sun.source.util.TreePathScanner;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.TreeMap;

import javax.lang.model.element.Element;
import javax.lang.model.element.ElementKind;
import javax.lang.model.element.ExecutableElement;
import javax.lang.model.element.PackageElement;
import javax.lang.model.element.TypeElement;
import javax.lang.model.type.TypeKind;
import javax.lang.model.type.TypeMirror;

/** Hover, go to definition and find references, all based on resolved elements instead of names. */
final class LangNav {
    private final LangSession s;
    private final LangTypes types;

    LangNav(LangSession s) {
        this.s = s;
        this.types = new LangTypes(s);
    }

    /** One occurrence of a name in the source together with what it means. */
    static final class Ref {
        LangSession.Unit unit;
        int start;
        int end;
        Element element;
        /** For new X(...): the constructor, while element is the class X. */
        Element constructor;
        /** The receiver type for tv.setText, used to show substituted generics. */
        TypeMirror site;
        boolean definition;
    }

    // ---------------------------------------------------------------- names of declarations

    static LangLexer.Tok variableName(LangSession s, LangSession.Unit u, VariableTree v) {
        return variableName(u.lexer(), v, s.start(u, v), s.end(u, v), v.getType() == null ? -1 : s.end(u, v.getType()),
                v.getInitializer() == null ? -1 : s.start(u, v.getInitializer()));
    }

    static LangLexer.Tok variableName(LangLexer lx, VariableTree v, int start, int end, int typeEnd, int initStart) {
        if (start < 0 || end < 0) return null;
        String name = v.getName().toString();
        int from = typeEnd > 0 && typeEnd < end ? typeEnd : start;
        int limit = initStart > from ? initStart : end;
        LangLexer.Tok best = null;
        for (int i = lx.firstFrom(from); i < lx.code.size(); i++) {
            LangLexer.Tok t = lx.code.get(i);
            if (t.start >= limit) break;
            // "int a, b" gives b the start of the whole statement, so the last fitting name is the right one
            if (t.type == LangLexer.IDENT && t.text.equals(name)) best = t;
        }
        return best;
    }

    static LangLexer.Tok methodName(LangLexer lx, MethodTree m, String className, int start, int end) {
        if (start < 0 || end < 0) return null;
        String name = m.getName().contentEquals("<init>") ? className : m.getName().toString();
        for (int i = lx.firstFrom(start); i + 1 < lx.code.size() && lx.code.get(i).start < end; i++) {
            LangLexer.Tok t = lx.code.get(i);
            if (t.type != LangLexer.IDENT || !t.text.equals(name)) continue;
            LangLexer.Tok next = lx.code.get(i + 1);
            if (next.is("(") || next.is("{")) return i > 0 && lx.code.get(i - 1).is("@") ? null : t;
        }
        return null;
    }

    static LangLexer.Tok className(LangLexer lx, ClassTree c, int start, int end) {
        if (start < 0 || c.getSimpleName().length() == 0) return null;
        for (int i = lx.firstFrom(start); i + 1 < lx.code.size() && lx.code.get(i).start < end; i++) {
            LangLexer.Tok t = lx.code.get(i);
            if (t.is("class") || t.is("interface") || t.is("enum") || t.is("record")) {
                LangLexer.Tok n = lx.code.get(i + 1);
                if (n.text.contentEquals(c.getSimpleName())) return n;
            }
        }
        return null;
    }

    // ---------------------------------------------------------------- collecting

    List<Ref> refs(LangSession.Unit u) {
        List<Ref> out = new ArrayList<>();
        if (u.tree == null) return out;
        new Collector(u, out).scan(u.tree, null);
        return out;
    }

    private final class Collector extends TreePathScanner<Void, Void> {
        private final LangSession.Unit u;
        private final List<Ref> out;

        Collector(LangSession.Unit u, List<Ref> out) {
            this.u = u;
            this.out = out;
        }

        private Ref add(LangLexer.Tok t, Element e, boolean definition) {
            return t == null ? null : add(t.start, t.end, e, definition);
        }

        private Ref add(int start, int end, Element e, boolean definition) {
            if (e == null || start < 0) return null;
            Ref r = new Ref();
            r.unit = u;
            r.start = start;
            r.end = end;
            r.element = e;
            r.definition = definition;
            out.add(r);
            return r;
        }

        /** Tree positions of generated code are fake, so the text has to match. */
        private boolean textAt(int start, CharSequence name) {
            return start >= 0 && start + name.length() <= u.text.length()
                    && u.text.regionMatches(start, name.toString(), 0, name.length())
                    && (start + name.length() == u.text.length() || !LangLexer.identPart(u.text.charAt(start + name.length())));
        }

        private boolean hidden(CharSequence name) {
            return LangLexer.KEYWORDS.contains(name.toString()) || name.length() == 0 || name.charAt(0) == '<';
        }

        private Element element() {
            return s.trees.getElement(getCurrentPath());
        }

        @Override
        public Void visitErroneous(ErroneousTree t, Void v) {
            return scan(t.getErrorTrees(), v);
        }

        @Override
        public Void visitIdentifier(IdentifierTree t, Void v) {
            int b = s.start(u, t);
            if (hidden(t.getName()) || !textAt(b, t.getName())) return null;
            Ref r = add(b, b + t.getName().length(), element(), false);
            if (r != null) constructor(r);
            return null;
        }

        private void constructor(Ref r) {
            TreePath p = getCurrentPath();
            TreePath up = p.getParentPath();
            if (up != null && up.getLeaf() instanceof com.sun.source.tree.ParameterizedTypeTree) {
                p = up;
                up = up.getParentPath();
            }
            if (up != null && up.getLeaf() instanceof NewClassTree && ((NewClassTree) up.getLeaf()).getIdentifier() == p.getLeaf()
                    && r.element instanceof TypeElement) {
                Element c = s.trees.getElement(up);
                if (c != null && c.getKind() == ElementKind.CONSTRUCTOR && c.getEnclosingElement() == r.element) r.constructor = c;
            }
        }

        @Override
        public Void visitMemberSelect(MemberSelectTree t, Void v) {
            int e = s.end(u, t);
            int b = e - t.getIdentifier().length();
            if (!hidden(t.getIdentifier()) && textAt(b, t.getIdentifier())) {
                Ref r = add(b, e, element(), false);
                if (r != null) {
                    r.site = s.trees.getTypeMirror(new TreePath(getCurrentPath(), t.getExpression()));
                    constructor(r);
                }
            }
            return super.visitMemberSelect(t, v);
        }

        @Override
        public Void visitMemberReference(MemberReferenceTree t, Void v) {
            int e = s.end(u, t);
            int b = e - t.getName().length();
            if (!hidden(t.getName()) && textAt(b, t.getName())) {
                Ref r = add(b, e, element(), false);
                if (r != null) r.site = s.trees.getTypeMirror(new TreePath(getCurrentPath(), t.getQualifierExpression()));
            }
            return super.visitMemberReference(t, v);
        }

        @Override
        public Void visitImport(ImportTree t, Void v) {
            if (t.isStatic() && t.getQualifiedIdentifier() instanceof MemberSelectTree) {
                MemberSelectTree q = (MemberSelectTree) t.getQualifiedIdentifier();
                TypeElement owner = s.elements.getTypeElement(LangSession.str(q.getExpression()));
                if (owner != null) {
                    int e = s.end(u, q);
                    int b = e - q.getIdentifier().length();
                    for (TypeElement h : types.hierarchy(owner)) {
                        for (Element m : h.getEnclosedElements()) {
                            if (m.getSimpleName().equals(q.getIdentifier()) && textAt(b, q.getIdentifier())) add(b, e, m, false);
                        }
                    }
                }
            }
            return super.visitImport(t, v);
        }

        @Override
        public Void visitVariable(VariableTree t, Void v) {
            add(variableName(s, u, t), element(), true);
            return super.visitVariable(t, v);
        }

        @Override
        public Void visitTypeParameter(TypeParameterTree t, Void v) {
            int b = s.start(u, t);
            if (textAt(b, t.getName())) add(b, b + t.getName().length(), element(), true);
            return super.visitTypeParameter(t, v);
        }

        @Override
        public Void visitMethod(MethodTree t, Void v) {
            Element e = element();
            if (e != null && s.elements.getOrigin(e) != javax.lang.model.util.Elements.Origin.EXPLICIT) return null;
            Tree c = getCurrentPath().getParentPath().getLeaf();
            String cn = c instanceof ClassTree ? ((ClassTree) c).getSimpleName().toString() : "";
            add(methodName(u.lexer(), t, cn, s.start(u, t), s.end(u, t)), e, true);
            return super.visitMethod(t, v);
        }

        @Override
        public Void visitClass(ClassTree t, Void v) {
            add(className(u.lexer(), t, s.start(u, t), s.end(u, t)), element(), true);
            return super.visitClass(t, v);
        }
    }

    private Ref at(LangSession.Unit u, int offset) {
        Ref touching = null;
        LangLexer.Tok w = u.lexer().wordAt(offset);
        if (w == null || w.type == LangLexer.KEYWORD) return null;
        for (Ref r : refs(u)) {
            if (r.start != w.start) continue;
            if (touching == null || r.definition) touching = r;
        }
        return touching;
    }

    // ---------------------------------------------------------------- requests

    Object hover(String path, int offset) {
        LangSession.Unit u = s.unit(path);
        if (u.lexer().inLiteral(offset)) return null;
        Ref r = at(u, offset);
        if (r == null) return null;
        Element e = r.constructor != null ? r.constructor : r.element;
        if (!(e instanceof PackageElement) && !(e instanceof ExecutableElement) && e.asType().getKind() == TypeKind.ERROR) {
            if (e instanceof TypeElement) return null;
        }
        return LangJson.obj("start", r.start, "end", r.end, "signature", types.signature(e, r.site), "kind", LangTypes.kind(e),
                "owner", types.owner(e));
    }

    Object definition(String path, int offset) {
        LangSession.Unit u = s.unit(path);
        if (u.lexer().inLiteral(offset)) return null;
        Ref r = at(u, offset);
        if (r == null) return null;
        Element cls = null;
        Element target = r.constructor != null ? r.constructor : r.element;
        if (r.constructor != null) cls = r.element;
        Ref fallback = null;
        for (LangSession.Unit x : s.units.values()) {
            for (Ref d : refs(x)) {
                if (!d.definition) continue;
                if (d.element.equals(target)) return LangJson.obj("path", x.path, "start", d.start, "end", d.end);
                if (cls != null && d.element.equals(cls)) fallback = d;
            }
        }
        if (fallback != null) return LangJson.obj("path", fallback.unit.path, "start", fallback.start, "end", fallback.end);
        if (target instanceof TypeElement && target.asType().getKind() == TypeKind.ERROR) return null;
        if (target instanceof PackageElement) return null;
        return LangJson.obj("external", true, "owner", types.owner(target), "signature", types.signature(target, r.site));
    }

    /** Constructors carry the name of their class, so renaming either one means renaming both. */
    private static Element canonical(Element e) {
        return e.getKind() == ElementKind.CONSTRUCTOR ? e.getEnclosingElement() : e;
    }

    Object references(String path, int offset) {
        LangSession.Unit u = s.unit(path);
        if (u.lexer().inLiteral(offset)) return null;
        Ref r = at(u, offset);
        if (r == null) return null;
        Element target = canonical(r.element);
        if (target instanceof PackageElement || target.asType().getKind() == TypeKind.ERROR) return null;
        String name = target.getSimpleName().toString();

        List<Ref> named = new ArrayList<>();
        for (LangSession.Unit x : s.units.values()) {
            for (Ref c : refs(x)) if (canonical(c.element).getSimpleName().contentEquals(name)) named.add(c);
        }
        Set<Element> same = new HashSet<>();
        same.add(target);
        if (target.getKind() == ElementKind.METHOD) {
            // grow the family until stable: siblings are linked through a common overridden method
            boolean grew = true;
            while (grew) {
                grew = false;
                for (Ref c : named) {
                    if (c.element.getKind() != ElementKind.METHOD) continue;
                    Set<ExecutableElement> o = types.overridden((ExecutableElement) c.element);
                    boolean linked = false;
                    for (Element x : o) linked |= same.contains(x);
                    if (linked) grew |= same.addAll(o);
                }
                grew |= same.addAll(types.overridden((ExecutableElement) target));
            }
        }
        TreeMap<String, Object> sorted = new TreeMap<>();
        Set<Element> defined = new HashSet<>();
        boolean generated = false;
        int unitIndex = 0;
        for (LangSession.Unit x : s.units.values()) {
            unitIndex++;
            for (Ref c : named) {
                Element e = canonical(c.element);
                if (c.unit != x || !same.contains(e)) continue;
                if (c.definition) {
                    defined.add(e);
                    generated |= x.generated();
                }
                String key = String.format("%06d%010d", unitIndex, c.start);
                boolean def = c.definition;
                if (sorted.containsKey(key)) def |= Boolean.TRUE.equals(LangServer.map(sorted.get(key)).get("isDefinition"));
                sorted.put(key, LangJson.obj("path", x.path, "start", c.start, "end", c.end, "isDefinition", def));
            }
        }
        // a method that overrides a library method must keep its name
        boolean canRename = !generated && defined.containsAll(same);
        return LangJson.obj("name", name, "kind", LangTypes.kind(target), "canRename", canRename, "items", new ArrayList<>(sorted.values()));
    }
}
