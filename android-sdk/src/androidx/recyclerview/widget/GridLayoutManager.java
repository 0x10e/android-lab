package androidx.recyclerview.widget;

import android.content.Context;

public class GridLayoutManager extends LinearLayoutManager {
    private int spanCount;

    public GridLayoutManager(Context context, int spanCount) {
        super(context);
        this.spanCount = spanCount;
    }

    public GridLayoutManager(Context context, int spanCount, int orientation, boolean reverseLayout) {
        super(context, orientation, reverseLayout);
        this.spanCount = spanCount;
    }

    public int getSpanCount() { return spanCount; }
    public void setSpanCount(int spanCount) { this.spanCount = spanCount; }

    @Override
    public void labApply(RecyclerView view) {
        super.labApply(view);
        view.labManagerAttr("app:layoutManager", "GridLayoutManager");
        view.labManagerAttr("app:spanCount", String.valueOf(spanCount));
    }
}
