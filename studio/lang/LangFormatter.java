import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Java formatter. It walks the token stream with a small statement grammar, decides about line breaks, indentation and
 * spaces, and never touches the tokens themselves. The input has to parse; anything else is returned unchanged.
 */
final class LangFormatter {
    private static final int BREAK = 1, KEEP = 0, JOIN = -1;
    private static final Set<String> SPACE_BEFORE_PAREN = new HashSet<>(Arrays.asList((
            "if for while switch catch synchronized try return assert case throw else do instanceof extends implements throws new default").split(" ")));

    private static final class T {
        int type;
        int start;
        int end;
        String text;
        /** Comments between the previous token and this one. */
        List<LangLexer.Tok> comments = List.of();
        boolean unary;
        boolean genericOpen;
        boolean genericClose;
        /** Closing bracket of explicit type arguments: Foo.&lt;T>bar(). */
        boolean callArguments;
        boolean cast;
        boolean wildcard;
        /** ':' of a label or case. */
        boolean label;
        /** '{' and '}' of an array initializer. */
        boolean array;
        int match = -1;

        boolean is(String s) {
            return text.equals(s) && type != LangLexer.STRING && type != LangLexer.CHAR;
        }
    }

    private final String src;
    private final List<T> t = new ArrayList<>();
    private List<LangLexer.Tok> tail = new ArrayList<>();
    private final StringBuilder out = new StringBuilder();
    private int p;
    private int lineIndent;
    private int lastEnd;
    private boolean lastWasLineComment;
    private boolean started;

    private LangFormatter(String src) {
        this.src = src;
        prepare();
    }

    static String format(String text) throws IOException {
        if (text == null || text.trim().isEmpty()) return text == null ? "" : text;
        boolean statements = false;
        if (!LangSession.parse(text, false).errors.isEmpty()) {
            // a loose list of statements (quick code mode) is fine as well
            if (!new LangLexer(text).balanced() || !LangSession.parse("class X { void m() {\n" + text + "\n} }", false).errors.isEmpty()) return text;
            statements = true;
        }
        String result;
        try {
            LangFormatter f = new LangFormatter(text);
            f.run(statements);
            result = f.out.toString();
        } catch (RuntimeException e) {
            return text;
        }
        if (text.contains("\r\n")) result = result.replace("\r\n", "\n").replace("\n", "\r\n");
        return sameTokens(text, result) ? result : text;
    }

    /** The safety net: same tokens and comments in the same order, ignoring only whitespace between them. */
    static boolean sameTokens(String a, String b) {
        List<LangLexer.Tok> x = new LangLexer(a).all;
        List<LangLexer.Tok> y = new LangLexer(b).all;
        if (x.size() != y.size()) return false;
        for (int i = 0; i < x.size(); i++) {
            LangLexer.Tok p = x.get(i);
            LangLexer.Tok q = y.get(i);
            if (p.type != q.type) return false;
            if (p.comment()) {
                if (!p.text.replaceAll("\\s+", "").equals(q.text.replaceAll("\\s+", ""))) return false;
            } else if (!p.text.replace("\r\n", "\n").equals(q.text.replace("\r\n", "\n"))) {
                return false;
            }
            // ">" is scanned one by one, so shifts must stay together
            if (p.is(">") && i + 1 < x.size() && (x.get(i + 1).text.startsWith(">"))
                    && (p.end == x.get(i + 1).start) && q.end != y.get(i + 1).start) return false;
        }
        return true;
    }

    // ---------------------------------------------------------------- token preparation

    private void prepare() {
        List<LangLexer.Tok> pending = new ArrayList<>();
        for (LangLexer.Tok k : new LangLexer(src).all) {
            if (k.comment()) {
                pending.add(k);
                continue;
            }
            T x = new T();
            x.type = k.type;
            x.start = k.start;
            x.end = k.end;
            x.text = k.text;
            if (!pending.isEmpty()) {
                x.comments = pending;
                pending = new ArrayList<>();
            }
            t.add(x);
        }
        tail = pending;
        generics();
        mergeShifts();
        List<Integer> open = new ArrayList<>();
        for (int i = 0; i < t.size(); i++) {
            T x = t.get(i);
            if (x.type != LangLexer.OP) continue;
            if (x.is("(") || x.is("[") || x.is("{")) {
                open.add(i);
            } else if ((x.is(")") || x.is("]") || x.is("}")) && !open.isEmpty()) {
                int o = open.remove(open.size() - 1);
                x.match = o;
                t.get(o).match = i;
            }
        }
        for (int i = 0; i < t.size(); i++) {
            T x = t.get(i);
            if (x.is(")")) x.cast = isCast(i);
            if (x.is("+") || x.is("-") || x.is("!") || x.is("~") || x.is("++") || x.is("--")) x.unary = isPrefix(i);
        }
    }

