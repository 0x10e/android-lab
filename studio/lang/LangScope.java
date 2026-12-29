import com.sun.source.tree.AssignmentTree;
import com.sun.source.tree.BlockTree;
import com.sun.source.tree.CaseTree;
import com.sun.source.tree.CatchTree;
import com.sun.source.tree.ClassTree;
import com.sun.source.tree.EnhancedForLoopTree;
import com.sun.source.tree.ErroneousTree;
import com.sun.source.tree.ExpressionTree;
import com.sun.source.tree.ForLoopTree;
import com.sun.source.tree.IdentifierTree;
import com.sun.source.tree.LambdaExpressionTree;
import com.sun.source.tree.MemberReferenceTree;
import com.sun.source.tree.MemberSelectTree;
import com.sun.source.tree.MethodInvocationTree;
import com.sun.source.tree.MethodTree;
import com.sun.source.tree.NewClassTree;
import com.sun.source.tree.ParenthesizedTree;
import com.sun.source.tree.ReturnTree;
import com.sun.source.tree.Tree;
import com.sun.source.tree.TryTree;
import com.sun.source.tree.VariableTree;
import com.sun.source.util.TreePath;
import com.sun.source.util.TreePathScanner;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import javax.lang.model.element.Element;
import javax.lang.model.element.ElementKind;
import javax.lang.model.element.ExecutableElement;
import javax.lang.model.element.Modifier;
import javax.lang.model.element.PackageElement;
import javax.lang.model.element.TypeElement;
import javax.lang.model.type.ExecutableType;
import javax.lang.model.type.TypeKind;
import javax.lang.model.type.TypeMirror;

/** What is visible at the caret, in a copy of the project whose statement at the caret was made parsable. */
final class LangScope {
    /** Stands for the identifier being typed. */
    static final String DUMMY = "lab_caret_";

    final LangSession s;
    final LangTypes types;
    final LangSession.Unit unit;
    final int caret;
    /** Innermost tree at the caret; its leaf is the dummy identifier when that could be placed. */
    TreePath path;
    /** Enclosing classes, innermost first. */
    final List<TypeElement> classes = new ArrayList<>();
    /** For each entry of classes: only static members are reachable. */
    final List<Boolean> statics = new ArrayList<>();
    final Set<Element> locals = new LinkedHashSet<>();

    LangScope(LangClasspath cp, Map<String, String> files, String path, String repaired, int from) throws IOException {
        Map<String, String> copy = new java.util.LinkedHashMap<>(files);
        copy.put(path, repaired);
        s = new LangSession(cp, copy);
        types = new LangTypes(s);
        unit = s.unit(path);
        caret = from;
        locate();
        collect();
    }

    // ---------------------------------------------------------------- repairing the text

    /**
     * Replaces [from, to) with the dummy identifier plus whatever makes the statement complete. All plausible endings
     * are parsed and the one with the fewest syntax errors wins; the order decides ties.
     */
    static String repair(LangLexer lx, int from, int to, String dummy, boolean calls) throws IOException {
        String text = lx.src;
        String close = closers(lx, from);
        String head = text.substring(0, from) + dummy;
        String tail = text.substring(to);
        int i = to;
        while (i < text.length() && (text.charAt(i) == ' ' || text.charAt(i) == '\t')) i++;
        boolean last = i >= text.length() || text.charAt(i) == '\n' || text.charAt(i) == '\r' || text.charAt(i) == '}';
        List<String> open = new ArrayList<>(Arrays.asList("", "()", ";", "();"));
        List<String> done = new ArrayList<>(Arrays.asList("()" + close + ";", close + ";", "()" + close + " {}", close + " {}"));
        List<String> endings = new ArrayList<>();
        endings.addAll(last ? done : open);
        endings.addAll(last ? open : done);
        endings.addAll(Arrays.asList(" " + dummy + "x" + close + ";", " " + dummy + "x", "() {}", " : null" + close + ";", ":", close));
        String best = null;
        int bestErrors = Integer.MAX_VALUE;
        if (!calls) endings.removeIf(e -> e.startsWith("()"));
        for (String e : new LinkedHashSet<>(endings)) {
            String candidate = head + e + tail;
            int errors = LangSession.parse(candidate, true).errors.size();
            if (errors < bestErrors) {
                best = candidate;
                bestErrors = errors;
                if (errors == 0) break;
            }
        }
        return best;
    }

