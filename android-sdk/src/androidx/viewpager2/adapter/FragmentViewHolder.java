package androidx.viewpager2.adapter;

import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import androidx.recyclerview.widget.RecyclerView;

public final class FragmentViewHolder extends RecyclerView.ViewHolder {
    private FragmentViewHolder(FrameLayout container) {
        super(container);
    }

    static FragmentViewHolder create(ViewGroup parent) {
        FrameLayout box = new FrameLayout(parent.getContext());
        box.setLayoutParams(new ViewGroup.LayoutParams(-1, -1));
        box.setId(View.generateViewId());
        return new FragmentViewHolder(box);
    }

    FrameLayout getContainer() { return (FrameLayout) itemView; }
}
