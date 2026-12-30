package androidx.viewpager2.widget;

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;
import android.view.ViewGroup;
import androidx.recyclerview.widget.RecyclerView;
import androidx.viewpager2.adapter.FragmentStateAdapter;
import com.lab.LabAttrs;
import com.lab.LabJson;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

/** Shows one page; the pages next to it exist as far as offscreenPageLimit asks for them. */
public final class ViewPager2 extends ViewGroup {
    public static final int ORIENTATION_HORIZONTAL = 0;
    public static final int ORIENTATION_VERTICAL = 1;
    public static final int SCROLL_STATE_IDLE = 0;
    public static final int SCROLL_STATE_DRAGGING = 1;
    public static final int SCROLL_STATE_SETTLING = 2;
    public static final int OFFSCREEN_PAGE_LIMIT_DEFAULT = -1;

    public abstract static class OnPageChangeCallback {
        public void onPageScrolled(int position, float positionOffset, int positionOffsetPixels) { }
        public void onPageSelected(int position) { }
        public void onPageScrollStateChanged(int state) { }
    }

    public interface PageTransformer {
        void transformPage(View page, float position);
    }

    private final TreeMap<Integer, RecyclerView.ViewHolder> pages = new TreeMap<>();
    private final List<OnPageChangeCallback> callbacks = new ArrayList<>();
    private RecyclerView.Adapter<RecyclerView.ViewHolder> adapter;
    private int current;
    private int told = -1;
    private int limit = OFFSCREEN_PAGE_LIMIT_DEFAULT;
    private int orientation;
    private boolean input = true;
    private boolean stale;
    private final RecyclerView.AdapterDataObserver observer = new RecyclerView.AdapterDataObserver() {
        @Override public void onChanged() { stale = true; }
        @Override public void onItemRangeChanged(int positionStart, int itemCount) { stale = true; }
        @Override public void onItemRangeInserted(int positionStart, int itemCount) { stale = true; }
        @Override public void onItemRangeRemoved(int positionStart, int itemCount) { stale = true; }
        @Override public void onItemRangeMoved(int fromPosition, int toPosition, int itemCount) { stale = true; }
    };

    public ViewPager2(Context context) { this(context, null); }

    public ViewPager2(Context context, AttributeSet attrs) {
        super(context, attrs);
        LabAttrs a = LabAttrs.of(attrs);
        if (a != null && "vertical".equals(a.get("android:orientation"))) orientation = ORIENTATION_VERTICAL;
    }

    public ViewPager2(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }

    @SuppressWarnings({"unchecked", "rawtypes"})
    public void setAdapter(RecyclerView.Adapter adapter) {
        labCheckThread();
        if (this.adapter != null) this.adapter.unregisterAdapterDataObserver(observer);
        this.adapter = adapter;
        removeAllViews();
        pages.clear();
        current = pending >= 0 ? pending : 0;
        pending = -1;
        told = -1;
        if (adapter != null) adapter.registerAdapterDataObserver(observer);
    }

    private int pending = -1;

    @SuppressWarnings("rawtypes") public RecyclerView.Adapter getAdapter() { return adapter; }
    public int getCurrentItem() { return current; }
    public void setCurrentItem(int item) { setCurrentItem(item, true); }

    public void setCurrentItem(int item, boolean smoothScroll) {
        labCheckThread();
        if (adapter == null) {
            pending = Math.max(item, 0);
            return;
        }
        int next = Math.max(0, Math.min(item, adapter.getItemCount() - 1));
        if (next == current) return;
        current = next;
        select();
    }

    private void select() {
        told = current;
        com.lab.LabRuntime.wake();
        for (OnPageChangeCallback c : new ArrayList<>(callbacks)) {
            c.onPageSelected(current);
            c.onPageScrolled(current, 0f, 0);
        }
    }

    public void registerOnPageChangeCallback(OnPageChangeCallback callback) { callbacks.add(callback); }
    public void unregisterOnPageChangeCallback(OnPageChangeCallback callback) { callbacks.remove(callback); }
    public void setUserInputEnabled(boolean enabled) { input = enabled; }
    public boolean isUserInputEnabled() { return input; }
    public void setOffscreenPageLimit(int limit) { if (limit < 1 && limit != -1) throw new IllegalArgumentException("Offscreen page limit must be OFFSCREEN_PAGE_LIMIT_DEFAULT or a number > 0"); this.limit = limit; }
    public int getOffscreenPageLimit() { return limit; }
    public void setOrientation(int orientation) { this.orientation = orientation; }
    public int getOrientation() { return orientation; }
    public int getScrollState() { return SCROLL_STATE_IDLE; }
    public void setPageTransformer(PageTransformer transformer) { }
    public void requestTransform() { }

    @Override
    public boolean labLayout() {
        boolean changed = false;
        int n = adapter == null ? 0 : adapter.getItemCount();
        if (adapter != null) {
            if (stale && (Object) adapter instanceof FragmentStateAdapter) ((FragmentStateAdapter) (Object) adapter).labClean();
            if (current >= n) {
                current = Math.max(0, n - 1);
                told = -1;
            }
            int around = Math.max(0, limit);
            for (int i = Math.max(0, current - around); i <= Math.min(n - 1, current + around); i++) if (!pages.containsKey(i)) changed |= bind(i, null);
            if (stale) {
                stale = false;
                for (Integer i : new ArrayList<>(pages.keySet())) {
                    if (i < n) bind(i, pages.get(i));
                    else removeView(pages.remove(i).itemView);
                }
                changed = true;
            }
            if ((Object) adapter instanceof FragmentStateAdapter) ((FragmentStateAdapter) (Object) adapter).labCurrent(current);
            if (told != current && n > 0) {
                select();
                changed = true;
            }
        }
        return super.labLayout() | changed;
    }

    private boolean bind(int i, RecyclerView.ViewHolder old) {
        RecyclerView.ViewHolder h = RecyclerView.labHolder(adapter, this, old, i);
        if (h != old) {
            LayoutParams p = h.itemView.getLayoutParams();
            if (p != null && (p.width != LayoutParams.MATCH_PARENT || p.height != LayoutParams.MATCH_PARENT))
                throw new IllegalStateException("Pages must fill the whole ViewPager2 (use match_parent)");
            if (old != null) removeView(old.itemView);
            pages.put(i, h);
            addView(h.itemView, new LayoutParams(-1, -1));
        }
        RecyclerView.labBind(adapter, h, i);
        return true;
    }

    @Override public List<View> labShownChildren() { return pages.containsKey(current) ? Collections.singletonList(pages.get(current).itemView) : Collections.emptyList(); }

    @Override
    public void labExtra(Map<String, Object> out) {
        out.put("page", current);
        out.put("pages", adapter == null ? 0 : adapter.getItemCount());
        out.put("swipe", !input ? "" : orientation == ORIENTATION_VERTICAL ? "y" : "x");
    }

    @Override
    public boolean labEvent(String type, Map<String, Object> e) {
        if (!type.equals("page")) return super.labEvent(type, e);
        if (input) setCurrentItem(LabJson.integer(e.get("position"), current));
        return true;
    }

    @Override public Object labSaveState() { return current; }

    @Override
    public void labRestoreState(Object state) {
        if (!(state instanceof Integer)) return;
        if (adapter == null) pending = (Integer) state;
        else current = (Integer) state;
    }
}
