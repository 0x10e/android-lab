import com.sun.source.tree.CaseTree;
import com.sun.source.tree.ExpressionTree;
import com.sun.source.tree.ImportTree;
import com.sun.source.tree.MemberReferenceTree;
import com.sun.source.tree.MemberSelectTree;
import com.sun.source.tree.StatementTree;
import com.sun.source.tree.SwitchTree;
import com.sun.source.tree.Tree;
import com.sun.source.util.TreePath;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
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
import javax.lang.model.element.VariableElement;
import javax.lang.model.type.ArrayType;
import javax.lang.model.type.DeclaredType;
import javax.lang.model.type.ExecutableType;
import javax.lang.model.type.IntersectionType;
import javax.lang.model.type.TypeKind;
import javax.lang.model.type.TypeMirror;
import javax.lang.model.type.TypeVariable;
import javax.lang.model.type.WildcardType;

/** Code completion at one offset. */
final class LangComplete {
    private static final int MAX_ITEMS = 80;

    private static final Map<String, Integer> OVERRIDES = new HashMap<>();
    private static final Set<String> POPULAR = new HashSet<>(Arrays.asList((
            "Button TextView EditText ImageView Toast Log Intent Bundle View ListView ArrayList List Map HashMap Random Switch "
            + "CheckBox RadioButton RadioGroup SeekBar ProgressBar Spinner ArrayAdapter AdapterView LinearLayout AlertDialog "
            + "SharedPreferences Activity Context Handler Color Date Calendar SimpleDateFormat Scanner Arrays Collections "
            + "CompoundButton TextWatcher Editable MediaPlayer OnClickListener OnItemClickListener OnCheckedChangeListener "
            + "StringBuilder String Integer Double Math Thread Runnable Menu MenuItem Uri DecimalFormat RatingBar ScrollView "
            + "DialogInterface AppCompatActivity Object System Boolean Exception").split(" ")));

    /** Members people reach for first; they lead the list when little or nothing is typed. */
    private static final Set<String> POPULAR_MEMBERS = new HashSet<>(Arrays.asList((
            "setText getText setOnClickListener setVisibility setEnabled setTextColor isChecked setChecked setImageResource "
            + "setAdapter setOnItemClickListener setOnCheckedChangeListener setHint append show makeText toString trim equals "
            + "isEmpty length add get size parseInt parseDouble valueOf format getSelectedItem setProgress getProgress putExtra "
            + "getStringExtra put contains charAt equalsIgnoreCase nextInt findViewById startActivity setContentView println").split(" ")));

    static {
        String[] o = {"onCreate", "onStart", "onResume", "onPause", "onStop", "onDestroy", "onBackPressed", "onCreateOptionsMenu",
            "onOptionsItemSelected", "onRestart", "onActivityResult", "onSaveInstanceState", "onRestoreInstanceState",
            "onRequestPermissionsResult", "toString", "equals", "hashCode"};
        for (int i = 0; i < o.length; i++) OVERRIDES.put(o[i], i);
    }

    private static final class Item {
        String label;
        String insert;
        String kind;
        String detail;
        int score;
        final Set<String> imports = new LinkedHashSet<>();
    }

    private final LangClasspath cp;
    private final Map<String, String> files;
    private final String path;
    private final String text;
    private final int offset;
    private int from;
    private String prefix;
    private boolean callFollows;
    private String indent;
    private LangLexer lexer;
    private LangScope scope;
    private LangSession s;
    private LangTypes types;
    private final List<Item> items = new ArrayList<>();
    private Set<String> importedNames;
    private Set<String> importedStars;

    LangComplete(LangClasspath cp, Map<String, String> files, String path, int offset) {
        this.cp = cp;
        this.files = files;
        this.path = path;
        this.text = files.get(path);
        if (text == null) throw new IllegalArgumentException("No such file in request: " + path);
        this.offset = Math.max(0, Math.min(offset, text.length()));
    }

    Object run() throws IOException {
        lexer = new LangLexer(text);
        from = offset;
        while (from > 0 && LangLexer.identPart(text.charAt(from - 1))) from--;
        prefix = text.substring(from, offset);
        int to = offset;
        while (to < text.length() && LangLexer.identPart(text.charAt(to))) to++;
        int next = lexer.firstFrom(to);
        callFollows = next < lexer.code.size() && lexer.code.get(next).start == to && lexer.code.get(next).is("(");
        int bol = from;
        while (bol > 0 && text.charAt(bol - 1) != '\n' && text.charAt(bol - 1) != '\r') bol--;
        int e = bol;
        while (e < from && (text.charAt(e) == ' ' || text.charAt(e) == '\t')) e++;
        indent = text.substring(bol, e);

        if (lexer.inLiteral(offset) || !prefix.isEmpty() && Character.isDigit(prefix.charAt(0))) return result();
        int p = lexer.lastBefore(from);
        LangLexer.Tok prev = p < 0 ? null : lexer.code.get(p);
        if (prev != null && prev.type == LangLexer.NUMBER && prev.end == from) return result();

        int first = p;
        while (first >= 0 && (lexer.code.get(first).type == LangLexer.IDENT || lexer.code.get(first).is(".") || lexer.code.get(first).is("static"))) first--;
        if (first >= 0 && lexer.code.get(first).is("package")) return result();
        if (first >= 0 && lexer.code.get(first).is("import")) {
            imports(first + 1, p, next);
            return result();
        }
        if (prev != null && prev.is("@")) {
            annotations();
            return result();
        }

        scope = new LangScope(cp, files, path, LangScope.repair(lexer, from, to, LangScope.DUMMY, true), from);
        s = scope.s;
        types = scope.types;
        if (prev != null && (prev.is(".") || prev.is("::"))) {
            int chain = p;
            while (chain >= 0 && (lexer.code.get(chain).is(".") || lexer.code.get(chain).type == LangLexer.IDENT)) chain--;
            boolean afterNew = chain >= 0 && lexer.code.get(chain).is("new");
            members(afterNew, prev.is("::"));
        } else if (prev != null && prev.is("new")) {
            afterNew();
        } else {
            bare(p, prev);
        }
        return result();
    }

    private Object result() {
        items.sort(Comparator.comparingInt((Item i) -> i.score).thenComparingInt(i -> i.label.length())
                .thenComparing(i -> i.label).thenComparing(i -> i.detail));
        List<Object> out = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (Item i : items) {
            if (out.size() >= MAX_ITEMS) break;
            if (!seen.add(i.label + '\0' + i.insert + '\0' + i.kind + '\0' + i.imports)) continue;
            Map<String, Object> m = LangJson.obj("label", i.label, "insert", i.insert, "kind", i.kind, "detail", i.detail,
                    "sort", String.format("%04d", out.size()));
            if (!i.imports.isEmpty()) {
                m.put("import", i.imports.iterator().next());
                if (i.imports.size() > 1) m.put("imports", new ArrayList<>(i.imports));
            }
            out.add(m);
        }
        return LangJson.obj("from", from, "to", offset, "items", out);
    }

