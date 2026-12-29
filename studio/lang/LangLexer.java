import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Fault tolerant Java token scanner. Offsets are UTF-16 indexes into the original text. */
final class LangLexer {
    static final int IDENT = 1, KEYWORD = 2, NUMBER = 3, STRING = 4, CHAR = 5, OP = 6, LINE_COMMENT = 7, BLOCK_COMMENT = 8;

    static final Set<String> KEYWORDS = new HashSet<>(Arrays.asList((
            "abstract assert boolean break byte case catch char class const continue default do double else enum extends "
            + "final finally float for goto if implements import instanceof int interface long native new package private "
            + "protected public return short static strictfp super switch synchronized this throw throws transient try "
            + "void volatile while true false null").split(" ")));
    static final Set<String> PRIMITIVES = new HashSet<>(Arrays.asList(
            "boolean", "byte", "char", "short", "int", "long", "float", "double", "void"));
    static final Set<String> MODIFIERS = new HashSet<>(Arrays.asList(
            "public", "protected", "private", "static", "final", "abstract", "native", "synchronized", "transient",
            "volatile", "strictfp", "default"));

    private static final String[] OPS = {
        "...", "<<=", "->", "::", "++", "--", "&&", "||", "==", "!=", "<=", "+=", "-=", "*=", "/=", "&=", "|=", "^=", "%=", "<<"
    };

    static final class Tok {
        final int type;
        final int start;
        final int end;
        final String text;

        Tok(int type, int start, int end, String text) {
            this.type = type;
            this.start = start;
            this.end = end;
            this.text = text;
        }

        boolean is(String s) {
            return text.equals(s) && type != STRING && type != CHAR;
        }

        boolean comment() {
            return type >= LINE_COMMENT;
        }

        @Override
        public String toString() {
            return text;
        }
    }

    final String src;
    /** Every token including comments. */
    final List<Tok> all = new ArrayList<>();
    /** Tokens without comments. */
    final List<Tok> code = new ArrayList<>();

    /** '>' is always scanned as a single token (except '>='), because generics and shifts look alike here. */
    LangLexer(String src) {
        this.src = src;
        scan();
        for (Tok t : all) if (!t.comment()) code.add(t);
    }

    private void add(int type, int s, int e) {
        all.add(new Tok(type, s, e, src.substring(s, e)));
    }

    private void scan() {
        int n = src.length();
        int i = 0;
        while (i < n) {
            char c = src.charAt(i);
            if (Character.isWhitespace(c) || c == '\uFEFF' || c == 0x1a) {
                i++;
            } else if (Character.isJavaIdentifierStart(c) || Character.isHighSurrogate(c)) {
                int b = i;
                while (i < n && identPart(src.charAt(i))) i++;
                if (i == b) i++;
                String w = src.substring(b, i);
                all.add(new Tok(KEYWORDS.contains(w) ? KEYWORD : IDENT, b, i, w));
            } else if (c >= '0' && c <= '9' || c == '.' && i + 1 < n && Character.isDigit(src.charAt(i + 1))) {
                int b = i;
                boolean hex = src.startsWith("0x", i) || src.startsWith("0X", i);
                i++;
                while (i < n) {
                    char d = src.charAt(i);
                    if (Character.isLetterOrDigit(d) || d == '_') {
                        i++;
                    } else if (d == '.' && (i + 1 >= n || !Character.isJavaIdentifierStart(src.charAt(i + 1))
                            || "fFdDeE".indexOf(src.charAt(i + 1)) >= 0)) {
                        if (src.startsWith("..", i)) break;
                        i++;
                    } else if ((d == '+' || d == '-') && (hex ? "pP" : "eE").indexOf(src.charAt(i - 1)) >= 0) {
                        i++;
                    } else {
                        break;
                    }
                }
                add(NUMBER, b, i);
            } else if (src.startsWith("\"\"\"", i)) {
                int b = i;
                i += 3;
                while (i < n && !src.startsWith("\"\"\"", i)) i += src.charAt(i) == '\\' ? 2 : 1;
                i = Math.min(n, i + 3);
                add(STRING, b, i);
            } else if (c == '"' || c == '\'') {
                int b = i++;
                while (i < n && src.charAt(i) != c && src.charAt(i) != '\n' && src.charAt(i) != '\r') {
                    i += src.charAt(i) == '\\' && i + 1 < n && src.charAt(i + 1) != '\n' && src.charAt(i + 1) != '\r' ? 2 : 1;
                }
                if (i < n && src.charAt(i) == c) i++;
                i = Math.min(n, i);
                add(c == '"' ? STRING : CHAR, b, i);
            } else if (src.startsWith("//", i)) {
                int b = i;
                while (i < n && src.charAt(i) != '\n' && src.charAt(i) != '\r') i++;
                add(LINE_COMMENT, b, i);
            } else if (src.startsWith("/*", i)) {
                int e = src.indexOf("*/", i + 2);
                e = e < 0 ? n : e + 2;
                add(BLOCK_COMMENT, i, e);
                i = e;
            } else {
                int len = 1;
                for (String op : OPS) {
                    if (src.startsWith(op, i)) {
                        len = op.length();
                        break;
                    }
                }
                if (c == '>' && src.startsWith(">=", i)) len = 2;
                add(OP, i, i + len);
                i += len;
            }
        }
    }

    static boolean identPart(char c) {
        return Character.isJavaIdentifierPart(c) && !Character.isIdentifierIgnorable(c) || Character.isSurrogate(c);
    }

    /** Index into code of the first token whose start is >= offset (code.size() when none). */
    int firstFrom(int offset) {
        int lo = 0, hi = code.size();
        while (lo < hi) {
            int mid = (lo + hi) >>> 1;
            if (code.get(mid).start < offset) lo = mid + 1;
            else hi = mid;
        }
        return lo;
    }

    /** Index into code of the last token whose end is <= offset, or -1. */
    int lastBefore(int offset) {
        int i = firstFrom(offset) - 1;
        while (i >= 0 && code.get(i).end > offset) i--;
        return i;
    }

    /** True when offset is inside a comment, string or char literal, so code assistance makes no sense. */
    boolean inLiteral(int offset) {
        for (Tok t : all) {
            if (t.start >= offset) return false;
            if (t.type == IDENT || t.type == KEYWORD || t.type == OP || t.type == NUMBER) continue;
            if (offset < t.end) return true;
            if (offset == t.end) {
                if (t.type == LINE_COMMENT) return true;
                char q = t.text.charAt(0);
                if (t.type == BLOCK_COMMENT) return !t.text.endsWith("*/") || t.text.length() < 4;
                return t.text.length() < 2 || t.text.charAt(t.text.length() - 1) != q;
            }
        }
        return false;
    }

    /** The identifier or keyword token touching offset, preferring one that contains it. */
    Tok wordAt(int offset) {
        Tok touching = null;
        for (int i = Math.max(0, firstFrom(offset) - 2); i < code.size(); i++) {
            Tok t = code.get(i);
            if (t.start > offset) break;
            if (t.type != IDENT && t.type != KEYWORD) continue;
            if (offset >= t.start && offset < t.end) return t;
            if (offset == t.end) touching = t;
        }
        return touching;
    }

    /** True when curly braces, round and square brackets all match. */
    boolean balanced() {
        StringBuilder st = new StringBuilder();
        for (Tok t : code) {
            if (t.type != OP || t.text.length() != 1) continue;
            char c = t.text.charAt(0);
            if (c == '{') {
                st.append('{');
            } else if (c == '}') {
                if (st.length() == 0) return false;
                st.setLength(st.length() - 1);
            }
        }
        return st.length() == 0;
    }
}
