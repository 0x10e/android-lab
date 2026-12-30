package android.content;

import android.net.Uri;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

/** What kinds of intents a component wants. */
public class IntentFilter {
    public static final int SYSTEM_HIGH_PRIORITY = 1000;

    public static class MalformedMimeTypeException extends android.util.AndroidException {
        public MalformedMimeTypeException() { }
        public MalformedMimeTypeException(String name) { super(name); }
    }

    private final List<String> actions = new ArrayList<>();
    private final List<String> categories = new ArrayList<>();
    private final List<String> schemes = new ArrayList<>();
    private final List<String> types = new ArrayList<>();
    private int priority;

    public IntentFilter() { }
    public IntentFilter(String action) { addAction(action); }

    public IntentFilter(String action, String dataType) throws MalformedMimeTypeException {
        addAction(action);
        addDataType(dataType);
    }

    public IntentFilter(IntentFilter o) {
        actions.addAll(o.actions);
        categories.addAll(o.categories);
        schemes.addAll(o.schemes);
        types.addAll(o.types);
        priority = o.priority;
    }

    public final void setPriority(int priority) { this.priority = priority; }
    public final int getPriority() { return priority; }
    public final void addAction(String action) { if (!actions.contains(action)) actions.add(action); }
    public final int countActions() { return actions.size(); }
    public final String getAction(int index) { return actions.get(index); }
    public final boolean hasAction(String action) { return action != null && actions.contains(action); }
    public final Iterator<String> actionsIterator() { return actions.iterator(); }
    public final void addCategory(String category) { if (!categories.contains(category)) categories.add(category); }
    public final int countCategories() { return categories.size(); }
    public final String getCategory(int index) { return categories.get(index); }
    public final boolean hasCategory(String category) { return categories.contains(category); }
    public final void addDataScheme(String scheme) { if (!schemes.contains(scheme)) schemes.add(scheme); }
    public final boolean hasDataScheme(String scheme) { return schemes.contains(scheme); }
    public final void addDataType(String type) throws MalformedMimeTypeException {
        if (type.indexOf('/') <= 0) throw new MalformedMimeTypeException(type);
        types.add(type);
    }

    public final boolean labMatches(Intent i) {
        if (!hasAction(i.getAction())) return false;
        if (i.getCategories() != null && !categories.containsAll(i.getCategories())) return false;
        Uri data = i.getData();
        if (data == null) return schemes.isEmpty() && (types.isEmpty() ? i.getType() == null : i.getType() != null && types.contains(i.getType()));
        return schemes.contains(data.getScheme());
    }
}