    /** The brackets that are still open in the statement before offset, in closing order. */
    static String closers(LangLexer lx, int offset) {
        StringBuilder open = new StringBuilder();
        List<LangLexer.Tok> code = lx.code;
        for (int i = 0; i < code.size() && code.get(i).start < offset; i++) {
            LangLexer.Tok t = code.get(i);
            if (t.type != LangLexer.OP || t.text.length() != 1) continue;
            char c = t.text.charAt(0);
            int n = open.length();
            switch (c) {
                case '(': open.append(i > 0 && code.get(i - 1).is("for") ? 'f' : '('); break;
                case '[': case '{': open.append(c); break;
                case ')':
                    if (n > 0 && (open.charAt(n - 1) == '(' || open.charAt(n - 1) == 'f')) open.setLength(n - 1);
                    break;
                case ']':
                    if (n > 0 && open.charAt(n - 1) == '[') open.setLength(n - 1);
                    break;
                case '}':
                    int b = open.lastIndexOf("{");
                    open.setLength(Math.max(b, 0));
                    break;
                case ';':
                    while (open.length() > 0 && (open.charAt(open.length() - 1) == '(' || open.charAt(open.length() - 1) == '[')) {
                        open.setLength(open.length() - 1);
                    }
                    break;
                default:
            }
        }
        StringBuilder close = new StringBuilder();
        for (int i = open.length() - 1; i >= 0 && open.charAt(i) != '{'; i--) close.append(open.charAt(i) == '[' ? ']' : ')');
        return close.toString();
    }

    // ---------------------------------------------------------------- where are we

    private void locate() {
        if (unit.tree == null) return;
        TreePath[] exact = {null};
        TreePath[] inner = {new TreePath(unit.tree)};
        new TreePathScanner<Void, Void>() {
            private boolean named(CharSequence n) {
                return DUMMY.contentEquals(n);
            }

            @Override
            public Void scan(Tree t, Void v) {
                if (t == null) return null;
                Void r = super.scan(t, v);
                return r;
            }

            private void visit(CharSequence name) {
                Tree t = getCurrentPath().getLeaf();
                if (named(name) && exact[0] == null) exact[0] = getCurrentPath();
                int b = s.start(unit, t);
                int e = s.end(unit, t);
                if (b >= 0 && b <= caret && caret <= e && depth(getCurrentPath()) >= depth(inner[0])) inner[0] = getCurrentPath();
            }

            @Override
            public Void visitErroneous(ErroneousTree t, Void v) {
                return scan(t.getErrorTrees(), v);
            }

            @Override
            public Void visitIdentifier(IdentifierTree t, Void v) {
                visit(t.getName());
                return super.visitIdentifier(t, v);
            }

            @Override
            public Void visitMemberSelect(MemberSelectTree t, Void v) {
                visit(t.getIdentifier());
                return super.visitMemberSelect(t, v);
            }

            @Override
            public Void visitMemberReference(MemberReferenceTree t, Void v) {
                visit(t.getName());
                return super.visitMemberReference(t, v);
            }

            @Override
            public Void visitVariable(VariableTree t, Void v) {
                visit(t.getName());
                return super.visitVariable(t, v);
            }

            @Override
            public Void visitMethod(MethodTree t, Void v) {
                visit(t.getName());
                return super.visitMethod(t, v);
            }

            @Override
            public Void visitClass(ClassTree t, Void v) {
                visit(t.getSimpleName());
                return super.visitClass(t, v);
            }

            @Override
            public Void visitBlock(BlockTree t, Void v) {
                visit("");
                return super.visitBlock(t, v);
            }

            @Override
            public Void visitLambdaExpression(LambdaExpressionTree t, Void v) {
                visit("");
                return super.visitLambdaExpression(t, v);
            }

            @Override
            public Void visitMethodInvocation(MethodInvocationTree t, Void v) {
                visit("");
                return super.visitMethodInvocation(t, v);
            }

            @Override
            public Void visitNewClass(NewClassTree t, Void v) {
                visit("");
                return super.visitNewClass(t, v);
            }
        }.scan(unit.tree, null);
        path = exact[0] != null ? exact[0] : inner[0];
    }

    private static int depth(TreePath p) {
        int n = 0;
        for (TreePath q = p; q != null; q = q.getParentPath()) n++;
        return n;
    }

    boolean exact() {
        if (path == null) return false;
        Tree t = path.getLeaf();
        return t instanceof IdentifierTree && ((IdentifierTree) t).getName().contentEquals(DUMMY)
                || t instanceof MemberSelectTree && ((MemberSelectTree) t).getIdentifier().contentEquals(DUMMY)
                || t instanceof MemberReferenceTree && ((MemberReferenceTree) t).getName().contentEquals(DUMMY)
                || t instanceof VariableTree && ((VariableTree) t).getName().contentEquals(DUMMY)
                || t instanceof MethodTree && ((MethodTree) t).getName().contentEquals(DUMMY)
                || t instanceof ClassTree && ((ClassTree) t).getSimpleName().contentEquals(DUMMY);
    }