    private void generics() {
        for (int i = 0; i < t.size(); i++) {
            if (!t.get(i).is("<") || t.get(i).genericOpen) continue;
            T prev = i > 0 ? t.get(i - 1) : null;
            boolean typeLike = prev == null || prev.is(".") || prev.is("::") || prev.is("new") || LangLexer.MODIFIERS.contains(prev.text)
                    || prev.is("}") || prev.is(";") || prev.is("{") || prev.is(")")
                    || prev.type == LangLexer.IDENT && Character.isUpperCase(prev.text.charAt(0));
            if (!typeLike) continue;
            int depth = 0;
            int k = i;
            for (; k < t.size(); k++) {
                T x = t.get(k);
                if (x.is("<")) depth++;
                else if (x.is(">")) {
                    if (--depth == 0) break;
                } else if (!(x.type == LangLexer.IDENT || LangLexer.PRIMITIVES.contains(x.text) || x.is(",") || x.is(".") || x.is("?")
                        || x.is("extends") || x.is("super") || x.is("&") || x.is("[") || x.is("]") || x.is("@"))) {
                    k = t.size();
                }
            }
            if (k >= t.size()) continue;
            for (int j = i; j <= k; j++) {
                T x = t.get(j);
                if (x.is("<")) x.genericOpen = true;
                if (x.is(">")) x.genericClose = true;
                if (x.is("?")) x.wildcard = true;
            }
            if (prev != null && (prev.is(".") || prev.is("::"))) t.get(k).callArguments = true;
        }
    }

    private void mergeShifts() {
        for (int i = 0; i + 1 < t.size(); i++) {
            T a = t.get(i);
            T b = t.get(i + 1);
            if (a.genericClose || b.genericClose || !a.text.matches(">+") || !b.text.matches(">=?") || a.end != b.start || !b.comments.isEmpty()) continue;
            a.text += b.text;
            a.end = b.end;
            t.remove(i + 1);
            i--;
        }
    }

    private boolean isCast(int close) {
        T x = t.get(close);
        if (x.match < 0 || close + 1 >= t.size() || x.match + 1 == close) return false;
        T before = x.match > 0 ? t.get(x.match - 1) : null;
        if (before != null && (before.type == LangLexer.IDENT || before.is(")") && !before.cast || before.is("]") || before.genericClose
                || before.is("if") || before.is("for") || before.is("while") || before.is("switch") || before.is("catch")
                || before.is("synchronized") || before.is("try") || before.is("this") || before.is("super"))) return false;
        boolean primitive = false;
        for (int i = x.match + 1; i < close; i++) {
            T y = t.get(i);
            if (LangLexer.PRIMITIVES.contains(y.text)) primitive = true;
            else if (!(y.type == LangLexer.IDENT || y.is(".") || y.is("[") || y.is("]") || y.is("&") || y.genericOpen || y.genericClose
                    || y.is(",") || y.wildcard || y.is("extends") || y.is("super"))) return false;
        }
        T n = t.get(close + 1);
        if (primitive) return !n.is(".") && !n.is("->") && !n.is(")") && !n.is("{");
        return n.type == LangLexer.IDENT || n.type == LangLexer.NUMBER || n.type == LangLexer.STRING || n.type == LangLexer.CHAR
                || n.is("(") || n.is("!") || n.is("~") || n.is("this") || n.is("super") || n.is("new") || n.is("null")
                || n.is("true") || n.is("false") || n.is("switch");
    }