    private Item add(String label, String insert, String kind, String detail, int score) {
        Item i = new Item();
        i.label = label;
        i.insert = insert;
        i.kind = kind;
        i.detail = detail;
        i.score = score;
        items.add(i);
        return i;
    }

    // ---------------------------------------------------------------- matching

    private static char fold(char c) {
        c = Character.toLowerCase(c);
        return c == '\u0131' ? 'i' : c; // dotless i from a Turkish keyboard
    }

    /** -1 for no match, otherwise a penalty: exact prefix 0, other case 40, camel hump 300. */
    static int match(String pattern, String name) {
        if (pattern.isEmpty()) return 0;
        if (name.startsWith(pattern)) return 0;
        if (pattern.length() <= name.length()) {
            boolean ci = true;
            for (int i = 0; i < pattern.length() && ci; i++) ci = fold(pattern.charAt(i)) == fold(name.charAt(i));
            if (ci) return 40;
        }
        int skipped = hump(pattern, 0, name, 0, true);
        return skipped < 0 ? -1 : 300 + skipped * 12;
    }

    /**
     * Camel hump match: oCL finds OnClickListener. An upper case letter only matches the start of a word.
     * Returns the number of words that were skipped, or -1.
     */
    private static int hump(String p, int i, String n, int j, boolean start) {
        if (i == p.length()) return 0;
        if (j >= n.length()) return -1;
        char want = p.charAt(i);
        if (fold(want) == fold(n.charAt(j)) && (start || !Character.isUpperCase(want) || wordStart(n, j))) {
            int r = hump(p, i + 1, n, j + 1, false);
            if (r >= 0) return r;
        }
        if (start) return -1; // the first character has to match
        int skipped = 0;
        for (int k = j; k < n.length(); k++) {
            if (!wordStart(n, k)) continue;
            if (k > j && fold(want) == fold(n.charAt(k))) {
                int r = hump(p, i + 1, n, k + 1, false);
                if (r >= 0) return r + skipped;
            }
            skipped++;
        }
        return -1;
    }

    private static boolean wordStart(String n, int k) {
        char c = n.charAt(k);
        if (k == 0) return true;
        char b = n.charAt(k - 1);
        return Character.isUpperCase(c) && !Character.isUpperCase(b) || b == '_' && c != '_' || Character.isDigit(c) && !Character.isDigit(b);
    }

    private int match(CharSequence name) {
        return match(prefix, name.toString());
    }

    // ---------------------------------------------------------------- imports and annotations

    private void imports(int firstToken, int lastToken, int next) throws IOException {
        StringBuilder sb = new StringBuilder();
        boolean stat = false;
        for (int i = firstToken; i <= lastToken; i++) {
            if (lexer.code.get(i).is("static")) stat = true;
            else sb.append(lexer.code.get(i).text);
        }
        String qualifier = sb.toString();
        if (qualifier.endsWith(".")) qualifier = qualifier.substring(0, qualifier.length() - 1);
        if (qualifier.isEmpty() && !stat && firstToken <= lastToken) return;
        boolean semi = next < lexer.code.size() && lexer.code.get(next).is(";");
        String end = semi || stat ? "" : ";";
        if (qualifier.isEmpty() && match("static") >= 0 && !stat && !prefix.isEmpty()) add("static", "static ", "keyword", "keyword", 60);
        packageMembers(qualifier, end);
        TypeElement t = null;
        if (items.isEmpty() || stat) {
            scope = new LangScope(cp, files, path, text, from);
            s = scope.s;
            types = scope.types;
            t = s.elements.getTypeElement(qualifier);
        }
        if (t == null) return;
        for (Element e : t.getEnclosedElements()) {
            int m = match(e.getSimpleName());
            if (m < 0 || !types.accessible(e, null, scope.pkg())) continue;
            if (e instanceof TypeElement) {
                add(e.getSimpleName().toString(), e.getSimpleName() + (semi ? "" : ";"), LangTypes.kind(e), t.getQualifiedName().toString(), m);
            } else if (stat && e.getModifiers().contains(Modifier.STATIC)) {
                String kind = LangTypes.kind(e);
                add(e.getSimpleName().toString(), e.getSimpleName() + (semi ? "" : ";"), kind, types.signature(e, null), m + 10);
            }
        }
    }

    /** Sub-packages and top-level classes of a package, both from the classpath and from the project. */
    private void packageMembers(String pkg, String classEnd) {
        LangClasspath.Index ix = cp.index();
        Set<String> subs = new LinkedHashSet<>(ix.subPackages(pkg));
        Set<String> own = new LinkedHashSet<>();
        for (Map.Entry<String, String> f : files.entrySet()) {
            LangLexer lx = f.getKey().equals(path) ? lexer : new LangLexer(f.getValue());
            StringBuilder pn = new StringBuilder();
            int i = 0;
            if (!lx.code.isEmpty() && lx.code.get(0).is("package")) {
                for (i = 1; i < lx.code.size() && !lx.code.get(i).is(";") && !lx.code.get(i).is("import"); i++) pn.append(lx.code.get(i).text);
            }
            String p = pn.toString();
            if (p.equals(pkg) && !pkg.isEmpty()) {
                int depth = 0;
                for (; i + 1 < lx.code.size(); i++) {
                    LangLexer.Tok t = lx.code.get(i);
                    if (t.is("{")) depth++;
                    if (t.is("}")) depth--;
                    if (depth == 0 && (t.is("class") || t.is("interface") || t.is("enum"))) own.add(lx.code.get(i + 1).text);
                }
            } else if (pkg.isEmpty() && !p.isEmpty()) {
                subs.add(p.split("\\.")[0]);
            } else if (p.startsWith(pkg + ".")) {
                subs.add(p.substring(pkg.length() + 1).split("\\.")[0]);
            }
        }
        for (String sub : subs) {
            int m = match(sub);
            if (m >= 0) add(sub, sub, "package", pkg.isEmpty() ? sub : pkg + "." + sub, m + (sub.startsWith("android") ? 0 : 5));
        }
        for (String c : own) {
            int m = match(c);
            if (m >= 0) add(c, c + classEnd, "class", pkg, m);
        }
        for (LangClasspath.Entry e : ix.inPackage(pkg)) {
            if (e.nested()) continue;
            int m = match(e.simple);
            if (m >= 0) add(e.simple, e.simple + classEnd, "class", pkg, m + 10 - (POPULAR.contains(e.simple) ? 5 : 0));
        }
    }

