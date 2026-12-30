package androidx.fragment.app;

import android.view.ViewGroup;

@Deprecated
public abstract class FragmentStatePagerAdapter extends FragmentPagerAdapter {
    public FragmentStatePagerAdapter(FragmentManager fm) { super(fm); }
    public FragmentStatePagerAdapter(FragmentManager fm, int behavior) { super(fm, behavior); }

    @Override
    public void destroyItem(ViewGroup container, int position, Object object) { manager.labPageGone((Fragment) object); }
}
