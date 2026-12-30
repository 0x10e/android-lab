package android.widget;

import android.content.Context;
import android.database.DataSetObserver;
import android.util.AttributeSet;
import android.view.ContextMenu;
import android.view.View;
import android.view.ViewGroup;
import com.lab.LabAttrs;
import com.lab.LabRuntime;

import java.util.ArrayList;
import java.util.IdentityHashMap;
import java.util.List;
import java.util.Map;

public abstract class AdapterView<T extends Adapter> extends ViewGroup {
    public static final int INVALID_POSITION = -1;
    public static final long INVALID_ROW_ID = Long.MIN_VALUE;
    private static final int MAX_ROWS = 300;

    public interface OnItemClickListener {
        void onItemClick(AdapterView<?> parent, View view, int position, long id);
    }

    public interface OnItemLongClickListener {
        boolean onItemLongClick(AdapterView<?> parent, View view, int position, long id);
    }

    public interface OnItemSelectedListener {
        void onItemSelected(AdapterView<?> parent, View view, int position, long id);
        void onNothingSelected(AdapterView<?> parent);
    }

    public static class AdapterContextMenuInfo implements ContextMenu.ContextMenuInfo {
        public View targetView;
        public int position;
        public long id;

        public AdapterContextMenuInfo(View targetView, int position, long id) {
            this.targetView = targetView;
            this.position = position;
            this.id = id;
        }
    }

    /** What is on screen: refreshed when the adapter reports a change. */
    private List<String> labItems = new ArrayList<>();
    private final List<View> labRows = new ArrayList<>();
    private final Map<View, Integer> labBound = new IdentityHashMap<>();
    private boolean labDirty = true;
    private boolean labWarned;
    private Adapter labAdapter;
    private View emptyView;
    private OnItemClickListener itemClickListener;
    private OnItemLongClickListener itemLongClickListener;
    private OnItemSelectedListener itemSelectedListener;

    private final DataSetObserver observer = new DataSetObserver() {
        @Override public void onChanged() { labDirty = true; }
        @Override public void onInvalidated() { labDirty = true; }
    };

    public AdapterView() {
        super();
    }

    public AdapterView(Context context) {
        super(context);
    }

    public AdapterView(Context context, AttributeSet attrs) {
        super(context, attrs);
    }

    public AdapterView(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }
    public AdapterView(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    public abstract T getAdapter();
    public abstract void setAdapter(T adapter);
    public abstract void setSelection(int position);
    public abstract View getSelectedView();

    /* ---------- rows ---------- */

    protected final void labSetAdapter(Adapter a) {
        labCheckThread();
        if (labAdapter != null) labAdapter.unregisterDataSetObserver(observer);
        labAdapter = a;
        if (a != null) a.registerDataSetObserver(observer);
        labRows.clear();
        labBound.clear();
        labDirty = true;
        labWarned = false;
    }

    /** android:entries="@array/x" */
    protected final void labEntries(LabAttrs a) {
        int id = a == null ? 0 : LabRuntime.res.idOf(a.get("android:entries"), 0);
        if (id != 0) labSetEntries(ArrayAdapter.createFromResource(getContext(), id, android.R.layout.simple_list_item_1));
    }

    protected void labSetEntries(ArrayAdapter<CharSequence> a) {
    }

    private boolean plain() {
        return labAdapter instanceof ArrayAdapter && ((ArrayAdapter<?>) labAdapter).labPlain();
    }

    protected View labView(int position, View convert) {
        return labAdapter.getView(position, convert, this);
    }

    private View bind(int i) {
        View convert = i < labRows.size() ? labRows.get(i) : null;
        if (convert != null && labAdapter.getViewTypeCount() > 1) convert = null;
        View v = labView(i, convert);
        if (v == null) throw new NullPointerException("Attempt to invoke virtual method 'android.view.ViewGroup$LayoutParams android.view.View.getLayoutParams()' on a null object reference (getView() null döndürdü)");
        while (labRows.size() <= i) labRows.add(null);
        labRows.set(i, v);
        v.labSetParent(this);
        if (v.getLayoutParams() == null) v.setLayoutParams(new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT));
        labBound.put(v, v.labChanges());
        return v;
    }

    /** The row view of a visible position. */
    protected final View labRow(int i) {
        View v = i < labRows.size() ? labRows.get(i) : null;
        return v != null ? v : bind(i);
    }

    @Override
    public boolean labLayout() {
        boolean changed = false;
        if (labAdapter != null && labDirty) {
            labDirty = false;
            int n = Math.min(MAX_ROWS, labAdapter.getCount());
            while (labRows.size() > n) labRows.remove(labRows.size() - 1);
            if (plain()) {
                labItems = ((ArrayAdapter<?>) labAdapter).getStringItems();
                for (int i = 0; i < labRows.size(); i++) if (labRows.get(i) != null) bind(i);
            } else {
                List<String> texts = new ArrayList<>();
                for (int i = 0; i < n; i++) texts.add(labText(bind(i)));
                labItems = texts;
                if (labAdapter.getCount() > n) LabRuntime.warn("Listede " + labAdapter.getCount() + " satır var; sanal telefonda ilk " + n + " tanesi gösteriliyor.");
            }
            changed = true;
        } else if (labAdapter != null && !labWarned && Math.min(MAX_ROWS, labAdapter.getCount()) != Math.min(MAX_ROWS, labItems.size())) {
            labWarned = true;
            LabRuntime.warn("Listenin verisi değişti ama adapter.notifyDataSetChanged() çağrılmadı; ekran güncellenmedi.");
        }
        if (labAdapter == null) labItems = new ArrayList<>();
        if (emptyView != null) {
            boolean empty = labAdapter == null || labAdapter.isEmpty();
            if (empty != (emptyView.getVisibility() == VISIBLE)) {
                emptyView.setVisibility(empty ? VISIBLE : GONE);
                setVisibility(empty ? GONE : VISIBLE);
            }
        }
        for (View v : new ArrayList<>(labRows)) if (v != null) changed |= v.labLayout();
        return changed;
    }

