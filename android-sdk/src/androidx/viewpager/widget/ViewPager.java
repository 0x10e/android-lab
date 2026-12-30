package androidx.viewpager.widget;

import android.content.Context;
import android.database.DataSetObserver;
import android.util.AttributeSet;
import android.view.View;
import android.view.ViewGroup;
import com.lab.LabJson;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

public class ViewPager extends ViewGroup {
    public static final int SCROLL_STATE_IDLE = 0;
    public static final int SCROLL_STATE_DRAGGING = 1;
    public static final int SCROLL_STATE_SETTLING = 2;

    public interface OnPageChangeListener {
        void onPageScrolled(int position, float positionOffset, int positionOffsetPixels);
        void onPageSelected(int position);
        void onPageScrollStateChanged(int state);
    }

    public static class SimpleOnPageChangeListener implements OnPageChangeListener {
        @Override public void onPageScrolled(int position, float positionOffset, int positionOffsetPixels) { }
        @Override public void onPageSelected(int position) { }
        @Override public void onPageScrollStateChanged(int state) { }
    }

    public interface PageTransformer {
        void transformPage(View page, float position);
    }

    private final TreeMap<Integer, Object> items = new TreeMap<>();
    private final List<OnPageChangeListener> listeners = new ArrayList<>();
    private OnPageChangeListener single;
    private PagerAdapter adapter;
    private int current;
    private int pending = -1;
    private int limit = 1;
    private boolean stale;
    private final DataSetObserver observer = new DataSetObserver() {
        @Override public void onChanged() { stale = true; com.lab.LabRuntime.wake(); }
    };

    public ViewPager(Context context) { super(context); }
    public ViewPager(Context context, AttributeSet attrs) { super(context, attrs); }

    public void setAdapter(PagerAdapter adapter) {
        labCheckThread();
        if (this.adapter != null) {
            this.adapter.unregisterDataSetObserver(observer);
            for (Map.Entry<Integer, Object> e : items.entrySet()) this.adapter.destroyItem(this, e.getKey(), e.getValue());
            this.adapter.finishUpdate(this);
        }
        items.clear();
        this.adapter = adapter;
        current = Math.max(0, pending);
        pending = -1;
        if (adapter != null) adapter.registerDataSetObserver(observer);
    }

    public PagerAdapter getAdapter() { return adapter; }
    public int getCurrentItem() { return current; }
    public void setCurrentItem(int item) { setCurrentItem(item, true); }

    public void setCurrentItem(int item, boolean smoothScroll) {
        if (adapter == null) {
            pending = item;
            return;
        }
        int next = Math.max(0, Math.min(item, adapter.getCount() - 1));
        if (next == current) return;
        current = next;
        com.lab.LabRuntime.wake();
        List<OnPageChangeListener> all = new ArrayList<>(listeners);
        if (single != null) all.add(single);
        for (OnPageChangeListener l : all) {
            l.onPageScrolled(current, 0f, 0);
            l.onPageSelected(current);
        }
    }

    public void addOnPageChangeListener(OnPageChangeListener listener) { listeners.add(listener); }
    public void removeOnPageChangeListener(OnPageChangeListener listener) { listeners.remove(listener); }
    @Deprecated public void setOnPageChangeListener(OnPageChangeListener listener) { single = listener; }
    public void setOffscreenPageLimit(int limit) { this.limit = Math.max(1, limit); }
    public int getOffscreenPageLimit() { return limit; }
    public void setPageTransformer(boolean reverseDrawingOrder, PageTransformer transformer) { }
    public void setPageMargin(int marginPixels) { }

    @Override
    public boolean labLayout() {
        boolean changed = false;
        if (adapter != null) {
            int n = adapter.getCount();
            current = Math.max(0, Math.min(current, n - 1));
            adapter.startUpdate(this);
            for (Integer i : new ArrayList<>(items.keySet())) {
                boolean gone = i >= n || Math.abs(i - current) > limit || stale && adapter.getItemPosition(items.get(i)) == PagerAdapter.POSITION_NONE;
                if (!gone) continue;
                adapter.destroyItem(this, i, items.remove(i));
                changed = true;
            }
            stale = false;
            for (int i = Math.max(0, current - limit); i <= Math.min(n - 1, current + limit); i++) {
                if (items.containsKey(i)) continue;
                items.put(i, adapter.instantiateItem(this, i));
                changed = true;
            }
            if (n > 0) adapter.setPrimaryItem(this, current, items.get(current));
            adapter.finishUpdate(this);
        }
        return super.labLayout() | changed;
    }

    @Override
    public List<View> labShownChildren() {
        Object now = items.get(current);
        if (now != null) for (View v : labChildren()) if (adapter.isViewFromObject(v, now)) return Collections.singletonList(v);
        return Collections.emptyList();
    }

    @Override
    public void labExtra(Map<String, Object> out) {
        out.put("page", current);
        out.put("pages", adapter == null ? 0 : adapter.getCount());
        out.put("swipe", "x");
    }

    @Override
    public boolean labEvent(String type, Map<String, Object> e) {
        if (!type.equals("page")) return super.labEvent(type, e);
        setCurrentItem(LabJson.integer(e.get("position"), current));
        return true;
    }

    @Override protected LayoutParams generateDefaultLayoutParams() { return new LayoutParams(-1, -1); }
    @Override public Object labSaveState() { return current; }

    @Override
    public void labRestoreState(Object state) {
        if (!(state instanceof Integer)) return;
        if (adapter == null) pending = (Integer) state;
        else current = (Integer) state;
    }
}