    private void annotations() {
        String[][] a = {{"Override", "Override"}, {"SuppressWarnings", "SuppressWarnings(\"$0\")"}, {"Deprecated", "Deprecated"},
            {"FunctionalInterface", "FunctionalInterface"}, {"SafeVarargs", "SafeVarargs"}};
        for (int i = 0; i < a.length; i++) {
            int m = match(a[i][0]);
            if (m >= 0) add(a[i][0], a[i][1], "interface", "java.lang", m + i);
        }
    }

    // ---------------------------------------------------------------- after a dot

    private void members(boolean afterNew, boolean reference) {
        if (scope.path == null || !scope.exact()) return;
        Tree leaf = scope.path.getLeaf();
        ExpressionTree site = leaf instanceof MemberSelectTree ? ((MemberSelectTree) leaf).getExpression()
                : leaf instanceof MemberReferenceTree ? ((MemberReferenceTree) leaf).getQualifierExpression() : null;
        if (site == null) return;
        TreePath sp = new TreePath(scope.path, site);
        Element e = s.trees.getElement(sp);
        TypeMirror t = s.trees.getTypeMirror(sp);
        String dotted = LangSession.str(site);
        boolean unknown = t == null || t.getKind() == TypeKind.ERROR || t.getKind() == TypeKind.PACKAGE || t.getKind() == TypeKind.NONE;
        if (e instanceof PackageElement || unknown && dotted.matches("[\\p{L}_$][\\p{L}\\p{N}_$.]*")) {
            TypeElement cls = s.elements.getTypeElement(dotted);
            if (cls == null) {
                packageMembers(dotted, "");
                return;
            }
            e = cls;
            t = cls.asType();
        }
        if (e instanceof TypeElement && !dotted.equals("this") && !dotted.equals("super")) {
            staticMembers((TypeElement) e, afterNew, reference);
            return;
        }
        if (afterNew || t == null) return;
        instanceMembers(t, reference);
    }

    private void staticMembers(TypeElement t, boolean afterNew, boolean reference) {
        List<TypeElement> chain = types.hierarchy(t);
        Set<String> seen = new HashSet<>();
        for (int d = 0; d < chain.size(); d++) {
            TypeElement c = chain.get(d);
            for (Element e : c.getEnclosedElements()) {
                if (!(e instanceof TypeElement) || !types.accessible(e, scope.enclosing(), scope.pkg())) continue;
                int m = match(e.getSimpleName());
                if (m < 0 || !seen.add(e.getSimpleName().toString())) continue;
                if (afterNew) constructable((TypeElement) e, e.getSimpleName().toString(), null, null, m + d * 10);
                else add(e.getSimpleName().toString(), e.getSimpleName().toString(), LangTypes.kind(e), typeDetail((TypeElement) e), m + 60 + d * 10);
            }
        }
        if (afterNew) return;
        if (reference) {
            addMembers(chain, t.asType(), false, true);
            if (match("new") >= 0) add("new", "new", "keyword", "constructor", 5);
            return;
        }
        addMembers(chain, t.asType(), true, false);
        if (match("class") >= 0) add("class", "class", "keyword", "Class<" + t.getSimpleName() + ">", 400);
        if (scope.classes.contains(t) && match("this") >= 0) add("this", "this", "keyword", types.name(t.asType()), scope.classes.indexOf(t) > 0 ? -5 : 390);
        if (scope.classes.contains(t) && match("super") >= 0) add("super", "super", "keyword", "", 410);
    }

    private void instanceMembers(TypeMirror t, boolean reference) {
        while (true) {
            if (t.getKind() == TypeKind.TYPEVAR) t = ((TypeVariable) t).getUpperBound();
            else if (t.getKind() == TypeKind.WILDCARD && ((WildcardType) t).getExtendsBound() != null) t = ((WildcardType) t).getExtendsBound();
            else break;
        }
        if (t.getKind() == TypeKind.INTERSECTION) {
            for (TypeMirror b : ((IntersectionType) t).getBounds()) instanceMembers(b, reference);
            return;
        }
        if (t.getKind() == TypeKind.ARRAY) {
            int m = match("length");
            if (m >= 0) add("length", "length", "field", "int", m);
            m = match("clone");
            if (m >= 0) add("clone", callFollows ? "clone" : "clone()$0", "method", types.name(t) + " clone()", m + 5);
            TypeElement object = s.elements.getTypeElement("java.lang.Object");
            if (object != null) addMembers(List.of(object), object.asType(), false, reference);
            return;
        }
        TypeElement e = types.element(t);
        if (e == null) return;
        List<TypeElement> chain = types.hierarchy(e);
        addMembers(chain, t, false, reference);
    }

    /** Fields and methods of a class hierarchy. Overloads are folded into one item with and one without arguments. */
    private void addMembers(List<TypeElement> chain, TypeMirror site, boolean staticOnly, boolean reference) {
        addMembers(chain, site, staticOnly, reference, 0, List.of());
    }

