import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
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
import javax.lang.model.element.TypeParameterElement;
import javax.lang.model.element.VariableElement;
import javax.lang.model.type.ArrayType;
import javax.lang.model.type.DeclaredType;
import javax.lang.model.type.ExecutableType;
import javax.lang.model.type.IntersectionType;
import javax.lang.model.type.TypeKind;
import javax.lang.model.type.TypeMirror;
import javax.lang.model.type.TypeVariable;
import javax.lang.model.type.UnionType;
import javax.lang.model.type.WildcardType;

/** Readable names for elements and types, plus questions about members and overriding. */
final class LangTypes {
    private final LangSession s;

    LangTypes(LangSession s) {
        this.s = s;
    }

    static TypeElement enclosingType(Element e) {
        Element p = e;
        while (p != null && !(p instanceof TypeElement)) p = p.getEnclosingElement();
        return (TypeElement) p;
    }

    static TypeElement outermost(Element e) {
        TypeElement t = enclosingType(e);
        while (t != null && t.getEnclosingElement() instanceof Element) {
            TypeElement up = enclosingType(t.getEnclosingElement());
            if (up == null) break;
            t = up;
        }
        return t;
    }

    PackageElement packageOf(Element e) {
        return s.elements.getPackageOf(e);
    }

    /** View.OnClickListener for a nested class, Button for a top-level one. */
    static String nestedName(TypeElement t) {
        String n = t.getSimpleName().toString();
        for (Element p = t.getEnclosingElement(); p instanceof TypeElement; p = p.getEnclosingElement()) {
            if (!p.getSimpleName().toString().isEmpty()) n = p.getSimpleName() + "." + n;
        }
        return n;
    }

    String name(TypeMirror t) {
        return name(t, 0);
    }

    private String name(TypeMirror t, int depth) {
        if (t == null || depth > 6) return "?";
        switch (t.getKind()) {
            case DECLARED: {
                DeclaredType d = (DeclaredType) t;
                TypeElement el = (TypeElement) d.asElement();
                String n = nestedName(el);
                if (el.getSimpleName().length() == 0) {
                    // anonymous class: show what it implements
                    List<? extends TypeMirror> i = el.getInterfaces();
                    return name(i.isEmpty() ? el.getSuperclass() : i.get(0), depth + 1);
                }
                if (d.getTypeArguments().isEmpty()) return n;
                StringBuilder sb = new StringBuilder(n).append('<');
                boolean first = true;
                for (TypeMirror a : d.getTypeArguments()) {
                    if (!first) sb.append(", ");
                    first = false;
                    sb.append(name(a, depth + 1));
                }
                return sb.append('>').toString();
            }
            case ARRAY: return name(((ArrayType) t).getComponentType(), depth) + "[]";
            case TYPEVAR: {
                TypeVariable v = (TypeVariable) t;
                String n = v.asElement().getSimpleName().toString();
                if (Character.isJavaIdentifierStart(n.isEmpty() ? ' ' : n.charAt(0)) && !n.startsWith("capture")) return n;
                String up = name(v.getUpperBound(), depth + 1);
                return up.equals("Object") ? "?" : "? extends " + up;
            }
            case WILDCARD: {
                WildcardType w = (WildcardType) t;
                if (w.getExtendsBound() != null) return "? extends " + name(w.getExtendsBound(), depth + 1);
                if (w.getSuperBound() != null) return "? super " + name(w.getSuperBound(), depth + 1);
                return "?";
            }
            case INTERSECTION: return name(((IntersectionType) t).getBounds().get(0), depth + 1);
            case UNION: {
                StringBuilder sb = new StringBuilder();
                for (TypeMirror a : ((UnionType) t).getAlternatives()) sb.append(sb.length() > 0 ? " | " : "").append(name(a, depth + 1));
                return sb.toString();
            }
            default: {
                String n = t.toString();
                return n.substring(n.lastIndexOf('.') + 1);
            }
        }
    }

    TypeMirror memberType(TypeMirror site, Element e) {
        if (site instanceof DeclaredType && site.getKind() == TypeKind.DECLARED) {
            try {
                return s.types.asMemberOf((DeclaredType) site, e);
            } catch (RuntimeException ex) {
                // not a member after all, e.g. broken code
            }
        }
        return e.asType();
    }

