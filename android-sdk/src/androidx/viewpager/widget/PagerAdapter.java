package androidx.viewpager.widget;

import android.database.DataSetObserver;
import android.os.Parcelable;
import android.view.View;
import android.view.ViewGroup;

import java.util.ArrayList;
import java.util.List;

public abstract class PagerAdapter {
    public static final int POSITION_UNCHANGED = -1;
    public static final int POSITION_NONE = -2;

    private final List<DataSetObserver> observers = new ArrayList<>();

    public abstract int getCount();
    public abstract boolean isViewFromObject(View view, Object object);
    public void startUpdate(ViewGroup container) { }
    public Object instantiateItem(ViewGroup container, int position) { throw new UnsupportedOperationException("Required method instantiateItem was not overridden"); }
    public void destroyItem(ViewGroup container, int position, Object object) { throw new UnsupportedOperationException("Required method destroyItem was not overridden"); }
    public void setPrimaryItem(ViewGroup container, int position, Object object) { }
    public void finishUpdate(ViewGroup container) { }
    public Parcelable saveState() { return null; }
    public void restoreState(Parcelable state, ClassLoader loader) { }
    public int getItemPosition(Object object) { return POSITION_UNCHANGED; }
    public CharSequence getPageTitle(int position) { return null; }
    public float getPageWidth(int position) { return 1f; }
    public void notifyDataSetChanged() { for (DataSetObserver o : new ArrayList<>(observers)) o.onChanged(); }
    public void registerDataSetObserver(DataSetObserver observer) { observers.add(observer); }
    public void unregisterDataSetObserver(DataSetObserver observer) { observers.remove(observer); }
}
