import com.sun.source.tree.ClassTree;
import com.sun.source.tree.MethodTree;
import com.sun.source.tree.ModifiersTree;
import com.sun.source.tree.Tree;
import com.sun.source.tree.VariableTree;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

import javax.lang.model.element.Modifier;

/** Structure of one file from the parse tree alone. */
final class LangOutline {
    private final LangSession.Parsed p;
    private final LangLexer lx;

    private LangOutline(LangSession.Parsed p, LangLexer lx) {
        this.p = p;
        this.lx = lx;
    }

    static List<Object> outline(String text) throws IOException {
        LangSession.Parsed p = LangSession.parse(text, false);
        LangOutline o = new LangOutline(p, new LangLexer(text));
        List<Object> out = new ArrayList<>();
        for (ClassTree c : LangSession.topLevel(p.tree)) o.type(c, out);
        return out;
    }

    private void type(ClassTree c, List<Object> out) {
        int start = p.start(c);
        int end = p.end(c);
        LangLexer.Tok n = LangNav.className(lx, c, start, end);
        if (n == null) return;
        String kind = c.getKind() == Tree.Kind.INTERFACE || c.getKind() == Tree.Kind.ANNOTATION_TYPE ? "interface"
                : c.getKind() == Tree.Kind.ENUM ? "enum" : "class";
        StringBuilder detail = new StringBuilder();
        if (c.getExtendsClause() != null) detail.append("extends ").append(LangSession.str(c.getExtendsClause()));
        if (!c.getImplementsClause().isEmpty()) {
            detail.append(detail.length() > 0 ? " " : "").append(kind.equals("interface") ? "extends " : "implements ").append(join(c.getImplementsClause()));
        }
        List<Object> children = new ArrayList<>();
        for (Tree m : c.getMembers()) {
            if (m instanceof ClassTree) type((ClassTree) m, children);
            else if (m instanceof MethodTree) method((MethodTree) m, c.getSimpleName().toString(), children);
            else if (m instanceof VariableTree) field((VariableTree) m, children);
        }
        out.add(item(n, kind, detail.toString(), start, end, c.getModifiers(), children));
    }

    private void method(MethodTree m, String cls, List<Object> out) {
        int start = p.start(m);
        int end = p.end(m);
        LangLexer.Tok n = LangNav.methodName(lx, m, cls, start, end);
        if (n == null) return;
        boolean ctor = m.getReturnType() == null;
        String detail = "(" + join(m.getParameters()) + ")" + (ctor ? "" : ": " + LangSession.str(m.getReturnType()));
        out.add(item(n, ctor ? "constructor" : "method", detail, start, end, m.getModifiers(), new ArrayList<>()));
    }

    private void field(VariableTree v, List<Object> out) {
        int start = p.start(v);
        int end = p.end(v);
        LangLexer.Tok n = LangNav.variableName(lx, v, start, end, v.getType() == null ? -1 : p.end(v.getType()),
                v.getInitializer() == null ? -1 : p.start(v.getInitializer()));
        if (n == null) return;
        out.add(item(n, "field", LangSession.str(v.getType()), start, end, v.getModifiers(), new ArrayList<>()));
    }

    private static String join(List<? extends Tree> l) {
        StringBuilder sb = new StringBuilder();
        for (Tree t : l) {
            if (t.toString().contains("<error>")) continue; // half-typed parameter
            String s = LangSession.str(t);
            if (t instanceof VariableTree) {
                String type = LangSession.str(((VariableTree) t).getType());
                if (s.contains("...") && type.endsWith("[]")) type = type.substring(0, type.length() - 2) + "...";
                s = type + " " + ((VariableTree) t).getName();
            }
            sb.append(sb.length() > 0 ? ", " : "").append(s);
        }
        return sb.toString();
    }

    private static Object item(LangLexer.Tok n, String kind, String detail, int start, int end, ModifiersTree mods, List<Object> children) {
        List<String> m = new ArrayList<>();
        for (Modifier x : mods.getFlags()) m.add(x.toString());
        return LangJson.obj("name", n.text, "kind", kind, "detail", detail, "start", start, "end", Math.max(end, n.end),
                "nameStart", n.start, "nameEnd", n.end, "modifiers", m, "children", children);
    }
}