    private void addMembers(List<TypeElement> chain, TypeMirror site, boolean staticOnly, boolean reference, int base, List<TypeMirror> expected) {
        Set<String> fields = new HashSet<>();
        Map<String, List<ExecutableElement>> methods = new LinkedHashMap<>();
        Map<String, Integer> depths = new HashMap<>();
        Set<String> signatures = new HashSet<>();
        boolean interfaceSite = chain.size() > 0 && chain.get(0).getKind() == ElementKind.INTERFACE;
        for (int d = 0; d < chain.size(); d++) {
            TypeElement c = chain.get(d);
            boolean object = LangTypes.isObject(c);
            for (Element e : c.getEnclosedElements()) {
                boolean stat = e.getModifiers().contains(Modifier.STATIC);
                if (staticOnly && !stat && !reference) continue;
                if (e.getKind() != ElementKind.METHOD && !e.getKind().isField()) continue;
                int m = match(e.getSimpleName());
                if (m < 0 || !types.accessible(e, scope.enclosing(), scope.pkg())) continue;
                if (stat && c.getKind() == ElementKind.INTERFACE && d > 0 && e.getKind() == ElementKind.METHOD) continue;
                int score = base + m + (object ? 800 : Math.min(d, 12) * 15) + (stat && !staticOnly ? 120 : 0)
                        + (s.elements.isDeprecated(e) ? 100 : 0);
                String n = e.getSimpleName().toString();
                if (base == 0 && !stat | staticOnly && POPULAR_MEMBERS.contains(n)) score -= object ? 0 : 60;
                if (e.getKind().isField()) {
                    if (reference || !fields.add(n)) continue;
                    boolean constant = LangTypes.isConstant(e) || e.getKind() == ElementKind.ENUM_CONSTANT;
                    TypeMirror ft = types.memberType(site, e);
                    if (constant && d > 0) score += 200;
                    add(n, n, constant ? "constant" : "field", types.name(ft), score + fit(ft, expected));
                } else {
                    ExecutableElement x = (ExecutableElement) e;
                    if (object && interfaceSite && !e.getModifiers().contains(Modifier.PUBLIC)) continue;
                    if (!signatures.add(n + types.parameters(x, site, false))) continue;
                    String key = n + (x.getParameters().isEmpty() ? "()" : "(..)");
                    methods.computeIfAbsent(key, k -> new ArrayList<>()).add(x);
                    depths.merge(key, score, Math::min);
                }
            }
        }
        for (Map.Entry<String, List<ExecutableElement>> e : methods.entrySet()) {
            List<ExecutableElement> l = e.getValue();
            ExecutableElement x = l.get(0);
            for (ExecutableElement o : l) if (rank(o, site) < rank(x, site)) x = o;
            String n = x.getSimpleName().toString();
            String more = l.size() > 1 ? " (+" + (l.size() - 1) + ")" : "";
            TypeMirror rt = types.returnType(x, site);
            add(n, methodInsert(n, x.getParameters().isEmpty(), reference), "method", types.signature(x, site, false) + more,
                    depths.get(e.getKey()) + 2 + fit(rt, expected) / (x.getEnclosingElement() == chain.get(0) ? 1 : 3));
        }
    }

    private String methodInsert(String n, boolean noArguments, boolean reference) {
        if (callFollows || reference) return n;
        return noArguments ? n + "()$0" : n + "($0)";
    }

    /** The overload to show: few parameters, and readable types before resource ids. */
    private int rank(ExecutableElement m, TypeMirror site) {
        int r = m.getParameters().size() * 10;
        if (!m.getParameters().isEmpty()) {
            String t = types.name(m.getParameters().get(0).asType());
            if (t.equals("CharSequence") || t.equals("String")) r -= 2;
            if (t.equals("char[]")) r += 5;
        }
        return s.elements.isDeprecated(m) ? r + 40 : r;
    }

    private int fit(TypeMirror t, List<TypeMirror> expected) {
        if (t == null || expected.isEmpty()) return 0;
        for (TypeMirror x : expected) {
            try {
                if (t.getKind() != TypeKind.VOID && s.types.isAssignable(t, s.types.erasure(x))
                        && !types.name(x).equals("Object")) return -300;
            } catch (IllegalArgumentException e) {
                // executable or package type
            }
        }
        return 0;
    }

    private String typeDetail(TypeElement t) {
        return types.owner(t);
    }

    // ---------------------------------------------------------------- after new

    private void afterNew() {
        Set<String> done = new HashSet<>();
        for (TypeMirror x : scope.expected()) {
            TypeElement t = types.element(x);
            if (t == null || LangTypes.isObject(t) || t.getQualifiedName().toString().startsWith("java.lang.String")
                    || t.getQualifiedName().contentEquals("java.lang.CharSequence")) continue;
            int m = Math.max(match(t.getSimpleName()), match(LangTypes.nestedName(t)));
            if (m < 0 || !done.add(t.getQualifiedName().toString())) continue;
            Name n = nameFor(t);
            constructable(t, n.text, n.importName, x, m - 500);
            for (String impl : implementations(t.getQualifiedName().toString())) {
                TypeElement i = s.elements.getTypeElement(impl);
                int im = i == null ? -1 : match(i.getSimpleName());
                if (im < 0 || !done.add(impl)) continue;
                Name in = nameFor(i);
                constructable(i, in.text, in.importName, null, im - 520);
            }
        }
        for (Candidate c : classes(true)) {
            if (!done.add(c.type.getQualifiedName().toString())) continue;
            constructable(c.type, c.name.text, c.name.importName, null, c.score);
        }
    }

    private static List<String> implementations(String type) {
        switch (type) {
            case "java.util.List": case "java.util.Collection": case "java.lang.Iterable": return List.of("java.util.ArrayList");
            case "java.util.Map": return List.of("java.util.HashMap");
            case "java.util.Set": return List.of("java.util.HashSet");
            case "android.widget.ListAdapter": case "android.widget.SpinnerAdapter": return List.of("android.widget.ArrayAdapter");
            default: return List.of();
        }
    }

    /** Adds "new X(...)": a constructor call, or an anonymous class for interfaces and abstract classes. */
    private void constructable(TypeElement t, String name, String importName, TypeMirror target, int score) {
        ElementKind k = t.getKind();
        if (k == ElementKind.ENUM || k == ElementKind.ANNOTATION_TYPE || t.getSimpleName().contentEquals("R")) return;
        boolean abstractType = k == ElementKind.INTERFACE || t.getModifiers().contains(Modifier.ABSTRACT);
        List<ExecutableElement> ctors = new ArrayList<>();
        for (Element e : t.getEnclosedElements()) {
            if (e.getKind() == ElementKind.CONSTRUCTOR && (types.accessible(e, scope.enclosing(), scope.pkg())
                    || abstractType && !e.getModifiers().contains(Modifier.PRIVATE))) ctors.add((ExecutableElement) e);
        }
        if (k != ElementKind.INTERFACE && ctors.isEmpty()) return;
        // nobody implements java.util.List by hand
        if (abstractType && abstractMethods(t).size() > 10) return;
        ctors.sort(Comparator.comparingInt(c -> c.getParameters().size()));
        String label = t.getSimpleName().toString();
        String detail = typeDetail(t);
        Item i;
        if (abstractType) {
            if (callFollows) {
                i = add(label, name, LangTypes.kind(t), detail, score);
            } else {
                Set<String> imports = new LinkedHashSet<>();
                TypeMirror site = anonymousType(t, target);
                String args = "";
                if (site instanceof DeclaredType && !((DeclaredType) site).getTypeArguments().isEmpty()) {
                    List<String> l = new ArrayList<>();
                    for (TypeMirror a : ((DeclaredType) site).getTypeArguments()) {
                        l.add(types.name(a));
                        importsOf(a, imports);
                    }
                    args = "<" + String.join(", ", l) + ">";
                }
                boolean needsArguments = !ctors.isEmpty() && !ctors.get(0).getParameters().isEmpty();
                String body = anonymousBody(t, site, imports, needsArguments);
                i = add(label, name + args + (needsArguments ? "($0)" : "()") + " " + body, LangTypes.kind(t), detail, score);
                if (importName != null) i.imports.add(importName);
                i.imports.addAll(imports);
                return;
            }
        } else {
            boolean noArgs = ctors.get(ctors.size() - 1).getParameters().isEmpty();
            String generic = t.getTypeParameters().isEmpty() ? "" : "<>";
            i = add(label, callFollows ? name : name + generic + (noArgs ? "()$0" : "($0)"), "class",
                    detail, score);
        }
        if (importName != null) i.imports.add(importName);
    }

