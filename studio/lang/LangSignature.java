import com.sun.source.tree.ExpressionTree;
import com.sun.source.tree.MethodInvocationTree;
import com.sun.source.tree.NewClassTree;
import com.sun.source.tree.Tree;
import com.sun.source.util.TreePath;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import javax.lang.model.element.Element;
import javax.lang.model.element.ExecutableElement;
import javax.lang.model.type.TypeKind;
import javax.lang.model.type.TypeMirror;

/** Parameter hints for the call around the caret. */
final class LangSignature {
    private final LangClasspath cp;
    private final Map<String, String> files;
    private final String path;
    private final int offset;

    LangSignature(LangClasspath cp, Map<String, String> files, String path, int offset) {
        this.cp = cp;
        this.files = files;
        this.path = path;
        this.offset = offset;
    }

    Object run() throws IOException {
        String text = files.get(path);
        if (text == null) throw new IllegalArgumentException("No such file in request: " + path);
        LangLexer lx = new LangLexer(text);
        if (inComment(lx)) return null;
        int[] open = openCall(lx);
        if (open == null) return null;
        int paren = lx.code.get(open[0]).start;
        int argument = open[1];

        // complete the argument at the caret so that the call parses
        int from = offset;
        int to = offset;
        int prev = lx.lastBefore(offset);
        boolean literal = lx.inLiteral(offset);
        while (!literal && from > 0 && LangLexer.identPart(text.charAt(from - 1))) from--;
        while (!literal && to < text.length() && LangLexer.identPart(text.charAt(to))) to++;
        LangLexer.Tok p = prev >= 0 ? lx.code.get(prev) : null;
        String repaired = text;
        if (!literal) {
            String word = text.substring(from, to);
            boolean needsOperand = p != null && p.type == LangLexer.OP && !p.is(")") && !p.is("]") && !p.is("}");
            if (word.isEmpty()) {
                int next = lx.firstFrom(offset);
                boolean closes = next < lx.code.size() && lx.code.get(next).is(")");
                if (closes && p != null && p.is("(")) word = "";
                else word = needsOperand ? LangScope.DUMMY : "";
            }
            repaired = LangScope.repair(lx, from, to, word, false);
        } else {
            LangLexer.Tok lit = null;
            for (LangLexer.Tok t : lx.all) if (t.start < offset && t.end >= offset) lit = t;
            int end = lit == null ? offset : lit.end;
            String fix = lit != null && (lit.text.length() < 2 || !lit.text.endsWith(lit.text.substring(0, 1))) ? lit.text.substring(0, 1) : "";
            repaired = LangScope.repair(lx, end, end, fix, false);
        }
        LangScope scope = new LangScope(cp, files, path, repaired, offset);
        TreePath call = find(scope, paren);
        if (call == null) return null;
        LangScope.Call c = scope.call(call);
        if (c.methods.isEmpty()) return null;

        List<Object> overloads = new ArrayList<>();
        for (ExecutableElement m : c.methods) {
            overloads.add(LangJson.obj("label", scope.types.signature(m, c.site, true), "params", scope.types.parameters(m, c.site, true)));
        }
        return LangJson.obj("active", active(scope, call, c, argument), "param", argument, "overloads", overloads);
    }

    private boolean inComment(LangLexer lx) {
        for (LangLexer.Tok t : lx.all) if (t.comment() && t.start < offset && offset < t.end) return true;
        return false;
    }

    /** {index of "(" in the token list, argument index} of the innermost call around the caret. */
    private int[] openCall(LangLexer lx) {
        List<LangLexer.Tok> code = lx.code;
        int depth = 0;
        int commas = 0;
        for (int i = lx.firstFrom(offset) - 1; i >= 0; i--) {
            LangLexer.Tok t = code.get(i);
            if (t.end > offset && t.type == LangLexer.OP) continue;
            if (t.is(")") || t.is("]") || t.is("}")) {
                depth++;
            } else if (t.is(";") && depth == 0) {
                return null;
            } else if (t.is(">") && depth == 0) {
                i = skipTypeArguments(code, i);
            } else if (t.is("(") || t.is("[") || t.is("{")) {
                if (depth > 0) {
                    depth--;
                } else if (t.is("(")) {
                    LangLexer.Tok b = i > 0 ? code.get(i - 1) : null;
                    if (b != null && (b.type == LangLexer.IDENT || b.is(">") || b.is("this") || b.is("super"))) return new int[] {i, commas};
                    if (b != null && b.type == LangLexer.KEYWORD) return null;
                    commas = 0; // plain parentheses inside an argument
                } else if (t.is("{")) {
                    return null;
                } else {
                    commas = 0;
                }
            } else if (t.is(",") && depth == 0) {
                commas++;
            }
        }
        return null;
    }

