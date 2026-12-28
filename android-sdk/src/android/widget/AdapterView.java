package android.widget;

import android.view.View;

public class AdapterView<T> extends View {
    public interface OnItemClickListener {
        void onItemClick(AdapterView<?> parent, View view, int position, long id);
    }

    public Object getItemAtPosition(int position) {
        return null;
    }
}