    /** The type to implement: arguments come from the expected type when it is concrete enough, otherwise raw. */
    private TypeMirror anonymousType(TypeElement t, TypeMirror target) {
        if (t.getTypeParameters().isEmpty()) return t.asType();
        if (target instanceof DeclaredType && !((DeclaredType) target).getTypeArguments().isEmpty()) {
            List<TypeMirror> args = new ArrayList<>();
            for (TypeMirror a : ((DeclaredType) target).getTypeArguments()) {
                if (a.getKind() == TypeKind.WILDCARD) {
                    WildcardType w = (WildcardType) a;
                    a = w.getSuperBound() != null ? w.getSuperBound() : w.getExtendsBound();
                }
                if (a == null || a.getKind() != TypeKind.DECLARED && a.getKind() != TypeKind.ARRAY) return s.types.erasure(t.asType());
                args.add(a);
            }
            return s.types.getDeclaredType(t, args.toArray(new TypeMirror[0]));
        }
        return s.types.erasure(t.asType());
    }

    private String anonymousBody(TypeElement t, TypeMirror site, Set<String> imports, boolean caretPlaced) {
        StringBuilder sb = new StringBuilder("{");
        String inner = indent + "    ";
        List<ExecutableElement> methods = abstractMethods(t);
        for (int i = 0; i < methods.size(); i++) {
            sb.append(i > 0 ? "\n" : "").append('\n').append(inner)
                    .append(stub(methods.get(i), site, inner, i == 0 && !caretPlaced, false, true, imports));
        }
        if (methods.isEmpty()) sb.append('\n').append(inner).append(caretPlaced ? "" : "$0");
        return sb.append('\n').append(indent).append('}').toString();
    }

    private List<ExecutableElement> abstractMethods(TypeElement t) {
        List<ExecutableElement> out = new ArrayList<>();
        Set<String> done = new HashSet<>();
        for (TypeElement c : types.hierarchy(t)) {
            boolean object = LangTypes.isObject(c);
            for (Element e : c.getEnclosedElements()) {
                if (e.getKind() != ElementKind.METHOD || e.getModifiers().contains(Modifier.STATIC)) continue;
                ExecutableElement m = (ExecutableElement) e;
                String key = m.getSimpleName() + types.parameters(m, t.asType(), false).toString();
                if (!done.add(key) || object || !m.getModifiers().contains(Modifier.ABSTRACT)) continue;
                boolean fromObject = false;
                TypeElement o = s.elements.getTypeElement("java.lang.Object");
                for (Element x : o.getEnclosedElements()) {
                    if (x.getKind() == ElementKind.METHOD && x.getSimpleName().equals(m.getSimpleName()) && x.getModifiers().contains(Modifier.PUBLIC)
                            && ((ExecutableElement) x).getParameters().size() == m.getParameters().size()) fromObject = true;
                }
                if (!fromObject) out.add(m);
            }
        }
        return out;
    }

    /** An overriding method; "at" is the indentation of its first line, which is not included in the result. */
    private String stub(ExecutableElement m, TypeMirror site, String at, boolean caret, boolean callSuper, boolean override, Set<String> imports) {
        StringBuilder sb = new StringBuilder();
        if (override) sb.append("@Override\n").append(at);
        if (m.getModifiers().contains(Modifier.PUBLIC) || LangTypes.enclosingType(m).getKind() == ElementKind.INTERFACE) sb.append("public ");
        else if (m.getModifiers().contains(Modifier.PROTECTED)) sb.append("protected ");
        return sb.append(header(m, site, at, caret, callSuper, imports, true)).toString();
    }

    private String header(ExecutableElement m, TypeMirror site, String at, boolean caret, boolean callSuper, Set<String> imports, boolean withType) {
        TypeMirror mt = types.memberType(site, m);
        if (site != null && s.types.isSameType(site, s.types.erasure(site))) mt = s.types.asMemberOf((DeclaredType) site, m);
        if (mt instanceof ExecutableType) {
            for (TypeMirror p : ((ExecutableType) mt).getParameterTypes()) importsOf(p, imports);
            importsOf(((ExecutableType) mt).getReturnType(), imports);
        }
        TypeMirror rt = types.returnType(m, site);
        String body = at + "    ";
        StringBuilder sb = new StringBuilder();
        if (withType && !m.getTypeParameters().isEmpty()) {
            List<String> names = new ArrayList<>();
            for (Element tp : m.getTypeParameters()) names.add(tp.getSimpleName().toString());
            sb.append('<').append(String.join(", ", names)).append("> ");
        }
        if (withType) sb.append(types.name(rt)).append(' ');
        sb.append(m.getSimpleName()).append('(').append(String.join(", ", types.parameters(m, site, true))).append(") {\n").append(body);
        String call = "super." + m.getSimpleName() + "(" + String.join(", ", types.parameterNames(m)) + ");";
        boolean isVoid = rt.getKind() == TypeKind.VOID;
        if (callSuper && isVoid) sb.append(call).append('\n').append(body).append(caret ? "$0" : "");
        else if (isVoid) sb.append(caret ? "$0" : "");
        else {
            if (caret) sb.append("$0\n").append(body);
            sb.append("return ").append(callSuper ? call : defaultValue(rt) + ";");
        }
        return sb.append('\n').append(at).append('}').toString();
    }

    private static String defaultValue(TypeMirror t) {
        if (t.getKind() == TypeKind.BOOLEAN) return "false";
        return t.getKind().isPrimitive() ? "0" : "null";
    }

    private void importsOf(TypeMirror t, Set<String> out) {
        if (t instanceof ArrayType) {
            importsOf(((ArrayType) t).getComponentType(), out);
        } else if (t.getKind() == TypeKind.DECLARED) {
            TypeElement e = types.element(t);
            if (e == null) return;
            TypeElement top = LangTypes.outermost(e);
            Name n = nameFor(top);
            if (n.importName != null) out.add(n.importName);
            for (TypeMirror a : ((DeclaredType) t).getTypeArguments()) importsOf(a, out);
        } else if (t.getKind() == TypeKind.WILDCARD) {
            WildcardType w = (WildcardType) t;
            if (w.getExtendsBound() != null) importsOf(w.getExtendsBound(), out);
            if (w.getSuperBound() != null) importsOf(w.getSuperBound(), out);
        }
    }

