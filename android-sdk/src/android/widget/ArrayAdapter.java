package android.widget;

import android.content.Context;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import com.lab.LabRuntime;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

public class ArrayAdapter<T> extends BaseAdapter {
    private final Context context;
    private final int resource;

    /** The mark at the end of a stock row layout. */
    public final String labMark() {
        return resource == android.R.layout.simple_list_item_multiple_choice ? "check" : resource == android.R.layout.simple_list_item_single_choice ? "radio" : resource == android.R.layout.simple_list_item_checked ? "tick" : "";
    }

    private final int textViewId;
    private final List<T> items;
    private int dropDownResource;
    private boolean notifyOnChange = true;

    public ArrayAdapter(Context context, int resource) {
        this(context, resource, 0, new ArrayList<>());
    }

    public ArrayAdapter(Context context, int resource, int textViewResourceId) {
        this(context, resource, textViewResourceId, new ArrayList<>());
    }

    /** The adapter works on the array itself, so its size is fixed: add() throws like on Android. */
    public ArrayAdapter(Context context, int resource, T[] objects) {
        this(context, resource, 0, objects);
    }

    public ArrayAdapter(Context context, int resource, int textViewResourceId, T[] objects) {
        this(context, resource, textViewResourceId, objects == null ? null : LabRuntime.active ? Arrays.asList(objects) : new ArrayList<>(Arrays.asList(objects)));
    }

    public ArrayAdapter(Context context, int resource, List<T> objects) {
        this(context, resource, 0, objects);
    }

    public ArrayAdapter(Context context, int resource, int textViewResourceId, List<T> objects) {
        if (objects == null && LabRuntime.active) throw new NullPointerException("ArrayAdapter: objects == null");
        this.context = context;
        this.resource = resource;
        this.textViewId = textViewResourceId;
        this.dropDownResource = resource;
        this.items = objects != null ? objects : new ArrayList<>();
    }

    public static ArrayAdapter<CharSequence> createFromResource(Context context, int textArrayResId, int textViewResId) {
        return new ArrayAdapter<>(context, textViewResId, 0, context.getResources().getTextArray(textArrayResId));
    }

    private void changed() {
        if (notifyOnChange) notifyDataSetChanged();
    }

    public void add(T object) { items.add(object); changed(); }
    public void addAll(Collection<? extends T> collection) { items.addAll(collection); changed(); }
    @SuppressWarnings("unchecked")
    public void addAll(T... objects) { Collections.addAll(items, objects); changed(); }
    public void insert(T object, int index) { items.add(index, object); changed(); }
    public void remove(T object) { items.remove(object); changed(); }
    public void clear() { items.clear(); changed(); }
    public void sort(Comparator<? super T> comparator) { Collections.sort(items, comparator); changed(); }
    public void setNotifyOnChange(boolean notifyOnChange) { this.notifyOnChange = notifyOnChange; }

    @Override
    public void notifyDataSetChanged() {
        super.notifyDataSetChanged();
        notifyOnChange = true;
    }

    public Context getContext() { return context; }
    @Override public int getCount() { return items.size(); }
    @Override public T getItem(int position) { return items.get(position); }
    public int getPosition(T item) { return items.indexOf(item); }
    @Override public long getItemId(int position) { return position; }
    public void setDropDownViewResource(int resource) { dropDownResource = resource; }
    @Override public View getView(int position, View convertView, ViewGroup parent) { return row(position, convertView, parent, resource); }
    @Override public View getDropDownView(int position, View convertView, ViewGroup parent) { return row(position, convertView, parent, dropDownResource); }

    private View row(int position, View convertView, ViewGroup parent, int layout) {
        View v = convertView != null ? convertView : LayoutInflater.from(context).inflate(layout, parent, false);
        View t = textViewId == 0 ? v : v.findViewById(textViewId);
        if (!(t instanceof TextView)) {
            if (!LabRuntime.active) return new TextView(context);
            throw new IllegalStateException("ArrayAdapter requires the resource ID to be a TextView");
        }
        T item = getItem(position);
        ((TextView) t).setText(item instanceof CharSequence ? (CharSequence) item : String.valueOf(item));
        return v;
    }

    /** True when the rows are plain text in an android.R.layout row. */
    public final boolean labPlain() {
        return getClass() == ArrayAdapter.class && textViewId == 0 && (resource >>> 24) == 1;
    }

    public List<String> getStringItems() {
        List<String> out = new ArrayList<>(items.size());
        for (T item : items) {
            out.add(item == null ? "" : String.valueOf(item));
        }
        return out;
    }
}