    /** For the ">" of Map&lt;String, Integer> returns the index of its "<", otherwise i. */
    private static int skipTypeArguments(List<LangLexer.Tok> code, int i) {
        int depth = 0;
        for (int k = i; k >= 0; k--) {
            LangLexer.Tok t = code.get(k);
            if (t.is(">")) depth++;
            else if (t.is("<")) {
                if (--depth == 0) return k;
            } else if (!(t.type == LangLexer.IDENT || t.is(",") || t.is(".") || t.is("?") || t.is("extends") || t.is("super")
                    || t.is("[") || t.is("]") || t.is("&"))) {
                return i;
            }
        }
        return i;
    }

    private static TreePath find(LangScope scope, int paren) {
        TreePath[] best = {null};
        new com.sun.source.util.TreePathScanner<Void, Void>() {
            private void visit(Tree callee, int from) {
                LangLexer lx = scope.unit.lexer();
                for (int i = lx.firstFrom(from); i < lx.code.size(); i++) {
                    LangLexer.Tok t = lx.code.get(i);
                    if (t.start > paren) return;
                    if (t.start == paren) best[0] = getCurrentPath();
                    if (t.is("(")) return;
                }
            }

            @Override
            public Void visitErroneous(com.sun.source.tree.ErroneousTree t, Void v) {
                return scan(t.getErrorTrees(), v);
            }

            @Override
            public Void visitMethodInvocation(MethodInvocationTree t, Void v) {
                visit(t, scope.s.end(scope.unit, t.getMethodSelect()));
                return super.visitMethodInvocation(t, v);
            }

            @Override
            public Void visitNewClass(NewClassTree t, Void v) {
                visit(t, scope.s.end(scope.unit, t.getIdentifier()));
                return super.visitNewClass(t, v);
            }
        }.scan(scope.unit.tree, null);
        return best[0];
    }

    private int active(LangScope scope, TreePath path, LangScope.Call c, int argument) {
        boolean dummy = false;
        for (ExpressionTree a : c.arguments) dummy |= a.toString().contains(LangScope.DUMMY);
        int count = c.arguments.size();
        if (!dummy && count > argument) {
            Element e = scope.s.trees.getElement(path);
            int i = c.methods.indexOf(e);
            if (i >= 0) return i;
        }
        int best = 0;
        int bestScore = Integer.MIN_VALUE;
        for (int i = 0; i < c.methods.size(); i++) {
            ExecutableElement m = c.methods.get(i);
            int n = m.getParameters().size();
            int score = n == count ? 2 : 0;
            if (n < Math.max(count, argument + 1) && !m.isVarArgs() && !(n == 0 && count == 0)) score -= 100;
            if (n == 0 && count == 0 && c.methods.size() > 1) score -= 1; // inside "(" something is about to be typed
            for (int k = 0; k < count; k++) {
                if (c.arguments.get(k).toString().contains(LangScope.DUMMY)) continue;
                TypeMirror have = scope.s.trees.getTypeMirror(new TreePath(path, c.arguments.get(k)));
                TypeMirror want = scope.parameterType(c, m, k);
                if (have == null || want == null || have.getKind() == TypeKind.ERROR || have.getKind() == TypeKind.OTHER
                        || have.getKind() == TypeKind.EXECUTABLE || have.getKind() == TypeKind.NONE) continue;
                try {
                    TypeMirror target = scope.s.types.erasure(want);
                    if (scope.s.types.isSameType(have, want)) score += 4;
                    else if (scope.s.types.isAssignable(have, target)) score += 3;
                    else score -= 50;
                } catch (IllegalArgumentException e) {
                    // not comparable
                }
            }
            if (score > bestScore) {
                bestScore = score;
                best = i;
            }
        }
        return best;
    }
}
