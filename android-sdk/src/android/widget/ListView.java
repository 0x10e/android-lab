package android.widget;

import java.util.ArrayList;
import java.util.List;

public class ListView extends AdapterView<ArrayAdapter<?>> {
    private ArrayAdapter<?> adapter;
    private AdapterView.OnItemClickListener itemClickListener;

    public void setAdapter(ArrayAdapter<?> adapter) {
        this.adapter = adapter;
    }

    public ArrayAdapter<?> getAdapter() {
        return this.adapter;
    }

    @Override
    public Object getItemAtPosition(int position) {
        if (adapter == null || position < 0 || position >= adapter.getCount()) return null;
        return adapter.getItem(position);
    }

    public List<String> getItems() {
        if (adapter == null) return new ArrayList<>();
        return adapter.getStringItems();
    }

    public void setOnItemClickListener(AdapterView.OnItemClickListener listener) {
        this.itemClickListener = listener;
    }

    public void performItemClick(int position) {
        if (itemClickListener != null && adapter != null && position >= 0 && position < adapter.getCount()) {
            itemClickListener.onItemClick(this, this, position, position);
        }
    }
}