    private static final Map<String, String[]> KNOWN_NAMES = new HashMap<>();

    static {
        String[][] k = {
            {"onCreate", "savedInstanceState"}, {"onClick(View", "v"}, {"onClick(DialogInterface", "dialog", "which"},
            {"onLongClick", "v"}, {"onItemClick", "parent", "view", "position", "id"},
            {"onItemLongClick", "parent", "view", "position", "id"}, {"onItemSelected", "parent", "view", "position", "id"},
            {"onNothingSelected", "parent"}, {"onCheckedChanged(CompoundButton", "buttonView", "isChecked"},
            {"onCheckedChanged(RadioGroup", "group", "checkedId"}, {"onProgressChanged(SeekBar", "seekBar", "progress", "fromUser"},
            {"onStartTrackingTouch", "seekBar"}, {"onStopTrackingTouch", "seekBar"},
            {"beforeTextChanged", "s", "start", "count", "after"}, {"onTextChanged", "s", "start", "before", "count"},
            {"afterTextChanged", "s"}, {"onTouch", "v", "event"}, {"onKey(View", "v", "keyCode", "event"},
            {"onFocusChange", "v", "hasFocus"}, {"onEditorAction", "v", "actionId", "event"},
            {"compare", "o1", "o2"}, {"compareTo", "o"}, {"equals", "obj"}, {"onRatingChanged", "ratingBar", "rating", "fromUser"},
            {"onDateSet", "view", "year", "month", "dayOfMonth"}, {"onTimeSet", "view", "hourOfDay", "minute"},
        };
        for (String[] a : k) KNOWN_NAMES.put(a[0], java.util.Arrays.copyOfRange(a, 1, a.length));
    }

    /** Parameter names from the class file, the SDK stubs, a table of well-known callbacks, or derived from the types. */
    List<String> parameterNames(ExecutableElement m) {
        List<String> names = new ArrayList<>();
        boolean real = true;
        for (VariableElement p : m.getParameters()) {
            String n = p.getSimpleName().toString();
            names.add(n);
            if (n.isEmpty() || n.matches("(arg|var|param|p)\\d+")) real = false;
        }
        if (real) return names;
        String method = m.getSimpleName().toString();
        TypeElement owner = enclosingType(m);
        String[] known = KNOWN_NAMES.get(method);
        if (known == null) known = KNOWN_NAMES.get(method + "(" + LangClasspath.simpleErasure(name(m.getParameters().get(0).asType())));
        if (known != null && known.length == names.size()) return List.of(known);
        TypeElement top = outermost(m);
        if (top != null && owner != null) {
            StringBuilder key = new StringBuilder(owner.getQualifiedName()).append('#').append(method).append('(');
            for (VariableElement p : m.getParameters()) key.append(LangClasspath.simpleErasure(name(p.asType()))).append(',');
            List<String> stub = s.cp.stubParameterNames(top.getQualifiedName().toString(), key.append(')').toString());
            if (stub != null && stub.size() == names.size()) return stub;
        }
        Set<String> taken = new HashSet<>();
        for (int i = 0; i < names.size(); i++) {
            String n = nameFor(m.getParameters().get(i).asType());
            String unique = n;
            for (int k = 2; !taken.add(unique); k++) unique = n + k;
            names.set(i, unique);
        }
        return names;
    }

    /** A variable name that fits the type: Button -> button, int -> i, String[] -> strings. */
    String nameFor(TypeMirror t) {
        String n = LangClasspath.simpleErasure(name(t));
        if (n.endsWith("[]")) return decapitalize(n.replace("[]", "")) + "s";
        switch (n) {
            case "int": return "i";
            case "long": return "l";
            case "boolean": return "b";
            case "float": return "f";
            case "double": return "d";
            case "char": return "c";
            case "byte": return "b";
            case "short": return "s";
            case "String": case "CharSequence": return "s";
            case "Bundle": return "bundle";
            default: return decapitalize(n);
        }
    }

