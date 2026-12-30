package androidx.swiperefreshlayout.widget;

import android.content.Context;
import android.util.AttributeSet;
import android.widget.FrameLayout;

import java.util.Map;

public class SwipeRefreshLayout extends FrameLayout {
    public interface OnRefreshListener {
        void onRefresh();
    }

    private OnRefreshListener listener;
    private boolean refreshing;

    public SwipeRefreshLayout(Context context) { super(context); }
    public SwipeRefreshLayout(Context context, AttributeSet attrs) { super(context, attrs); }

    public void setOnRefreshListener(OnRefreshListener listener) { this.listener = listener; }
    public void setRefreshing(boolean refreshing) { labCheckThread(); this.refreshing = refreshing; }
    public boolean isRefreshing() { return refreshing; }
    public void setColorSchemeColors(int... colors) { }
    public void setColorSchemeResources(int... colorResIds) { }

    @Override public void labExtra(Map<String, Object> out) { out.put("refreshing", refreshing); }

    @Override
    public boolean labEvent(String type, Map<String, Object> e) {
        if (!type.equals("refresh")) return super.labEvent(type, e);
        if (!isEnabled() || refreshing) return true;
        refreshing = true;
        if (listener != null) listener.onRefresh();
        return true;
    }
}