    private boolean isPrefix(int i) {
        T x = t.get(i);
        if (x.is("!") || x.is("~")) return true;
        if (i == 0) return true;
        T b = t.get(i - 1);
        boolean operand = b.type == LangLexer.IDENT || b.type == LangLexer.NUMBER || b.type == LangLexer.STRING || b.type == LangLexer.CHAR
                || b.is(")") && !b.cast || b.is("]") || b.is("}") || b.is("this") || b.is("super") || b.is("null") || b.is("true") || b.is("false")
                || (b.is("++") || b.is("--")) && !b.unary;
        if (b.is("}") && (x.is("++") || x.is("--"))) return true;
        if ((x.is("++") || x.is("--")) && b.is(")") && !b.cast) {
            // "if (a) ++b;" against "(a)++;"
            return b.match > 0 && (t.get(b.match - 1).is("if") || t.get(b.match - 1).is("while") || t.get(b.match - 1).is("for"));
        }
        return !operand;
    }

    // ---------------------------------------------------------------- output

    private T cur() {
        return t.get(p);
    }

    private boolean at(String s) {
        return p < t.size() && t.get(p).is(s);
    }

    private boolean at(int i, String s) {
        return i >= 0 && i < t.size() && t.get(i).is(s);
    }

    private int newlines(int a, int b) {
        int n = 0;
        for (int i = a; i < b; i++) {
            char c = src.charAt(i);
            if (c == '\n' || c == '\r' && (i + 1 >= src.length() || src.charAt(i + 1) != '\n')) n++;
        }
        return n;
    }

    private void newline(int blanks, int indent) {
        int e = out.length();
        while (e > 0 && (out.charAt(e - 1) == ' ' || out.charAt(e - 1) == '\t')) e--;
        out.setLength(e);
        if (started) out.append(blanks > 0 ? "\n\n" : "\n");
        for (int i = 0; i < indent; i++) out.append(' ');
        lineIndent = indent;
    }

    private boolean emit(int mode, int indent) {
        return emit(mode, indent, indent);
    }

    /** Writes the comments before the current token and the token; true when it starts a new line. */
    private boolean emit(int mode, int indent, int commentIndent) {
        T x = cur();
        boolean afterComment = comments(x.comments, commentIndent);
        int nl = started ? newlines(lastEnd, x.start) : 0;
        boolean broke = !started || lastWasLineComment || mode == BREAK || (mode == KEEP || afterComment) && nl > 0;
        if (broke) {
            newline(mode == JOIN ? 0 : nl - 1, indent);
        } else if (afterComment) {
            if (lastEnd < x.start) out.append(' ');
        } else if (p > 0 && space(t.get(p - 1), x)) {
            out.append(' ');
        }
        out.append(x.text);
        started = true;
        lastWasLineComment = false;
        lastEnd = x.end;
        p++;
        return broke;
    }

    private boolean comments(List<LangLexer.Tok> list, int indent) {
        for (LangLexer.Tok c : list) {
            int nl = started ? newlines(lastEnd, c.start) : 0;
            if (!started || nl > 0 || lastWasLineComment) {
                newline(nl - 1, indent);
            } else {
                String gap = src.substring(lastEnd, c.start);
                // keep hand-aligned trailing comments aligned
                if (c.type == LangLexer.LINE_COMMENT) out.append(gap.matches(" +") ? gap : " ");
                else if (!gap.isEmpty()) out.append(' ');
            }
            out.append(c.type == LangLexer.BLOCK_COMMENT ? reindent(c.text, indent) : c.text.replaceAll("\\s+$", ""));
            started = true;
            lastEnd = c.end;
            lastWasLineComment = c.type == LangLexer.LINE_COMMENT;
        }
        return !list.isEmpty();
    }

    /** Lines that start with '*' are aligned under the first one, everything else is left alone. */
    private static String reindent(String c, int indent) {
        if (c.indexOf('\n') < 0) return c;
        String[] lines = c.replace("\r\n", "\n").split("\n", -1);
        StringBuilder sb = new StringBuilder(lines[0].replaceAll("\\s+$", ""));
        for (int i = 1; i < lines.length; i++) {
            String s = lines[i].trim();
            sb.append('\n');
            if (s.startsWith("*")) {
                for (int k = 0; k <= indent; k++) sb.append(' ');
                sb.append(s);
            } else {
                sb.append(lines[i].replaceAll("\\s+$", ""));
            }
        }
        return sb.toString();
    }