    // ---------------------------------------------------------------- how to write a class name

    private static final class Name {
        final String text;
        final String importName;

        Name(String text, String importName) {
            this.text = text;
            this.importName = importName;
        }
    }

    private void readImports() {
        if (importedNames != null) return;
        importedNames = new LinkedHashSet<>();
        importedStars = new LinkedHashSet<>();
        if (scope.unit.tree == null) return;
        for (ImportTree i : scope.unit.tree.getImports()) {
            String q = LangSession.str(i.getQualifiedIdentifier());
            if (q.endsWith(".*")) importedStars.add(q.substring(0, q.length() - 2));
            else if (!i.isStatic()) importedNames.add(q);
        }
    }

    private Name nameFor(TypeElement t) {
        Element up = t.getEnclosingElement();
        String fq = t.getQualifiedName().toString();
        String simple = t.getSimpleName().toString();
        readImports();
        if (importedNames.contains(fq)) return new Name(simple, null);
        if (up instanceof TypeElement) {
            for (TypeElement c : scope.classes) {
                if (types.hierarchy(c).contains(up) && !sameNameInside(t)) return new Name(simple, null);
            }
            Name outer = nameFor((TypeElement) up);
            return new Name(outer.text + "." + simple, outer.importName);
        }
        if (!(up instanceof PackageElement)) return new Name(simple, null); // local class
        return nameFor(((PackageElement) up).getQualifiedName().toString(), simple);
    }

    /** An inherited nested class can be hidden by another one with the same name closer to the caret. */
    private boolean sameNameInside(TypeElement t) {
        for (TypeElement c : scope.classes) {
            for (TypeElement h : types.hierarchy(c)) {
                for (Element e : h.getEnclosedElements()) {
                    if (e instanceof TypeElement && e.getSimpleName().equals(t.getSimpleName())) return !e.equals(t);
                }
            }
        }
        return false;
    }

    private Name nameFor(String pkg, String simple) {
        readImports();
        String fq = pkg.isEmpty() ? simple : pkg + "." + simple;
        if (importedNames.contains(fq)) return new Name(simple, null);
        PackageElement here = scope.pkg();
        boolean samePackage = here != null && here.getQualifiedName().contentEquals(pkg);
        for (String n : importedNames) if (n.endsWith("." + simple)) return new Name(samePackage ? simple : fq, null);
        if (samePackage || pkg.equals("java.lang") || importedStars.contains(pkg)) return new Name(simple, null);
        // a project class with the same simple name wins over an import
        if (here != null && s.elements.getTypeElement(here.isUnnamed() ? simple : here.getQualifiedName() + "." + simple) != null) return new Name(fq, null);
        return new Name(simple, fq);
    }

    // ---------------------------------------------------------------- classes by name

    private static final class Candidate {
        TypeElement type;
        Name name;
        int score;
    }

    private static final class Scored {
        LangClasspath.Entry entry;
        int score;
    }

    /** Project classes and classes from the index that match the prefix, best first. */
    private List<Candidate> classes(boolean forNew) {
        List<Candidate> out = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        int bias = prefix.isEmpty() || Character.isUpperCase(prefix.charAt(0)) ? 0 : 250;
        for (LangSession.Unit u : s.units.values()) {
            for (com.sun.source.tree.ClassTree c : LangSession.topLevel(u.tree)) {
                Element e = s.trees.getElement(TreePath.getPath(u.tree, c));
                if (e instanceof TypeElement) projectClass((TypeElement) e, bias, out, seen);
            }
        }
        for (TypeElement c : scope.classes) {
            for (TypeElement h : types.hierarchy(c)) {
                if (LangTypes.isObject(h)) continue;
                for (Element e : h.getEnclosedElements()) {
                    int m = e instanceof TypeElement ? match(e.getSimpleName()) : -1;
                    if (m >= 0 && types.accessible(e, scope.enclosing(), scope.pkg()) && seen.add(((TypeElement) e).getQualifiedName().toString())) {
                        candidate((TypeElement) e, m + bias + 110, out);
                    }
                }
            }
        }
        readImports();
        List<Scored> scored = new ArrayList<>();
        for (LangClasspath.Entry e : cp.index().classes) {
            if (e.pkg.isEmpty() || e.pkg.equals("android") && e.local.startsWith("R")) continue;
            int m = match(e.simple);
            if (m < 0) continue;
            boolean popular = POPULAR.contains(e.simple);
            boolean imported = importedNames.contains(e.fq) || importedStars.contains(e.pkg) && !e.nested();
            boolean outerImported = e.nested() && importedNames.contains(e.fq.substring(0, e.fq.length() - e.simple.length() - 1));
            boolean lang = e.pkg.equals("java.lang") && !e.nested();
            if (prefix.isEmpty() && !(imported || popular && e.tier <= 1)) continue;
            Scored x = new Scored();
            x.entry = e;
            x.score = m + bias + (imported ? 100 : outerImported ? 20 : lang ? 130 : 180 + e.tier * 60) - (popular ? 50 : 0) + (e.nested() ? 90 : 0);
            scored.add(x);
        }
        scored.sort(Comparator.comparingInt((Scored x) -> x.score).thenComparingInt(x -> x.entry.simple.length()).thenComparing(x -> x.entry.fq));
        int taken = 0;
        for (Scored x : scored) {
            if (taken >= MAX_ITEMS) break;
            if (!seen.add(x.entry.fq)) continue;
            Object usable = cp.classFacts.get(x.entry.fq);
            if (Boolean.FALSE.equals(usable)) continue;
            TypeElement t = s.elements.getTypeElement(x.entry.fq);
            if (usable == null) {
                usable = t != null && LangImports.publicChain(t);
                cp.classFacts.put(x.entry.fq, usable);
            }
            if (t == null || Boolean.FALSE.equals(usable)) continue;
            if (forNew && (t.getKind() == ElementKind.ENUM || t.getKind() == ElementKind.ANNOTATION_TYPE)) continue;
            candidate(t, x.score, out);
            taken++;
        }
        return out;
    }

