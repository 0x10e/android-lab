package com.google.android.material.tabs;

import androidx.recyclerview.widget.RecyclerView;
import androidx.viewpager2.widget.ViewPager2;

/** Keeps a TabLayout and a ViewPager2 on the same page. */
public final class TabLayoutMediator {
    public interface TabConfigurationStrategy {
        void onConfigureTab(TabLayout.Tab tab, int position);
    }

    private final TabLayout tabs;
    private final ViewPager2 pager;
    private final TabConfigurationStrategy strategy;
    private final boolean autoRefresh;
    private RecyclerView.Adapter<?> adapter;
    private boolean attached;
    private final RecyclerView.AdapterDataObserver observer = new RecyclerView.AdapterDataObserver() {
        @Override public void onChanged() { populate(); }
        @Override public void onItemRangeChanged(int positionStart, int itemCount) { populate(); }
        @Override public void onItemRangeInserted(int positionStart, int itemCount) { populate(); }
        @Override public void onItemRangeRemoved(int positionStart, int itemCount) { populate(); }
        @Override public void onItemRangeMoved(int fromPosition, int toPosition, int itemCount) { populate(); }
    };
    private final ViewPager2.OnPageChangeCallback pages = new ViewPager2.OnPageChangeCallback() {
        @Override
        public void onPageSelected(int position) {
            if (tabs.getSelectedTabPosition() != position && position < tabs.getTabCount()) tabs.selectTab(tabs.getTabAt(position));
        }
    };
    private final TabLayout.OnTabSelectedListener taps = new TabLayout.OnTabSelectedListener() {
        @Override public void onTabSelected(TabLayout.Tab tab) { pager.setCurrentItem(tab.getPosition(), true); }
        @Override public void onTabUnselected(TabLayout.Tab tab) { }
        @Override public void onTabReselected(TabLayout.Tab tab) { }
    };

    public TabLayoutMediator(TabLayout tabLayout, ViewPager2 viewPager, TabConfigurationStrategy tabConfigurationStrategy) {
        this(tabLayout, viewPager, true, true, tabConfigurationStrategy);
    }

    public TabLayoutMediator(TabLayout tabLayout, ViewPager2 viewPager, boolean autoRefresh, TabConfigurationStrategy tabConfigurationStrategy) {
        this(tabLayout, viewPager, autoRefresh, true, tabConfigurationStrategy);
    }

    public TabLayoutMediator(TabLayout tabLayout, ViewPager2 viewPager, boolean autoRefresh, boolean smoothScroll, TabConfigurationStrategy tabConfigurationStrategy) {
        tabs = tabLayout;
        pager = viewPager;
        this.autoRefresh = autoRefresh;
        strategy = tabConfigurationStrategy;
    }

    public void attach() {
        if (attached) throw new IllegalStateException("TabLayoutMediator is already attached");
        adapter = pager.getAdapter();
        if (adapter == null) throw new IllegalStateException("TabLayoutMediator attached before ViewPager2 has an adapter");
        attached = true;
        pager.registerOnPageChangeCallback(pages);
        tabs.addOnTabSelectedListener(taps);
        if (autoRefresh) adapter.registerAdapterDataObserver(observer);
        populate();
    }

    public void detach() {
        if (autoRefresh && adapter != null) adapter.unregisterAdapterDataObserver(observer);
        tabs.removeOnTabSelectedListener(taps);
        pager.unregisterOnPageChangeCallback(pages);
        adapter = null;
        attached = false;
    }

    public boolean isAttached() { return attached; }

    private void populate() {
        tabs.removeAllTabs();
        if (adapter == null) return;
        int n = adapter.getItemCount();
        for (int i = 0; i < n; i++) {
            TabLayout.Tab t = tabs.newTab();
            strategy.onConfigureTab(t, i);
            tabs.addTab(t, false);
        }
        if (n > 0) tabs.selectTab(tabs.getTabAt(Math.min(pager.getCurrentItem(), n - 1)));
    }
}