    static String decapitalize(String n) {
        if (n.isEmpty()) return "value";
        String d = Character.toLowerCase(n.charAt(0)) + n.substring(1);
        return LangLexer.KEYWORDS.contains(d) ? d + "Value" : d;
    }

    List<String> parameters(ExecutableElement m, TypeMirror site, boolean withNames) {
        TypeMirror mt = memberType(site, m);
        List<? extends TypeMirror> types = mt instanceof ExecutableType ? ((ExecutableType) mt).getParameterTypes() : List.of();
        List<String> names = withNames ? parameterNames(m) : null;
        List<String> out = new ArrayList<>();
        for (int i = 0; i < types.size(); i++) {
            String n = name(types.get(i));
            if (m.isVarArgs() && i == types.size() - 1 && n.endsWith("[]")) n = n.substring(0, n.length() - 2) + "...";
            out.add(names == null || i >= names.size() ? n : n + " " + names.get(i));
        }
        return out;
    }

    TypeMirror returnType(ExecutableElement m, TypeMirror site) {
        // getClass() and clone() on arrays aside, the declared type seen from the receiver is what people expect
        TypeMirror mt = memberType(site, m);
        return mt instanceof ExecutableType ? ((ExecutableType) mt).getReturnType() : m.getReturnType();
    }

    String signature(ExecutableElement m, TypeMirror site, boolean withNames) {
        String params = "(" + String.join(", ", parameters(m, site, withNames)) + ")";
        if (m.getKind() == ElementKind.CONSTRUCTOR) return enclosingType(m).getSimpleName() + params;
        return name(returnType(m, site)) + " " + m.getSimpleName() + params;
    }

    String signature(Element e, TypeMirror site) {
        if (e instanceof ExecutableElement) return signature((ExecutableElement) e, site, true);
        if (e instanceof TypeElement) {
            TypeElement t = (TypeElement) e;
            StringBuilder sb = new StringBuilder(kind(e)).append(' ').append(nestedName(t));
            List<? extends TypeParameterElement> tps = t.getTypeParameters();
            if (!tps.isEmpty()) {
                sb.append('<');
                for (int i = 0; i < tps.size(); i++) sb.append(i > 0 ? ", " : "").append(tps.get(i).getSimpleName());
                sb.append('>');
            }
            TypeMirror sup = t.getSuperclass();
            if (sup.getKind() == TypeKind.DECLARED && t.getKind() == ElementKind.CLASS && !name(sup).equals("Object")) {
                sb.append(" extends ").append(name(sup));
            }
            if (!t.getInterfaces().isEmpty()) {
                sb.append(t.getKind() == ElementKind.INTERFACE ? " extends " : " implements ");
                for (int i = 0; i < t.getInterfaces().size(); i++) sb.append(i > 0 ? ", " : "").append(name(t.getInterfaces().get(i)));
            }
            return sb.toString();
        }
        if (e instanceof VariableElement) {
            String type = name(e.getKind() == ElementKind.FIELD ? memberType(site, e) : e.asType());
            Object c = ((VariableElement) e).getConstantValue();
            String value = c == null ? "" : " = " + LangSession.unescape(s.elements.getConstantExpression(c));
            return type + " " + e.getSimpleName() + value;
        }
        if (e instanceof PackageElement) return "package " + ((PackageElement) e).getQualifiedName();
        return e.toString();
    }

    static String kind(Element e) {
        switch (e.getKind()) {
            case CLASS: return "class";
            case INTERFACE: case ANNOTATION_TYPE: return "interface";
            case ENUM: return "enum";
            case METHOD: return "method";
            case CONSTRUCTOR: return "constructor";
            case PARAMETER: case EXCEPTION_PARAMETER: return "parameter";
            case LOCAL_VARIABLE: case RESOURCE_VARIABLE: return "variable";
            case ENUM_CONSTANT: return "constant";
            case FIELD: return isConstant(e) ? "constant" : "field";
            case PACKAGE: return "package";
            case TYPE_PARAMETER: return "type-parameter";
            default: return e instanceof TypeElement ? "class" : "variable";
        }
    }