    private void projectClass(TypeElement t, int bias, List<Candidate> out, Set<String> seen) {
        int m = match(t.getSimpleName());
        if (m >= 0 && !t.getSimpleName().toString().startsWith(LangScope.DUMMY) && seen.add(t.getQualifiedName().toString())
                && (t.getModifiers().contains(Modifier.PUBLIC) || types.packageOf(t).equals(scope.pkg()))) {
            candidate(t, m + bias + 80, out);
        }
    }

    private void candidate(TypeElement t, int score, List<Candidate> out) {
        Candidate c = new Candidate();
        c.type = t;
        c.name = nameFor(t);
        c.score = score;
        out.add(c);
    }

    private void addClasses(int extra) {
        for (Candidate c : classes(false)) {
            Item i = add(c.type.getSimpleName().toString(), c.name.text, LangTypes.kind(c.type), typeDetail(c.type), c.score + extra);
            if (c.name.importName != null) i.imports.add(c.name.importName);
        }
    }

    // ---------------------------------------------------------------- bare identifiers

    private void bare(int p, LangLexer.Tok prev) {
        if (scope.path == null) return;
        boolean inClass = !scope.classes.isEmpty();
        if (!inClass) {
            for (String k : "public class interface enum final abstract import package".split(" ")) keyword(k, 0);
            if (prev != null && (prev.is("extends") || prev.is("implements"))) addClasses(0);
            return;
        }
        boolean typeOnly = prev != null && (prev.is("extends") || prev.is("implements") || prev.is("throws") || prev.is("instanceof"));
        if (typeOnly) {
            addClasses(0);
            return;
        }
        boolean named = prev != null && (prev.type == LangLexer.IDENT || prev.is("]") && p > 0 && lexer.code.get(p - 1).is("[")
                || prev.is(">") || LangLexer.PRIMITIVES.contains(prev.text));
        if (scope.atClassLevel()) {
            classLevel(p, named);
            return;
        }
        if (named && !prev.is("else")) {
            variableNames(prev);
            return;
        }

        List<TypeMirror> expected = scope.expected();
        for (Element e : scope.locals) {
            int m = match(e.getSimpleName());
            if (m < 0) continue;
            if (e instanceof TypeElement) add(e.getSimpleName().toString(), e.getSimpleName().toString(), "class", "local class", m);
            else add(e.getSimpleName().toString(), e.getSimpleName().toString(), "variable", types.name(e.asType()), m - 20 + fit(e.asType(), expected));
        }
        Set<String> shadowed = new HashSet<>();
        for (Element e : scope.locals) shadowed.add(e.getSimpleName().toString());
        for (int i = 0; i < scope.classes.size(); i++) {
            TypeElement c = scope.classes.get(i);
            List<TypeElement> chain = types.hierarchy(c);
            int before = items.size();
            addMembers(chain, c.asType(), scope.statics.get(i), false, 20 + i * 30, expected);
            for (int k = items.size() - 1; k >= before; k--) {
                if (shadowed.contains(items.get(k).label) && !items.get(k).kind.equals("method")) items.remove(k);
            }
        }
        enumConstants();
        addClasses(0);
        boolean statement = statementStart(p, prev);
        if (statement) snippets();
        for (TypeMirror x : expected) {
            if (x.getKind() != TypeKind.BOOLEAN) continue;
            keyword("true", -500);
            keyword("false", -500);
            break;
        }
        keywords(statement);
    }

    private void enumConstants() {
        TreePath p = scope.path.getParentPath();
        while (p != null && !(p.getLeaf() instanceof CaseTree) && !(p.getLeaf() instanceof StatementTree)) p = p.getParentPath();
        if (p == null || !(p.getLeaf() instanceof CaseTree) || p.getParentPath() == null || !(p.getParentPath().getLeaf() instanceof SwitchTree)) return;
        SwitchTree sw = (SwitchTree) p.getParentPath().getLeaf();
        TypeElement t = types.element(s.trees.getTypeMirror(new TreePath(p.getParentPath(), sw.getExpression())));
        if (t == null || t.getKind() != ElementKind.ENUM) return;
        for (Element e : t.getEnclosedElements()) {
            int m = match(e.getSimpleName());
            if (e.getKind() == ElementKind.ENUM_CONSTANT && m >= 0) {
                add(e.getSimpleName().toString(), e.getSimpleName().toString(), "constant", types.name(t.asType()), m - 600);
            }
        }
    }

    /** "Button bu|": suggest names for the new variable. */
    private void variableNames(LangLexer.Tok prev) {
        String type = prev.text;
        if (prev.type != LangLexer.IDENT) return;
        String n = LangTypes.decapitalize(type);
        LinkedHashSet<String> names = new LinkedHashSet<>();
        names.add(n);
        for (int i = 1; i < n.length(); i++) if (Character.isUpperCase(n.charAt(i))) names.add(LangTypes.decapitalize(n.substring(i)));
        int k = 0;
        for (String x : names) {
            int m = match(x);
            if (m >= 0) add(x, x, "variable", type, m + k++);
        }
    }

    private boolean statementStart(int p, LangLexer.Tok prev) {
        if (prev == null) return false;
        if (prev.is("{")) return p < 1 || !(lexer.code.get(p - 1).is("=") || lexer.code.get(p - 1).is("]") || lexer.code.get(p - 1).is(","));
        if (prev.is("}") || prev.is(";") || prev.is("else") || prev.is("do") || prev.is("->")) {
            if (!prev.is(";")) return true;
            int depth = 0;
            for (int i = p; i >= 0; i--) { // the ";" of a for header
                LangLexer.Tok t = lexer.code.get(i);
                if (t.is(")")) depth++;
                if (t.is("{") || t.is("}")) return true;
                if (t.is("(") && depth-- == 0) return !(i > 0 && lexer.code.get(i - 1).is("for"));
            }
            return true;
        }
        if (prev.is(":")) {
            for (int i = p - 1; i >= 0; i--) {
                LangLexer.Tok t = lexer.code.get(i);
                if (t.is("case") || t.is("default")) return true;
                if (t.is("?") || t.is("(") || t.is(";") || t.is("{") || t.is("}")) return false;
            }
        }
        if (prev.is(")")) {
            int depth = 0;
            for (int i = p; i >= 0; i--) {
                LangLexer.Tok t = lexer.code.get(i);
                if (t.is(")")) depth++;
                if (t.is("(") && --depth == 0) {
                    return i > 0 && (lexer.code.get(i - 1).is("if") || lexer.code.get(i - 1).is("for") || lexer.code.get(i - 1).is("while"));
                }
            }
        }
        return false;
    }

    // ---------------------------------------------------------------- keywords and snippets

