package android.widget;

import android.content.Context;
import android.util.AttributeSet;

public class AutoCompleteTextView extends EditText {
    private ListAdapter adapter;
    private AdapterView.OnItemClickListener itemListener;

    public AutoCompleteTextView() { super(); }
    public AutoCompleteTextView(Context context) { super(context); }
    public AutoCompleteTextView(Context context, AttributeSet attrs) { super(context, attrs); }

    public <T extends ListAdapter> void setAdapter(T adapter) { this.adapter = adapter; }
    public ListAdapter getAdapter() { return adapter; }
    public void setThreshold(int threshold) { labAttr("android:completionThreshold", String.valueOf(threshold)); }
    public void setOnItemClickListener(AdapterView.OnItemClickListener l) { itemListener = l; }
    public AdapterView.OnItemClickListener getOnItemClickListener() { return itemListener; }
    public void showDropDown() { }
    public void dismissDropDown() { }
}
