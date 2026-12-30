package android.widget;

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;
import com.lab.LabAttrs;
import com.lab.LabRuntime;

import java.util.List;

public class Spinner extends AdapterView<SpinnerAdapter> {
    private SpinnerAdapter adapter;
    private int selectedPosition = 0;
    /** The position last reported to the listener; Android reports the first one after layout too. */
    private int reported = INVALID_POSITION;

    public Spinner() {
        this(null, null);
    }

    public Spinner(Context context) {
        this(context, null);
    }

    public Spinner(Context context, AttributeSet attrs) {
        super(context, attrs);
        labEntries(LabAttrs.of(attrs));
    }

    public Spinner(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    public Spinner(Context context, AttributeSet attrs, int defStyleAttr) {
        this(context, attrs);
    }

    @Override
    protected void labSetEntries(ArrayAdapter<CharSequence> a) {
        setAdapter(a);
    }

    @Override
    public void setAdapter(SpinnerAdapter adapter) {
        this.adapter = adapter;
        this.selectedPosition = 0;
        this.reported = INVALID_POSITION;
        labSetAdapter(adapter);
    }

    @Override
    public SpinnerAdapter getAdapter() {
        return adapter;
    }

    @Override
    protected View labView(int position, View convert) {
        return adapter.getDropDownView(position, convert, this);
    }

    @Override
    public void setSelection(int position) {
        this.selectedPosition = Math.max(0, position);
    }

    public void setSelection(int position, boolean animate) {
        setSelection(position);
    }

    public void labSelect(int position) {
        if (position >= 0 && position < getCount()) setSelection(position);
    }

    @Override
    public boolean labLayout() {
        boolean changed = super.labLayout();
        if (adapter == null) return changed;
        int now = getSelectedItemPosition();
        if (now == reported) return changed;
        reported = now;
        OnItemSelectedListener l = getOnItemSelectedListener();
        if (l == null) return changed;
        if (now == INVALID_POSITION) l.onNothingSelected(this);
        else l.onItemSelected(this, getSelectedView(), now, adapter.getItemId(now));
        return true;
    }

    @Override
    public int getSelectedItemPosition() {
        if (!LabRuntime.active) return selectedPosition;
        return adapter == null || adapter.getCount() == 0 ? INVALID_POSITION : Math.min(selectedPosition, adapter.getCount() - 1);
    }

    @Override
    public Object getSelectedItem() {
        Object o = super.getSelectedItem();
        return o == null && !LabRuntime.active ? "" : o;
    }

    @Override
    public View getSelectedView() {
        int p = getSelectedItemPosition();
        return adapter == null || p < 0 ? null : adapter.getView(p, null, this);
    }

    @Override
    public void setOnItemClickListener(OnItemClickListener l) {
        throw new RuntimeException("setOnItemClickListener cannot be used with a spinner.");
    }

    public void setPrompt(CharSequence prompt) { labAttr("android:prompt", prompt == null ? null : prompt.toString()); }

    @Override
    public Object labSaveState() {
        return selectedPosition;
    }

    @Override
    public void labRestoreState(Object state) {
        if (state instanceof Integer) setSelection((Integer) state);
    }

    /** Used by LabRunner. */
    public List<String> getItems() {
        return labTexts(adapter);
    }
}
