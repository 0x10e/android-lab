package android.widget;

import android.content.Context;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

public class ArrayAdapter<T> {
    private final List<T> items;

    public ArrayAdapter(Context context, int resource, List<T> objects) {
        this.items = objects != null ? objects : new ArrayList<>();
    }

    public ArrayAdapter(Context context, int resource, T[] objects) {
        this.items = new ArrayList<>();
        if (objects != null) {
            this.items.addAll(Arrays.asList(objects));
        }
    }

    public ArrayAdapter(Context context, int resource) {
        this.items = new ArrayList<>();
    }

    public void add(T object) {
        items.add(object);
    }

    public void remove(T object) {
        items.remove(object);
    }

    public void clear() {
        items.clear();
    }

    public int getCount() {
        return items.size();
    }

    public T getItem(int position) {
        return items.get(position);
    }

    public List<String> getStringItems() {
        List<String> out = new ArrayList<>(items.size());
        for (T item : items) {
            out.add(item == null ? "" : String.valueOf(item));
        }
        return out;
    }

    public void notifyDataSetChanged() {
        // State is read live at the end of execution
    }
}
