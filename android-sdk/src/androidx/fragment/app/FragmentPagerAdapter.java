package androidx.fragment.app;

import android.view.View;
import android.view.ViewGroup;
import androidx.lifecycle.Lifecycle;
import androidx.viewpager.widget.PagerAdapter;

@Deprecated
public abstract class FragmentPagerAdapter extends PagerAdapter {
    public static final int BEHAVIOR_SET_USER_VISIBLE_HINT = 0;
    public static final int BEHAVIOR_RESUME_ONLY_CURRENT_FRAGMENT = 1;

    final FragmentManager manager;
    private final int behavior;
    private Fragment primary;

    public FragmentPagerAdapter(FragmentManager fm) { this(fm, BEHAVIOR_SET_USER_VISIBLE_HINT); }

    public FragmentPagerAdapter(FragmentManager fm, int behavior) {
        manager = fm;
        this.behavior = behavior;
    }

    public abstract Fragment getItem(int position);
    public long getItemId(int position) { return position; }

    @Override
    public Object instantiateItem(ViewGroup container, int position) {
        String tag = "android:switcher:" + container.getId() + ":" + getItemId(position);
        Fragment f = manager.findFragmentByTag(tag);
        if (f == null) f = getItem(position);
        else if (f.detached) manager.beginTransaction().attach(f).commitNowAllowingStateLoss();
        if (behavior == BEHAVIOR_RESUME_ONLY_CURRENT_FRAGMENT && f != primary) manager.labMax(f, Lifecycle.State.STARTED);
        manager.labPage(container, f, tag);
        return f;
    }

    @Override public void destroyItem(ViewGroup container, int position, Object object) { manager.beginTransaction().detach((Fragment) object).commitNowAllowingStateLoss(); }

    @Override
    public void setPrimaryItem(ViewGroup container, int position, Object object) {
        Fragment f = (Fragment) object;
        if (f == primary) return;
        if (primary != null) {
            primary.setUserVisibleHint(false);
            if (behavior == BEHAVIOR_RESUME_ONLY_CURRENT_FRAGMENT && primary.manager != null) manager.labMax(primary, Lifecycle.State.STARTED);
        }
        primary = f;
        if (f == null) return;
        f.setUserVisibleHint(true);
        if (behavior == BEHAVIOR_RESUME_ONLY_CURRENT_FRAGMENT) manager.labMax(f, Lifecycle.State.RESUMED);
    }

    @Override public boolean isViewFromObject(View view, Object object) { return ((Fragment) object).getView() == view; }
}