    /** True when the caret is where a member of a class is declared: at its type, or at its name. */
    boolean atClassLevel() {
        if (path == null) return false;
        Tree child = path.getLeaf();
        if (child instanceof ClassTree && !exact()) return true;
        if ((child instanceof MethodTree || child instanceof VariableTree) && exact()) {
            return path.getParentPath().getLeaf() instanceof ClassTree;
        }
        for (TreePath p = path.getParentPath(); p != null; p = p.getParentPath()) {
            Tree t = p.getLeaf();
            if (t instanceof VariableTree) {
                return ((VariableTree) t).getType() == child && p.getParentPath().getLeaf() instanceof ClassTree;
            }
            if (t instanceof MethodTree) return ((MethodTree) t).getReturnType() == child;
            if (t instanceof ClassTree) return child instanceof ErroneousTree;
            if (t instanceof BlockTree) return false;
            child = t;
        }
        return false;
    }

    private void local(TreePath parent, Tree t) {
        if (!(t instanceof VariableTree) && !(t instanceof ClassTree)) return;
        if (t instanceof VariableTree && ((VariableTree) t).getName().toString().startsWith(DUMMY)) return;
        int b = s.start(unit, t);
        if (b < 0 || b >= caret) return;
        Element e = s.trees.getElement(new TreePath(parent, t));
        if (e != null && !e.getSimpleName().toString().startsWith("<")) locals.add(e);
    }

    private void collect() {
        boolean stat = false;
        Tree child = null;
        for (TreePath p = path; p != null; p = p.getParentPath()) {
            Tree t = p.getLeaf();
            if (t instanceof BlockTree) {
                List<Tree> l = new ArrayList<>(((BlockTree) t).getStatements());
                for (int i = l.size() - 1; i >= 0; i--) if (l.get(i) != child) local(p, l.get(i));
                if (((BlockTree) t).isStatic()) stat = true;
            } else if (t instanceof CaseTree) {
                if (((CaseTree) t).getStatements() != null) for (Tree x : ((CaseTree) t).getStatements()) if (x != child) local(p, x);
            } else if (t instanceof ForLoopTree) {
                for (Tree x : ((ForLoopTree) t).getInitializer()) if (x != child) local(p, x);
            } else if (t instanceof EnhancedForLoopTree) {
                if (child != ((EnhancedForLoopTree) t).getExpression()) local(p, ((EnhancedForLoopTree) t).getVariable());
            } else if (t instanceof LambdaExpressionTree) {
                for (Tree x : ((LambdaExpressionTree) t).getParameters()) local(p, x);
            } else if (t instanceof MethodTree) {
                for (Tree x : ((MethodTree) t).getParameters()) if (x != child) local(p, x);
                if (((MethodTree) t).getModifiers().getFlags().contains(Modifier.STATIC)) stat = true;
            } else if (t instanceof TryTree) {
                for (Tree x : ((TryTree) t).getResources()) if (x != child) local(p, x);
            } else if (t instanceof CatchTree) {
                local(p, ((CatchTree) t).getParameter());
            } else if (t instanceof VariableTree && p.getParentPath() != null && p.getParentPath().getLeaf() instanceof ClassTree) {
                if (((VariableTree) t).getModifiers().getFlags().contains(Modifier.STATIC)) stat = true;
            } else if (t instanceof ClassTree && !((ClassTree) t).getSimpleName().contentEquals(DUMMY)) {
                Element e = s.trees.getElement(p);
                if (e instanceof TypeElement) {
                    classes.add((TypeElement) e);
                    statics.add(stat);
                    stat = stat || e.getModifiers().contains(Modifier.STATIC);
                }
            }
            child = t;
        }
    }

    TypeElement enclosing() {
        return classes.isEmpty() ? null : classes.get(0);
    }

    PackageElement pkg() {
        if (!classes.isEmpty()) return types.packageOf(classes.get(0));
        ExpressionTree n = unit.tree == null ? null : unit.tree.getPackageName();
        return s.elements.getPackageElement(LangSession.str(n));
    }

    // ---------------------------------------------------------------- calls

    static final class Call {
        final List<ExecutableElement> methods = new ArrayList<>();
        TypeMirror site;
        List<? extends ExpressionTree> arguments = List.of();
    }