    private void keyword(String k, int extra) {
        int m = match(k);
        if (m < 0 || m >= 300) return;
        for (Item i : items) if ((i.kind.equals("snippet") || i.kind.equals("keyword")) && i.label.equals(k)) return;
        add(k, k, "keyword", "keyword", m + (prefix.isEmpty() ? 420 : 45) + extra);
    }

    private void keywords(boolean statement) {
        for (String k : "true false null this super new instanceof".split(" ")) keyword(k, 0);
        for (String k : "int double boolean char long float byte short final".split(" ")) keyword(k, statement ? 0 : 60);
        if (!statement) return;
        for (String k : ("return break continue if else for while do switch case default try catch finally throw synchronized assert "
                + "class void").split(" ")) keyword(k, 0);
    }

    private Item snippet(String label, String detail, String body, String importName) {
        int m = match(label);
        if (m < 0 || m >= 300) return null;
        int score = prefix.isEmpty() ? 300 : label.equalsIgnoreCase(prefix) ? -60 : m + 60;
        Item i = add(label, body.replace("\n", "\n" + indent), "snippet", detail, score);
        if (importName != null) {
            TypeElement t = s.elements.getTypeElement(importName);
            Name n = t == null ? new Name("", null) : nameFor(t);
            if (n.importName != null) i.imports.add(n.importName);
        }
        return i;
    }

    /** The expression that yields a Context at the caret: this, MainActivity.this or a fallback. */
    private String context() {
        TypeElement ctx = s.elements.getTypeElement("android.content.Context");
        for (int i = 0; ctx != null && i < scope.classes.size(); i++) {
            TypeElement c = scope.classes.get(i);
            if (scope.statics.get(i)) break;
            if (s.types.isSubtype(c.asType(), ctx.asType())) return i == 0 ? "this" : c.getSimpleName() + ".this";
        }
        return "context";
    }

    private void snippets() {
        String tag = "TAG";
        for (TypeElement c : scope.classes) if (c.getSimpleName().length() > 0) tag = c.getSimpleName().toString();
        snippet("Toast", "Toast.makeText(...).show()", "Toast.makeText(" + context() + ", \"$0\", Toast.LENGTH_SHORT).show();", "android.widget.Toast");
        snippet("Log", "Log.d(tag, message)", "Log.d(\"" + tag + "\", \"$0\");", "android.util.Log");
        snippet("fori", "for (int i = 0; ...)", "for (int i = 0; i < $0; i++) {\n    \n}", null);
        snippet("for", "for (int i = 0; ...)", "for (int i = 0; i < $0; i++) {\n    \n}", null);
        snippet("foreach", "for (T item : items)", "for ($0 : ) {\n    \n}", null);
        snippet("if", "if (...) { }", "if ($0) {\n    \n}", null);
        snippet("ifelse", "if (...) { } else { }", "if ($0) {\n    \n} else {\n    \n}", null);
        snippet("while", "while (...) { }", "while ($0) {\n    \n}", null);
        snippet("dowhile", "do { } while (...)", "do {\n    \n} while ($0);", null);
        snippet("switch", "switch (...) { case }", "switch ($0) {\n    case 1:\n        break;\n    default:\n        break;\n}", null);
        snippet("sout", "System.out.println()", "System.out.println($0);", null);
        snippet("trycatch", "try { } catch (Exception e) { }", "try {\n    $0\n} catch (Exception e) {\n    e.printStackTrace();\n}", null);
        snippet("try", "try { } catch (Exception e) { }", "try {\n    $0\n} catch (Exception e) {\n    e.printStackTrace();\n}", null);
        snippet("fbc", "findViewById with a cast", "Button button = (Button) findViewById(R.id.$0);", "android.widget.Button");
    }

    // ---------------------------------------------------------------- class level

    /** Overridable methods, modifiers and types. Whatever part of a declaration is already typed is not repeated. */
    private void classLevel(int p, boolean named) {
        int first = p;
        boolean hasOverride = false;
        boolean hasType = false;
        boolean hasModifier = false;
        while (first >= 0) {
            LangLexer.Tok t = lexer.code.get(first);
            if (t.is(";") || t.is("{") || t.is("}") || t.is("=") || t.is("(")) break;
            if (t.is("Override")) hasOverride = true;
            else if (LangLexer.MODIFIERS.contains(t.text)) hasModifier = true;
            else if (!t.is("@") && !t.is(")")) hasType = true;
            first--;
        }
        TypeElement c = scope.enclosing();
        Set<ExecutableElement> have = new HashSet<>();
        for (Element e : c.getEnclosedElements()) {
            if (e.getKind() == ElementKind.METHOD) have.addAll(types.overridden((ExecutableElement) e));
        }
        if (!hasType || named) {
            Set<String> seen = new HashSet<>();
            for (TypeElement h : types.hierarchy(c)) {
                if (h == c) continue;
                for (Element e : h.getEnclosedElements()) {
                    if (e.getKind() != ElementKind.METHOD) continue;
                    int m = match(e.getSimpleName());
                    Set<Modifier> mods = e.getModifiers();
                    if (m < 0 || mods.contains(Modifier.STATIC) || mods.contains(Modifier.PRIVATE)) continue;
                    ExecutableElement x = (ExecutableElement) e;
                    if (!seen.add(e.getSimpleName() + types.parameters(x, c.asType(), false).toString())) continue;
                    if (mods.contains(Modifier.FINAL) || have.contains(x) || !types.accessible(e, c, scope.pkg())) continue;
                    Integer rank = OVERRIDES.get(e.getSimpleName().toString());
                    boolean abs = mods.contains(Modifier.ABSTRACT);
                    if (prefix.isEmpty() && rank == null && !abs) continue;
                    Set<String> imports = new LinkedHashSet<>();
                    boolean callSuper = !abs;
                    String insert = hasType || hasModifier
                            ? header(x, c.asType(), indent, true, callSuper, imports, !hasType)
                            : stub(x, c.asType(), indent, true, callSuper, !hasOverride, imports);
                    int score = m + (abs ? -40 : rank != null ? rank * 4 : 90) + x.getParameters().size() * 3
                            + (s.elements.isDeprecated(e) && rank == null ? 80 : 0);
                    Item i = add(e.getSimpleName().toString(), insert, "snippet", types.signature(x, c.asType(), true), score);
                    i.imports.addAll(imports);
                }
            }
        }
        if (named) {
            if (p >= 0) variableNames(lexer.code.get(p));
            return;
        }
        for (String k : ("public private protected static final abstract void int double boolean char long float byte short class "
                + "interface enum synchronized").split(" ")) keyword(k, prefix.isEmpty() ? -300 : 0);
        addClasses(100);
    }
}