    private boolean space(T a, T b) {
        if (a.is("(") || a.is("[") || b.is(")") || b.is("]") || b.is(",") || b.is(";")) return false;
        if (a.is(".") || b.is(".") || a.is("::") || b.is("::") || a.is("@")) return false;
        if (b.is("...")) return false;
        if (a.is("...")) return true;
        if (a.array && a.is("{") || b.array && b.is("}")) return a.end < b.start && !(a.is("{") && b.is("}")); // {1, 2} or { 1, 2 }: author's choice
        if (b.array && b.is("{") && a.is("]")) return a.end < b.start;
        if (b.is("{")) return true;
        if (a.is("{") && b.is("}")) return false;
        if (a.is("}")) return true;
        if (a.unary) {
            boolean clash = b.unary && a.text.charAt(0) == b.text.charAt(0) && (a.is("+") || a.is("-") || a.is("++") || a.is("--")) && !b.is("!");
            return clash;
        }
        if ((b.is("++") || b.is("--")) && !b.unary) return false;
        if (a.genericOpen || b.genericClose) return false;
        if (b.genericOpen) return LangLexer.MODIFIERS.contains(a.text) || a.is(",") || a.is(")");
        if (a.genericClose) return !(b.is("(") || b.is("[") || a.callArguments);
        if (b.label && b.is(":")) return false;
        if (b.is("(")) {
            if (a.type == LangLexer.KEYWORD) return SPACE_BEFORE_PAREN.contains(a.text) || LangLexer.MODIFIERS.contains(a.text);
            if (a.is(")")) return a.cast;
            if (a.is("]") || a.type == LangLexer.IDENT) return a.is("yield");
            return true;
        }
        if (b.is("[")) return false;
        return true;
    }

    // ---------------------------------------------------------------- grammar

    private void run(boolean statements) {
        if (statements) {
            while (p < t.size()) statement(BREAK, 0);
        } else {
            while (p < t.size()) member(BREAK, 0);
        }
        comments(tail, 0);
        int e = out.length();
        while (e > 0 && Character.isWhitespace(out.charAt(e - 1))) e--;
        out.setLength(e);
        out.append('\n');
    }

    /** "@Name(args)" at the start of a declaration. Returns true when it was @Override. */
    private boolean annotation(int mode, int ind) {
        boolean override = at(p + 1, "Override");
        emit(mode, ind);
        emit(JOIN, ind);
        while (at(".")) {
            emit(JOIN, ind);
            emit(JOIN, ind);
        }
        if (at("(")) parens(ind + 8);
        return override;
    }

    /** One declaration of a class body or of the file: import, field, method, class, initializer. */
    private void member(int mode, int ind) {
        int next = mode;
        while (at("@") && !at(p + 1, "interface")) {
            boolean override = annotation(next, ind);
            next = override ? BREAK : KEEP;
        }
        if (p >= t.size()) return;
        boolean first = true;
        boolean type = false;
        boolean isEnum = false;
        boolean seenEquals = false;
        while (p < t.size()) {
            T x = cur();
            int m = first ? next : KEEP;
            int at = first ? ind : ind + 8;
            if (x.is("}") && x.match >= 0 && first) return;
            if (x.is("@") && !at(p + 1, "interface")) {
                annotation(m, at);
                first = false;
                continue;
            }
            if (x.is(";")) {
                emit(first ? m : JOIN, at);
                return;
            }
            if (x.is("{")) {
                if (seenEquals) {
                    array(m, at);
                } else if (type) {
                    classBody(first ? m : JOIN, ind, isEnum);
                    return;
                } else {
                    block(first ? m : JOIN, ind);
                    return;
                }
                continue;
            }
            if (x.is("(")) {
                parens(ind + 8);
                first = false;
                continue;
            }
            if ((x.is("class") || x.is("interface") || x.is("enum")) && !at(p - 1, ".")) {
                type = true;
                isEnum = x.is("enum");
            }
            if (x.is("record") && p + 2 < t.size() && t.get(p + 1).type == LangLexer.IDENT && (at(p + 2, "(") || at(p + 2, "<"))) type = true;
            if (x.is("=")) {
                seenEquals = true;
                emit(m, at);
                expression(ind + 8, ";", ",");
                first = false;
                if (at(",")) seenEquals = false;
                continue;
            }
            emit(m, at);
            first = false;
        }
    }

