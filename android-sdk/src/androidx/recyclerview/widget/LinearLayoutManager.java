package androidx.recyclerview.widget;

import android.content.Context;

public class LinearLayoutManager extends RecyclerView.LayoutManager {
    public static final int HORIZONTAL = 0;
    public static final int VERTICAL = 1;

    private int orientation = VERTICAL;
    private boolean reverse;

    public LinearLayoutManager(Context context) {
    }

    public LinearLayoutManager(Context context, int orientation, boolean reverseLayout) {
        this.orientation = orientation;
        this.reverse = reverseLayout;
    }

    public int getOrientation() { return orientation; }
    public void setOrientation(int orientation) { this.orientation = orientation; }
    public void setReverseLayout(boolean reverseLayout) { reverse = reverseLayout; }
    public void setStackFromEnd(boolean stackFromEnd) { }

    @Override
    public void labApply(RecyclerView view) {
        view.labManagerAttr("app:layoutManager", "LinearLayoutManager");
        view.labManagerAttr("app:spanCount", null);
        view.labManagerAttr("android:orientation", orientation == HORIZONTAL ? "horizontal" : "vertical");
        if (reverse) view.labManagerAttr("app:reverseLayout", "true");
    }
}
