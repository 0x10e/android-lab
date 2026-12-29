package android.widget;

import android.content.Context;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;

import java.util.List;
import java.util.Map;

public class SimpleAdapter extends BaseAdapter {
    private final Context context;
    private final List<? extends Map<String, ?>> data;
    private final int resource;
    private final String[] from;
    private final int[] to;

    public SimpleAdapter(Context context, List<? extends Map<String, ?>> data, int resource, String[] from, int[] to) {
        this.context = context;
        this.data = data;
        this.resource = resource;
        this.from = from;
        this.to = to;
    }

    @Override public int getCount() { return data.size(); }
    @Override public Object getItem(int position) { return data.get(position); }
    @Override public long getItemId(int position) { return position; }

    @Override
    public View getView(int position, View convertView, ViewGroup parent) {
        View row = convertView != null ? convertView : LayoutInflater.from(context).inflate(resource, parent, false);
        for (int i = 0; i < to.length; i++) {
            View v = row.findViewById(to[i]);
            Object value = data.get(position).get(from[i]);
            if (v instanceof CompoundButton && value instanceof Boolean) ((CompoundButton) v).setChecked((Boolean) value);
            else if (v instanceof TextView) ((TextView) v).setText(value == null ? "" : value.toString());
            else if (v instanceof ImageView && value instanceof Integer) ((ImageView) v).setImageResource((Integer) value);
        }
        return row;
    }
}
