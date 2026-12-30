package androidx.viewpager2.adapter;

import android.view.ViewGroup;
import androidx.fragment.app.Fragment;
import androidx.fragment.app.FragmentActivity;
import androidx.fragment.app.FragmentManager;
import androidx.lifecycle.Lifecycle;
import androidx.recyclerview.widget.RecyclerView;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;

public abstract class FragmentStateAdapter extends RecyclerView.Adapter<FragmentViewHolder> {
    private final FragmentManager manager;
    private final Map<Long, Fragment> fragments = new LinkedHashMap<>();

    public FragmentStateAdapter(FragmentActivity fragmentActivity) { this(fragmentActivity.getSupportFragmentManager(), fragmentActivity.getLifecycle()); }
    public FragmentStateAdapter(Fragment fragment) { this(fragment.getChildFragmentManager(), fragment.getLifecycle()); }

    public FragmentStateAdapter(FragmentManager fragmentManager, Lifecycle lifecycle) {
        manager = fragmentManager;
    }

    public abstract Fragment createFragment(int position);
    @Override public long getItemId(int position) { return position; }
    public boolean containsItem(long itemId) { return itemId >= 0 && itemId < getItemCount(); }
    @Override public final FragmentViewHolder onCreateViewHolder(ViewGroup parent, int viewType) { return FragmentViewHolder.create(parent); }

    @Override
    public final void onBindViewHolder(FragmentViewHolder holder, int position) {
        long id = getItemId(position);
        Fragment f = fragments.get(id);
        if (f == null) {
            // After recreate() the manager still has the page.
            f = manager.findFragmentByTag("f" + id);
            if (f == null) f = createFragment(position);
            fragments.put(id, f);
        }
        if (f.getView() != null && f.getView().getParent() == holder.getContainer()) return;
        if (f.getView() != null) {
            ((ViewGroup) f.getView().getParent()).removeView(f.getView());
            holder.getContainer().addView(f.getView());
            return;
        }
        manager.labMax(f, Lifecycle.State.STARTED);
        manager.labPage(holder.getContainer(), f, "f" + id);
    }

    /** Only the page on screen is resumed. */
    public final void labCurrent(int position) {
        Fragment now = position < getItemCount() ? fragments.get(getItemId(position)) : null;
        for (Fragment f : fragments.values()) if (f != now) manager.labMax(f, Lifecycle.State.STARTED);
        if (now != null) manager.labMax(now, Lifecycle.State.RESUMED);
    }

    public final void labClean() {
        for (Long id : new ArrayList<>(fragments.keySet())) if (!containsItem(id)) manager.labPageGone(fragments.remove(id));
    }
}