    /** All overloads a call could mean, most derived class first. */
    Call call(TreePath p) {
        Call c = new Call();
        if (p.getLeaf() instanceof NewClassTree) {
            NewClassTree n = (NewClassTree) p.getLeaf();
            c.arguments = n.getArguments();
            c.site = s.trees.getTypeMirror(new TreePath(p, n.getIdentifier()));
            TypeElement t = types.element(c.site);
            if (t != null) constructors(t, c);
            return c;
        }
        MethodInvocationTree m = (MethodInvocationTree) p.getLeaf();
        c.arguments = m.getArguments();
        ExpressionTree sel = m.getMethodSelect();
        TreePath sp = new TreePath(p, sel);
        if (sel instanceof MemberSelectTree) {
            MemberSelectTree ms = (MemberSelectTree) sel;
            c.site = s.trees.getTypeMirror(new TreePath(sp, ms.getExpression()));
            if (c.site != null && c.site.getKind() == TypeKind.TYPEVAR) c.site = ((javax.lang.model.type.TypeVariable) c.site).getUpperBound();
            TypeElement t = types.element(c.site);
            if (t != null) named(t, ms.getIdentifier().toString(), c);
        } else if (sel instanceof IdentifierTree) {
            String name = ((IdentifierTree) sel).getName().toString();
            if (name.equals("this") || name.equals("super")) {
                TypeElement t = enclosing();
                if (t != null && name.equals("super")) {
                    c.site = t.getSuperclass();
                    t = types.element(c.site);
                }
                if (t != null) constructors(t, c);
                return c;
            }
            for (TypeElement t : classes) {
                named(t, name, c);
                if (!c.methods.isEmpty()) {
                    c.site = t.asType();
                    break;
                }
            }
        }
        return c;
    }

    private void constructors(TypeElement t, Call c) {
        for (Element e : t.getEnclosedElements()) {
            if (e.getKind() == ElementKind.CONSTRUCTOR && types.accessible(e, enclosing(), pkg())) c.methods.add((ExecutableElement) e);
        }
    }

    private void named(TypeElement t, String name, Call c) {
        Set<String> seen = new LinkedHashSet<>();
        for (TypeElement h : types.hierarchy(t)) {
            for (Element e : h.getEnclosedElements()) {
                if (e.getKind() != ElementKind.METHOD || !e.getSimpleName().contentEquals(name) || !types.accessible(e, enclosing(), pkg())) continue;
                if (seen.add(types.parameters((ExecutableElement) e, t.asType(), false).toString())) c.methods.add((ExecutableElement) e);
            }
        }
    }

    TypeMirror parameterType(Call c, ExecutableElement m, int index) {
        TypeMirror mt = types.memberType(c.site, m);
        if (!(mt instanceof ExecutableType)) return null;
        List<? extends TypeMirror> l = ((ExecutableType) mt).getParameterTypes();
        if (m.isVarArgs() && index >= l.size() - 1) {
            TypeMirror a = l.get(l.size() - 1);
            return a.getKind() == TypeKind.ARRAY ? ((javax.lang.model.type.ArrayType) a).getComponentType() : a;
        }
        return index < l.size() ? l.get(index) : null;
    }

    /** Types the expression at the caret should have; empty when nothing is known. */
    List<TypeMirror> expected() {
        List<TypeMirror> out = new ArrayList<>();
        if (path == null) return out;
        Tree child = path.getLeaf();
        TreePath p = path.getParentPath();
        // step over the call or constructor made up around the dummy
        while (p != null && (p.getLeaf() instanceof ParenthesizedTree || p.getLeaf() instanceof ErroneousTree
                || p.getLeaf() instanceof MethodInvocationTree && ((MethodInvocationTree) p.getLeaf()).getMethodSelect() == child
                || p.getLeaf() instanceof MemberSelectTree
                || p.getLeaf() instanceof NewClassTree && ((NewClassTree) p.getLeaf()).getIdentifier() == child)) {
            child = p.getLeaf();
            p = p.getParentPath();
        }
        if (p == null) return out;
        Tree t = p.getLeaf();
        if (t instanceof VariableTree && ((VariableTree) t).getInitializer() == child) {
            out.add(s.trees.getTypeMirror(new TreePath(p, ((VariableTree) t).getType())));
        } else if (t instanceof AssignmentTree && ((AssignmentTree) t).getExpression() == child) {
            out.add(s.trees.getTypeMirror(new TreePath(p, ((AssignmentTree) t).getVariable())));
        } else if (t instanceof ReturnTree) {
            for (TreePath q = p; q != null; q = q.getParentPath()) {
                if (q.getLeaf() instanceof LambdaExpressionTree) break;
                if (q.getLeaf() instanceof MethodTree) {
                    Element m = s.trees.getElement(q);
                    if (m instanceof ExecutableElement) out.add(((ExecutableElement) m).getReturnType());
                    break;
                }
            }
        } else if (t instanceof MethodInvocationTree || t instanceof NewClassTree) {
            Call c = call(p);
            int i = c.arguments.indexOf(child);
            if (i >= 0) {
                for (ExecutableElement m : c.methods) {
                    if (m.getParameters().size() < c.arguments.size() && !m.isVarArgs()) continue;
                    TypeMirror pt = parameterType(c, m, i);
                    if (pt != null) out.add(pt);
                }
            }
        }
        out.removeIf(x -> x == null || x.getKind() == TypeKind.ERROR || x.getKind() == TypeKind.VOID || x.getKind() == TypeKind.NONE);
        return out;
    }
}
