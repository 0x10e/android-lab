package androidx.fragment.app;

import android.content.Context;
import android.os.Bundle;
import android.util.AttributeSet;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import com.lab.LabAttrs;
import com.lab.LabInflater;

/** Also stands in for the older fragment tag, whose fragment gets its view at once. */
public final class FragmentContainerView extends FrameLayout {
    public FragmentContainerView(Context context) {
        super(context);
    }

    public FragmentContainerView(Context context, AttributeSet attrs) {
        super(context, attrs);
        LabAttrs a = LabAttrs.of(attrs);
        if (a == null) return;
        String name = a.has("android:name") ? a.get("android:name") : a.get("class");
        if (name == null || name.isEmpty()) return;
        FragmentManager fm = LabInflater.fragmentHost instanceof FragmentManager ? (FragmentManager) LabInflater.fragmentHost
            : com.lab.LabRuntime.activityOf(context) instanceof FragmentActivity ? ((FragmentActivity) com.lab.LabRuntime.activityOf(context)).getSupportFragmentManager() : null;
        if (fm == null) throw new IllegalStateException("FragmentContainerView must be within a FragmentActivity to be instantiated from XML.");
        if (getId() == NO_ID && !a.has("android:tag")) throw new IllegalStateException("FragmentContainerView must have an android:id to add Fragment " + name);
        fm.labFromLayout(this, name, a.get("android:tag"), a.tag.equals("fragment"));
    }

    public FragmentContainerView(Context context, AttributeSet attrs, int defStyleAttr) {
        this(context, attrs);
    }

    @SuppressWarnings("unchecked")
    public <F extends Fragment> F getFragment() {
        FragmentActivity a = (FragmentActivity) com.lab.LabRuntime.activityOf(getContext());
        return (F) a.getSupportFragmentManager().labFindDeep(getId());
    }

    @Override
    public void addView(View child, int index, ViewGroup.LayoutParams params) {
        if (Fragment.labOf(child) == null)
            throw new IllegalStateException("Views added to a FragmentContainerView must be associated with a Fragment. View " + child + " is not associated with a Fragment.");
        super.addView(child, index, params);
    }
}