    private void block(int mode, int ind) {
        boolean open = p + 1 < t.size() && cur().match == p + 1;
        emit(mode, ind);
        if (open && cur().comments.isEmpty()) {
            emit(KEEP, ind);
            return;
        }
        while (p < t.size() && !at("}")) statement(BREAK, ind + 4);
        if (p < t.size()) emit(BREAK, ind, ind + 4);
    }

    private void classBody(int mode, int ind, boolean isEnum) {
        T brace = cur();
        boolean open = brace.match == p + 1;
        boolean inline = isEnum && brace.match >= 0 && newlines(brace.start, t.get(brace.match).start) == 0;
        for (int i = p + 1; inline && i < brace.match; i++) if (at(i, ";") || at(i, "{")) inline = false;
        emit(mode, ind);
        if (open && cur().comments.isEmpty()) {
            emit(KEEP, ind);
            return;
        }
        if (isEnum) {
            boolean members = false;
            boolean fresh = true;
            while (p < t.size() && !at("}")) {
                if (at(";")) {
                    emit(KEEP, ind + 4);
                    members = true;
                    break;
                }
                if (at(",")) {
                    emit(JOIN, ind + 4);
                    fresh = true;
                } else if (at("(")) {
                    parens(ind + 12);
                } else if (at("{")) {
                    classBody(JOIN, ind + 4, false);
                } else {
                    emit(fresh && !inline && at(p - 1, "{") ? BREAK : KEEP, ind + 4);
                    fresh = false;
                }
            }
            if (!members && inline) {
                emit(KEEP, ind);
                return;
            }
        }
        while (p < t.size() && !at("}")) member(BREAK, ind + 4);
        if (p < t.size()) emit(BREAK, ind, ind + 4);
    }

    private void array(int mode, int ind) {
        T brace = cur();
        brace.array = true;
        if (brace.match >= 0) t.get(brace.match).array = true;
        emit(mode, ind);
        int base = lineIndent;
        while (p < t.size() && !at("}")) {
            if (at(",")) {
                emit(JOIN, base + 4);
            } else if (at("{")) {
                array(KEEP, base + 4);
            } else {
                emitExpressionStart(base + 4);
                expression(base + 12, ",", "}");
            }
        }
        if (p < t.size()) emit(KEEP, base, base + 4);
    }

    /** The first token of a sub-expression can itself be a bracket, a lambda or a constructor. */
    private void emitExpressionStart(int ind) {
        if (at("(") || at("switch")) expressionToken(ind);
        else emit(KEEP, ind);
    }

    private void parens(int cont) {
        int close = cur().match;
        emit(KEEP, cont);
        while (p < t.size() && p != close) expressionToken(cont);
        if (p < t.size()) emit(KEEP, cont);
    }

    /** Continues until one of the stop tokens at the current nesting level, which is not consumed. */
    private void expression(int cont, String... stops) {
        while (p < t.size()) {
            for (String s : stops) if (at(s)) return;
            if (at("}") || at(")")) return;
            expressionToken(cont);
        }
    }

    private void expressionToken(int cont) {
        T x = cur();
        if (x.is("(") || x.is("[")) {
            parens(cont);
        } else if (x.is(",") || x.is(";")) {
            emit(JOIN, cont);
        } else if (x.is("switch") && at(p + 1, "(")) {
            emit(KEEP, cont);
            parens(cont);
            if (at("{")) switchBody(lineIndent);
        } else if (x.is("{")) {
            T prev = t.get(p - 1);
            if (prev.is("->")) block(JOIN, lineIndent);
            else if (prev.is(")")) classBody(JOIN, lineIndent, false);
            else array(prev.is("]") ? JOIN : KEEP, cont);
        } else {
            emit(KEEP, cont);
        }
    }