    public final List<String> labItems() {
        return labItems;
    }

    /** Row views for the renderer, or null while plain text rows are enough. */
    public final List<View> labCustomRows() {
        if (labAdapter == null) return null;
        boolean custom = !plain();
        for (Map.Entry<View, Integer> e : labBound.entrySet()) custom |= e.getKey().labChanges() != e.getValue();
        if (!custom) return null;
        List<View> out = new ArrayList<>();
        for (int i = 0; i < Math.min(MAX_ROWS, Math.min(labItems.size(), labAdapter.getCount())); i++) out.add(labRow(i));
        return out;
    }

    /** All texts of a view, joined with spaces. */
    public static String labText(View v) {
        if (v instanceof TextView) return ((TextView) v).getText().toString();
        StringBuilder sb = new StringBuilder();
        if (v instanceof ViewGroup) {
            for (View c : ((ViewGroup) v).labChildren()) {
                String t = labText(c);
                if (!t.isEmpty()) sb.append(sb.length() > 0 ? " " : "").append(t);
            }
        }
        return sb.toString();
    }

    public static List<String> labTexts(Adapter a) {
        if (a instanceof ArrayAdapter && (((ArrayAdapter<?>) a).labPlain() || !LabRuntime.active)) return ((ArrayAdapter<?>) a).getStringItems();
        List<String> out = new ArrayList<>();
        for (int i = 0; a != null && i < a.getCount(); i++) out.add(labText(a.getView(i, null, null)));
        return out;
    }

    @Override public int getChildCount() { return labAdapter == null ? 0 : Math.min(MAX_ROWS, labAdapter.getCount()); }
    @Override public View getChildAt(int index) { return index < 0 || index >= getChildCount() ? null : labRow(index); }

    @Override
    public void addView(View child, int index, ViewGroup.LayoutParams params) {
        throw new UnsupportedOperationException("addView(View) is not supported in AdapterView");
    }

    @Override
    public void removeAllViews() {
        throw new UnsupportedOperationException("removeAllViews() is not supported in AdapterView");
    }

    /* ---------- items ---------- */

    public int getCount() { return labAdapter == null ? 0 : labAdapter.getCount(); }

    public Object getItemAtPosition(int position) {
        return labAdapter == null || position < 0 || !LabRuntime.active && position >= labAdapter.getCount() ? null : labAdapter.getItem(position);
    }

    public long getItemIdAtPosition(int position) { return labAdapter == null || position < 0 ? INVALID_ROW_ID : labAdapter.getItemId(position); }
    public int getSelectedItemPosition() { return INVALID_POSITION; }
    public long getSelectedItemId() { return getItemIdAtPosition(getSelectedItemPosition()); }

    public Object getSelectedItem() {
        int p = getSelectedItemPosition();
        return p < 0 || p >= getCount() ? null : labAdapter.getItem(p);
    }

    public int getFirstVisiblePosition() { return 0; }
    public int getLastVisiblePosition() { return getCount() - 1; }

    public int getPositionForView(View view) {
        View v = view;
        while (v != null && v.getParent() != this) v = v.getParent() instanceof View ? (View) v.getParent() : null;
        for (int i = 0; i < labRows.size(); i++) if (labRows.get(i) == v && v != null) return i;
        return INVALID_POSITION;
    }

    public void setEmptyView(View emptyView) { this.emptyView = emptyView; }
    public View getEmptyView() { return emptyView; }
    public void setOnItemClickListener(OnItemClickListener listener) { itemClickListener = listener; }
    public final OnItemClickListener getOnItemClickListener() { return itemClickListener; }
    public void setOnItemLongClickListener(OnItemLongClickListener listener) { itemLongClickListener = listener; }
    public final OnItemLongClickListener getOnItemLongClickListener() { return itemLongClickListener; }
    public void setOnItemSelectedListener(OnItemSelectedListener listener) { itemSelectedListener = listener; }
    public final OnItemSelectedListener getOnItemSelectedListener() { return itemSelectedListener; }

    @Override
    public void setOnClickListener(OnClickListener l) {
        if (LabRuntime.active && l != null) throw new RuntimeException("Don't call setOnClickListener for an AdapterView. You probably want setOnItemClickListener instead");
        super.setOnClickListener(l);
    }

    public boolean performItemClick(View view, int position, long id) {
        if (itemClickListener == null) return false;
        itemClickListener.onItemClick(this, view, position, id);
        return true;
    }

    /** A tap on a row by the user. */
    public final void labItemClick(int position) {
        if (position < 0 || position >= getCount()) return;
        if (labAdapter instanceof ListAdapter && !((ListAdapter) labAdapter).isEnabled(position)) return;
        performItemClick(labRow(position), position, labAdapter.getItemId(position));
    }

    public final void labItemLongClick(int position) {
        if (position < 0 || position >= getCount()) return;
        View row = labRow(position);
        long id = labAdapter.getItemId(position);
        if (itemLongClickListener != null && itemLongClickListener.onItemLongClick(this, row, position, id)) return;
        if (labContextMenu(new AdapterContextMenuInfo(row, position, id))) return;
        labItemClick(position);
    }

    @Override
    public boolean labLongClickable() {
        return super.labLongClickable() || itemLongClickListener != null;
    }
}
