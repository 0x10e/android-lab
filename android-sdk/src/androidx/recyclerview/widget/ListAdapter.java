package androidx.recyclerview.widget;

import java.util.Collections;
import java.util.List;

public abstract class ListAdapter<T, VH extends RecyclerView.ViewHolder> extends RecyclerView.Adapter<VH> {
    private final DiffUtil.ItemCallback<T> callback;
    private List<T> list = Collections.emptyList();
    private List<T> source;

    protected ListAdapter(DiffUtil.ItemCallback<T> diffCallback) {
        callback = diffCallback;
    }

    public void submitList(List<T> next) { submitList(next, null); }

    /** The same list object again is ignored, as in the real class: submit a new list after a change. */
    public void submitList(List<T> next, Runnable commitCallback) {
        if (next == source) {
            if (commitCallback != null) commitCallback.run();
            return;
        }
        com.lab.LabRuntime.handler().post(() -> {
            List<T> old = list;
            source = next;
            list = next == null ? Collections.emptyList() : Collections.unmodifiableList(next);
            DiffUtil.calculateDiff(DiffUtil.of(old, list, callback)).dispatchUpdatesTo(this);
            onCurrentListChanged(old, list);
            if (commitCallback != null) commitCallback.run();
        });
    }

    protected T getItem(int position) { return list.get(position); }
    @Override public int getItemCount() { return list.size(); }
    public List<T> getCurrentList() { return list; }
    public void onCurrentListChanged(List<T> previousList, List<T> currentList) { }
}
