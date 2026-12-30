package androidx.recyclerview.widget;

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;
import android.view.ViewGroup;
import com.lab.LabAttrs;
import com.lab.LabRuntime;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class RecyclerView extends ViewGroup {
    public static final int HORIZONTAL = 0;
    public static final int VERTICAL = 1;
    public static final int NO_POSITION = -1;
    public static final long NO_ID = -1;
    private static final int MAX_ROWS = 300;

    private Adapter<ViewHolder> adapter;
    private LayoutManager layoutManager;
    /** Holders by position; null entries still have to be created. */
    private final List<ViewHolder> holders = new ArrayList<>();
    private final Set<ViewHolder> stale = new HashSet<>();
    private boolean refresh;
    private boolean warned;

    public abstract static class ViewHolder {
        public final View itemView;
        int position = NO_POSITION;
        int viewType;

        public ViewHolder(View itemView) {
            if (itemView == null) throw new IllegalArgumentException("itemView may not be null");
            this.itemView = itemView;
        }

        public final int getAdapterPosition() { return position; }
        public final int getBindingAdapterPosition() { return position; }
        public final int getAbsoluteAdapterPosition() { return position; }
        public final int getLayoutPosition() { return position; }
        public final int getItemViewType() { return viewType; }
        public final long getItemId() { return position; }
    }

    public abstract static class AdapterDataObserver {
        public void onChanged() { }
        public void onItemRangeChanged(int positionStart, int itemCount) { }
        public void onItemRangeInserted(int positionStart, int itemCount) { }
        public void onItemRangeRemoved(int positionStart, int itemCount) { }
        public void onItemRangeMoved(int fromPosition, int toPosition, int itemCount) { }
    }

    public abstract static class Adapter<VH extends ViewHolder> {
        private final List<AdapterDataObserver> observers = new ArrayList<>();

        public abstract VH onCreateViewHolder(ViewGroup parent, int viewType);
        public abstract void onBindViewHolder(VH holder, int position);
        public void onBindViewHolder(VH holder, int position, List<Object> payloads) { onBindViewHolder(holder, position); }
        public void onViewAttachedToWindow(VH holder) { }
        public void onViewDetachedFromWindow(VH holder) { }
        public final VH createViewHolder(ViewGroup parent, int viewType) { return onCreateViewHolder(parent, viewType); }
        public final void bindViewHolder(VH holder, int position) { onBindViewHolder(holder, position); }
        public abstract int getItemCount();
        public int getItemViewType(int position) { return 0; }
        public long getItemId(int position) { return NO_ID; }
        public void setHasStableIds(boolean hasStableIds) { }
        public void onViewRecycled(VH holder) { }
        public void onAttachedToRecyclerView(RecyclerView recyclerView) { }
        public void onDetachedFromRecyclerView(RecyclerView recyclerView) { }
        public void registerAdapterDataObserver(AdapterDataObserver observer) { observers.add(observer); }
        public void unregisterAdapterDataObserver(AdapterDataObserver observer) { observers.remove(observer); }

        public final void notifyDataSetChanged() { for (AdapterDataObserver o : new ArrayList<>(observers)) o.onChanged(); }
        public final void notifyItemChanged(int position) { notifyItemRangeChanged(position, 1); }
        public final void notifyItemChanged(int position, Object payload) { notifyItemRangeChanged(position, 1); }
        public final void notifyItemInserted(int position) { notifyItemRangeInserted(position, 1); }
        public final void notifyItemRemoved(int position) { notifyItemRangeRemoved(position, 1); }
        public final void notifyItemMoved(int from, int to) { for (AdapterDataObserver o : new ArrayList<>(observers)) o.onItemRangeMoved(from, to, 1); }
        public final void notifyItemRangeChanged(int start, int count) { for (AdapterDataObserver o : new ArrayList<>(observers)) o.onItemRangeChanged(start, count); }
        public final void notifyItemRangeInserted(int start, int count) { for (AdapterDataObserver o : new ArrayList<>(observers)) o.onItemRangeInserted(start, count); }
        public final void notifyItemRangeRemoved(int start, int count) { for (AdapterDataObserver o : new ArrayList<>(observers)) o.onItemRangeRemoved(start, count); }
    }

    public abstract static class LayoutManager {
        public abstract void labApply(RecyclerView view);
        public void scrollToPosition(int position) { }
    }

    public abstract static class ItemDecoration {
    }

    public abstract static class ItemAnimator {
    }

    public static class LayoutParams extends MarginLayoutParams {
        public LayoutParams(Context c, AttributeSet attrs) { super(c, attrs); }
        public LayoutParams(int width, int height) { super(width, height); }
        public LayoutParams(ViewGroup.LayoutParams source) { super(source); }
    }

    private final AdapterDataObserver observer = new AdapterDataObserver() {
        @Override public void onChanged() { refresh = true; stale.addAll(holders); }

        @Override
        public void onItemRangeChanged(int start, int count) {
            refresh = true;
            for (int i = start; i < start + count; i++) if (i >= 0 && i < holders.size()) stale.add(holders.get(i));
        }

        @Override
        public void onItemRangeInserted(int start, int count) {
            refresh = true;
            for (int i = 0; i < count; i++) holders.add(Math.max(0, Math.min(start, holders.size())), null);
        }

        @Override
        public void onItemRangeRemoved(int start, int count) {
            refresh = true;
            for (int i = 0; i < count; i++) if (start >= 0 && start < holders.size()) holders.remove(start);
        }

        @Override
        public void onItemRangeMoved(int from, int to, int count) {
            refresh = true;
            if (from >= 0 && to >= 0 && from < holders.size() && to < holders.size()) holders.add(to, holders.remove(from));
        }
    };

    public RecyclerView() {
        this(null, null);
    }

    public RecyclerView(Context context) {
        this(context, null);
    }

    public RecyclerView(Context context, AttributeSet attrs) {
        super(context, attrs);
        LabAttrs a = LabAttrs.of(attrs);
        String m = a == null ? null : a.get("app:layoutManager");
        if (m == null) return;
        int orientation = "horizontal".equals(a.get("android:orientation")) ? HORIZONTAL : VERTICAL;
        if (m.endsWith("GridLayoutManager")) setLayoutManager(new GridLayoutManager(context, a.integer("app:spanCount", 1), orientation, false));
        else if (m.endsWith("LinearLayoutManager")) setLayoutManager(new LinearLayoutManager(context, orientation, false));
    }

    public RecyclerView(Context context, AttributeSet attrs, int defStyleAttr) {
        this(context, attrs);
    }

    @SuppressWarnings({"unchecked", "rawtypes"})
    public void setAdapter(Adapter adapter) {
        labCheckThread();
        if (this.adapter != null) {
            this.adapter.unregisterAdapterDataObserver(observer);
            this.adapter.onDetachedFromRecyclerView(this);
        }
        this.adapter = adapter;
        holders.clear();
        stale.clear();
        refresh = true;
        if (adapter == null) return;
        adapter.registerAdapterDataObserver(observer);
        adapter.onAttachedToRecyclerView(this);
    }

    @SuppressWarnings("rawtypes")
    public Adapter getAdapter() {
        return adapter;
    }

    public void setLayoutManager(LayoutManager layout) {
        layoutManager = layout;
        refresh = true;
        if (layout != null) layout.labApply(this);
    }

    public LayoutManager getLayoutManager() { return layoutManager; }

    final void labManagerAttr(String key, String value) {
        labAttr(key, value);
    }

    @Override
    public boolean labLayout() {
        boolean changed = false;
        if (adapter != null && layoutManager == null && !warned) {
            warned = true;
            android.util.Log.e("RecyclerView", "No layout manager attached; skipping layout");
            LabRuntime.warn("RecyclerView için setLayoutManager() çağrılmadı; liste görünmez.");
        }
        if (adapter != null && layoutManager != null) {
            int count = adapter.getItemCount();
            int n = Math.min(MAX_ROWS, count);
            if (refresh) {
                refresh = false;
                changed = true;
                warned = false;
                while (holders.size() > n) holders.remove(holders.size() - 1);
                while (holders.size() < n) holders.add(null);
                for (int i = 0; i < n; i++) bind(i);
                stale.clear();
                if (count > n) LabRuntime.warn("Listede " + count + " satır var; sanal telefonda ilk " + n + " tanesi gösteriliyor.");
            } else if (holders.size() != n && !warned) {
                warned = true;
                LabRuntime.warn("RecyclerView verisi değişti ama adapter bilgilendirilmedi (notifyDataSetChanged / notifyItemInserted); ekran güncellenmedi.");
            }
        }
        for (ViewHolder h : new ArrayList<>(holders)) if (h != null) changed |= h.itemView.labLayout();
        return changed;
    }

    private void bind(int i) {
        ViewHolder h = holders.get(i);
        int type = adapter.getItemViewType(i);
        boolean fresh = h == null || h.viewType != type;
        if (fresh) {
            h = adapter.onCreateViewHolder(this, type);
            if (h == null) throw new NullPointerException("onCreateViewHolder() returned null");
            if (h.itemView.getParent() != null) throw new IllegalStateException("ViewHolder views must not be attached when created. Ensure that you are not passing 'true' to the attachToRoot parameter of LayoutInflater.inflate(..., boolean attachToRoot)");
            h.viewType = type;
            h.itemView.labSetParent(this);
            if (h.itemView.getLayoutParams() == null) h.itemView.setLayoutParams(generateDefaultLayoutParams());
            holders.set(i, h);
        }
        h.position = i;
        if (fresh || stale.contains(h)) adapter.onBindViewHolder(h, i, new ArrayList<>());
    }

    /** For ViewPager2: the holder for a position, the old one when its type still fits. */
    public static ViewHolder labHolder(Adapter<ViewHolder> adapter, ViewGroup parent, ViewHolder old, int position) {
        int type = adapter.getItemViewType(position);
        if (old != null && old.viewType == type) return old;
        ViewHolder h = adapter.onCreateViewHolder(parent, type);
        if (h == null) throw new NullPointerException("onCreateViewHolder() returned null");
        h.viewType = type;
        return h;
    }

    public static void labBind(Adapter<ViewHolder> adapter, ViewHolder h, int position) {
        h.position = position;
        adapter.onBindViewHolder(h, position, new ArrayList<>());
    }

    public final List<View> labRows() {
        List<View> out = new ArrayList<>();
        if (layoutManager != null) for (ViewHolder h : holders) if (h != null) out.add(h.itemView);
        return out;
    }

    @Override public int getChildCount() { return labRows().size(); }
    @Override public View getChildAt(int index) { return index < 0 || index >= getChildCount() ? null : labRows().get(index); }

    private ViewHolder holderOf(View view) {
        for (ViewHolder h : holders) if (h != null && h.itemView == view) return h;
        return null;
    }

    public ViewHolder getChildViewHolder(View child) { return holderOf(child); }
    public int getChildAdapterPosition(View child) { return holderOf(child) == null ? NO_POSITION : holderOf(child).position; }
    public int getChildLayoutPosition(View child) { return getChildAdapterPosition(child); }
    public ViewHolder findViewHolderForAdapterPosition(int position) { return position >= 0 && position < holders.size() ? holders.get(position) : null; }
    public void addItemDecoration(ItemDecoration decor) { }
    public void setItemAnimator(ItemAnimator animator) { }
    public void setHasFixedSize(boolean hasFixedSize) { }
    public void scrollToPosition(int position) { }
    public void smoothScrollToPosition(int position) { }
    public void setNestedScrollingEnabled(boolean enabled) { }

    @Override public LayoutParams generateLayoutParams(AttributeSet attrs) { return new LayoutParams(getContext(), attrs); }
    @Override protected ViewGroup.LayoutParams generateLayoutParams(ViewGroup.LayoutParams p) { return new LayoutParams(p); }
    @Override protected ViewGroup.LayoutParams generateDefaultLayoutParams() { return new LayoutParams(-2, -2); }
}
