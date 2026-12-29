package android.widget;

import java.util.ArrayList;
import java.util.List;

public class Spinner extends AdapterView<ArrayAdapter<?>> {
    private ArrayAdapter<?> adapter;
    private int selectedPosition = 0;

    public void setAdapter(ArrayAdapter<?> adapter) {
        this.adapter = adapter;
        this.selectedPosition = 0;
    }

    public ArrayAdapter<?> getAdapter() {
        return adapter;
    }

    public void setSelection(int position) {
        this.selectedPosition = Math.max(0, position);
    }

    public int getSelectedItemPosition() {
        return selectedPosition;
    }

    public Object getSelectedItem() {
        if (adapter == null || selectedPosition < 0 || selectedPosition >= adapter.getCount()) return "";
        return adapter.getItem(selectedPosition);
    }

    public List<String> getItems() {
        List<String> out = new ArrayList<>();
        if (adapter == null) return out;
        for (int i = 0; i < adapter.getCount(); i++) {
            Object it = adapter.getItem(i);
            out.add(it == null ? "" : String.valueOf(it));
        }
        return out;
    }
}