    /** The body of if/else/for/while/do. */
    private void body(int ind) {
        if (p >= t.size()) return;
        if (at("{")) block(JOIN, ind);
        else if (at(";")) emit(JOIN, ind);
        else statement(KEEP, ind + 4);
    }

    private void statement(int mode, int ind) {
        if (p >= t.size()) return;
        T x = cur();
        if (mode == KEEP && x.comments.isEmpty() && !lastWasLineComment && newlines(lastEnd, x.start) == 0) ind = lineIndent;
        if (x.is("{")) {
            block(mode, ind);
        } else if (x.is(";")) {
            emit(mode, ind);
        } else if (x.is("if")) {
            ifStatement(mode, ind);
        } else if (x.is("for") || x.is("while")) {
            emit(mode, ind);
            if (at("(")) parens(ind + 8);
            body(ind);
        } else if (x.is("do")) {
            emit(mode, ind);
            body(ind);
            if (at("while")) {
                emit(at(p - 1, "}") ? JOIN : KEEP, ind);
                if (at("(")) parens(ind + 8);
                if (at(";")) emit(JOIN, ind);
            }
        } else if (x.is("switch")) {
            emit(mode, ind);
            if (at("(")) parens(ind + 8);
            if (at("{")) switchBody(ind);
        } else if (x.is("try")) {
            emit(mode, ind);
            if (at("(")) parens(ind + 8);
            if (at("{")) block(JOIN, ind);
            while (at("catch") || at("finally")) {
                emit(JOIN, ind);
                if (at("(")) parens(ind + 8);
                if (at("{")) block(JOIN, ind);
            }
        } else if (x.is("synchronized") && at(p + 1, "(")) {
            emit(mode, ind);
            parens(ind + 8);
            if (at("{")) block(JOIN, ind);
        } else if (x.type == LangLexer.IDENT && at(p + 1, ":")) {
            emit(mode, ind);
            cur().label = true;
            emit(JOIN, ind);
            statement(KEEP, ind);
        } else if (x.is("@") || x.is("final") || x.is("abstract") || x.is("static") || x.is("class") || x.is("interface") || x.is("enum")) {
            member(mode, ind);
        } else if (x.is("case") || x.is("default") || x.is("}") || x.is(")")) {
            emit(mode, ind); // not reached for code that parses
        } else {
            if (x.is("(") || x.is("[")) {
                emit(mode, ind);
                int close = t.get(p - 1).match;
                while (p < t.size() && p != close) expressionToken(ind + 8);
                if (p < t.size()) emit(KEEP, ind + 8);
            } else {
                emit(mode, ind);
            }
            expression(ind + 8, ";");
            if (at(";")) emit(JOIN, ind);
        }
    }

    private void ifStatement(int mode, int ind) {
        emit(mode, ind);
        if (at("(")) parens(ind + 8);
        body(ind);
        if (!at("else")) return;
        emit(at(p - 1, "}") ? JOIN : KEEP, ind);
        if (at("if")) ifStatement(JOIN, ind);
        else body(ind);
    }

    private void switchBody(int ind) {
        boolean open = cur().match == p + 1;
        emit(JOIN, ind);
        if (open && cur().comments.isEmpty()) {
            emit(KEEP, ind);
            return;
        }
        int label = ind + 4;
        while (p < t.size() && !at("}")) {
            if (at("case") || at("default") && (at(p + 1, ":") || at(p + 1, "->"))) {
                // "case 1: a = 1; break;" may stay on one line
                emit(at(p - 1, ":") ? KEEP : BREAK, label);
                int ternary = 0;
                while (p < t.size() && !at("->") && !(at(":") && ternary == 0)) {
                    if (at("?")) ternary++;
                    if (at(":")) ternary--;
                    expressionToken(label + 8);
                }
                if (at("->")) {
                    emit(JOIN, label);
                    if (at("{")) block(JOIN, label);
                    else statement(KEEP, label + 4);
                } else if (at(":")) {
                    cur().label = true;
                    emit(JOIN, label);
                    if (at("{")) block(KEEP, label);
                }
            } else {
                statement(KEEP, label + 4);
            }
        }
        if (p < t.size()) emit(BREAK, ind, ind + 8);
    }
}
