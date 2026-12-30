package android.widget;

import android.content.Context;
import android.util.AttributeSet;
import android.util.SparseBooleanArray;
import android.view.View;
import android.view.ViewGroup;
import com.lab.LabAttrs;

import java.util.Set;
import java.util.TreeSet;

public abstract class AbsListView extends AdapterView<ListAdapter> {
    public static final int CHOICE_MODE_NONE = 0;
    public static final int CHOICE_MODE_SINGLE = 1;
    public static final int CHOICE_MODE_MULTIPLE = 2;

    /** The browser scrolls the list, so this is never called. */
    public interface OnScrollListener {
        int SCROLL_STATE_IDLE = 0;
        int SCROLL_STATE_TOUCH_SCROLL = 1;
        int SCROLL_STATE_FLING = 2;
        void onScrollStateChanged(AbsListView view, int scrollState);
        void onScroll(AbsListView view, int firstVisibleItem, int visibleItemCount, int totalItemCount);
    }

    private ListAdapter adapter;
    private int choiceMode;
    private final TreeSet<Integer> checked = new TreeSet<>();

    public static class LayoutParams extends ViewGroup.LayoutParams {
        public LayoutParams(Context c, AttributeSet attrs) { super(c, attrs); }
        public LayoutParams(int w, int h) { super(w, h); }
    }

    public AbsListView() {
        this(null, null);
    }

    public AbsListView(Context context) {
        this(context, null);
    }

    public AbsListView(Context context, AttributeSet attrs) {
        super(context, attrs);
        LabAttrs a = LabAttrs.of(attrs);
        String mode = a == null ? null : a.get("android:choiceMode");
        if (mode != null) choiceMode = mode.startsWith("multiple") ? CHOICE_MODE_MULTIPLE : mode.equals("singleChoice") ? CHOICE_MODE_SINGLE : CHOICE_MODE_NONE;
        labEntries(a);
    }

    public AbsListView(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }
    public AbsListView(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    @Override
    protected void labSetEntries(ArrayAdapter<CharSequence> a) {
        setAdapter(a);
    }

    @Override
    public void setAdapter(ListAdapter adapter) {
        this.adapter = adapter;
        checked.clear();
        labSetAdapter(adapter);
    }

    @Override public ListAdapter getAdapter() { return adapter; }
    @Override public void setSelection(int position) { }
    @Override public View getSelectedView() { return null; }

    @Override
    public boolean performItemClick(View view, int position, long id) {
        if (choiceMode == CHOICE_MODE_MULTIPLE) setItemChecked(position, !checked.contains(position));
        else if (choiceMode == CHOICE_MODE_SINGLE) setItemChecked(position, true);
        return super.performItemClick(view, position, id);
    }

    public int getChoiceMode() { return choiceMode; }

    public void setChoiceMode(int choiceMode) {
        this.choiceMode = choiceMode;
        labAttr("android:choiceMode", choiceMode == CHOICE_MODE_MULTIPLE ? "multipleChoice" : choiceMode == CHOICE_MODE_SINGLE ? "singleChoice" : "none");
    }

    public void setItemChecked(int position, boolean value) {
        if (choiceMode == CHOICE_MODE_NONE) return;
        if (choiceMode == CHOICE_MODE_SINGLE) checked.clear();
        if (value) checked.add(position);
        else checked.remove(position);
    }

    public final Set<Integer> labChecked() { return checked; }
    public boolean isItemChecked(int position) { return checked.contains(position); }
    public int getCheckedItemPosition() { return choiceMode == CHOICE_MODE_SINGLE && checked.size() == 1 ? checked.first() : INVALID_POSITION; }
    public int getCheckedItemCount() { return checked.size(); }
    public void clearChoices() { checked.clear(); }

    public SparseBooleanArray getCheckedItemPositions() {
        SparseBooleanArray a = new SparseBooleanArray();
        for (int i : checked) a.put(i, true);
        return a;
    }

    public void smoothScrollToPosition(int position) { }
    public void setFastScrollEnabled(boolean enabled) { }
    public void invalidateViews() { }

    @Override
    public ViewGroup.LayoutParams generateLayoutParams(AttributeSet attrs) {
        return new LayoutParams(getContext(), attrs);
    }
}
