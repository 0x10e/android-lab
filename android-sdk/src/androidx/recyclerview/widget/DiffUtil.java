package androidx.recyclerview.widget;

import java.util.List;

public class DiffUtil {
    public abstract static class Callback {
        public abstract int getOldListSize();
        public abstract int getNewListSize();
        public abstract boolean areItemsTheSame(int oldItemPosition, int newItemPosition);
        public abstract boolean areContentsTheSame(int oldItemPosition, int newItemPosition);
        public Object getChangePayload(int oldItemPosition, int newItemPosition) { return null; }
    }

    public abstract static class ItemCallback<T> {
        public abstract boolean areItemsTheSame(T oldItem, T newItem);
        public abstract boolean areContentsTheSame(T oldItem, T newItem);
        public Object getChangePayload(T oldItem, T newItem) { return null; }
    }

    /** Longest common part of both lists; everything else is removed or inserted. */
    public static class DiffResult {
        private final Callback cb;

        DiffResult(Callback cb) {
            this.cb = cb;
        }

        public void dispatchUpdatesTo(RecyclerView.Adapter<?> adapter) {
            int n = cb.getOldListSize(), m = cb.getNewListSize();
            if ((long) n * m > 4_000_000) {
                adapter.notifyDataSetChanged();
                return;
            }
            int[][] len = new int[n + 1][m + 1];
            for (int i = n - 1; i >= 0; i--)
                for (int j = m - 1; j >= 0; j--) len[i][j] = cb.areItemsTheSame(i, j) ? len[i + 1][j + 1] + 1 : Math.max(len[i + 1][j], len[i][j + 1]);
            for (int i = 0, j = 0, at = 0; i < n || j < m; ) {
                if (i < n && j < m && cb.areItemsTheSame(i, j)) {
                    if (!cb.areContentsTheSame(i, j)) adapter.notifyItemChanged(at, cb.getChangePayload(i, j));
                    i++;
                    j++;
                    at++;
                } else if (j < m && (i == n || len[i][j + 1] >= len[i + 1][j])) {
                    adapter.notifyItemInserted(at++);
                    j++;
                } else {
                    adapter.notifyItemRemoved(at);
                    i++;
                }
            }
        }
    }

    public static DiffResult calculateDiff(Callback cb) { return new DiffResult(cb); }
    public static DiffResult calculateDiff(Callback cb, boolean detectMoves) { return new DiffResult(cb); }

    static <T> Callback of(List<T> old, List<T> now, ItemCallback<T> c) {
        return new Callback() {
            @Override public int getOldListSize() { return old.size(); }
            @Override public int getNewListSize() { return now.size(); }
            @Override public boolean areItemsTheSame(int o, int n) { T a = old.get(o), b = now.get(n); return a != null && b != null ? c.areItemsTheSame(a, b) : a == b; }
            @Override public boolean areContentsTheSame(int o, int n) { T a = old.get(o), b = now.get(n); return a != null && b != null ? c.areContentsTheSame(a, b) : a == b; }
            @Override public Object getChangePayload(int o, int n) { return c.getChangePayload(old.get(o), now.get(n)); }
        };
    }
}