    static boolean isConstant(Element e) {
        return e.getModifiers().contains(Modifier.STATIC) && e.getModifiers().contains(Modifier.FINAL);
    }

    String owner(Element e) {
        if (e instanceof PackageElement) return ((PackageElement) e).getQualifiedName().toString();
        if (e instanceof TypeElement && e.getEnclosingElement() instanceof PackageElement) return packageOf(e).getQualifiedName().toString();
        Element p = e.getEnclosingElement();
        if (p instanceof ExecutableElement) {
            TypeElement t = enclosingType(p);
            String m = p.getKind() == ElementKind.CONSTRUCTOR ? t.getSimpleName().toString() : p.getSimpleName().toString();
            return typeLabel(t) + "." + m;
        }
        TypeElement t = p == null ? null : enclosingType(p);
        return t == null ? "" : typeLabel(t);
    }

    private String typeLabel(TypeElement t) {
        String q = t.getQualifiedName().toString();
        return q.isEmpty() ? name(t.asType()) : q;
    }

    // ---------------------------------------------------------------- hierarchy

    TypeElement element(TypeMirror t) {
        Element e = t == null ? null : s.types.asElement(t);
        return e instanceof TypeElement ? (TypeElement) e : null;
    }

    /** The class itself, then superclasses, then all interfaces; Object is always last. */
    List<TypeElement> hierarchy(TypeElement t) {
        Set<TypeElement> out = new LinkedHashSet<>();
        List<TypeElement> chain = new ArrayList<>();
        for (TypeElement c = t; c != null && chain.size() < 64; c = element(c.getSuperclass())) {
            if (chain.contains(c)) break;
            chain.add(c);
        }
        out.addAll(chain);
        for (TypeElement c : chain) interfaces(c, out, 0);
        TypeElement object = s.elements.getTypeElement("java.lang.Object");
        if (object != null) {
            out.remove(object);
            out.add(object);
        }
        return new ArrayList<>(out);
    }

    private void interfaces(TypeElement t, Set<TypeElement> out, int depth) {
        if (depth > 32) return;
        for (TypeMirror i : t.getInterfaces()) {
            TypeElement e = element(i);
            if (e != null && out.add(e)) interfaces(e, out, depth + 1);
        }
    }

    static boolean isObject(TypeElement t) {
        return t != null && t.getQualifiedName().contentEquals("java.lang.Object");
    }

    /** Is member e visible from code inside class from (null = nowhere special)? */
    boolean accessible(Element e, TypeElement from, PackageElement pkg) {
        Set<Modifier> m = e.getModifiers();
        if (m.contains(Modifier.PUBLIC)) return true;
        TypeElement owner = enclosingType(e.getEnclosingElement() == null ? e : e.getEnclosingElement());
        if (owner != null && owner.getKind() == ElementKind.INTERFACE && !m.contains(Modifier.PRIVATE)) return true;
        if (m.contains(Modifier.PRIVATE)) return from != null && outermost(from) == outermost(e);
        if (pkg != null && packageOf(e).equals(pkg)) return true;
        if (m.contains(Modifier.PROTECTED)) {
            for (TypeElement c = from; c != null; c = enclosingType(c.getEnclosingElement())) {
                if (owner != null && s.types.isSubtype(s.types.erasure(c.asType()), s.types.erasure(owner.asType()))) return true;
            }
        }
        return false;
    }

    /** The method and everything it overrides or implements. */
    Set<ExecutableElement> overridden(ExecutableElement m) {
        Set<ExecutableElement> out = new LinkedHashSet<>();
        out.add(m);
        if (m.getKind() != ElementKind.METHOD || m.getModifiers().contains(Modifier.STATIC) || m.getModifiers().contains(Modifier.PRIVATE)) return out;
        TypeElement owner = enclosingType(m);
        for (TypeElement t : hierarchy(owner)) {
            if (t == owner) continue;
            for (Element e : t.getEnclosedElements()) {
                if (e.getKind() == ElementKind.METHOD && e.getSimpleName().equals(m.getSimpleName())
                        && s.elements.overrides(m, (ExecutableElement) e, owner)) out.add((ExecutableElement) e);
            }
        }
        return out;
    }
}
