package androidx.fragment.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.content.res.Resources;
import android.os.Bundle;
import android.util.AttributeSet;
import android.view.ContextMenu;
import android.view.LayoutInflater;
import android.view.Menu;
import android.view.MenuInflater;
import android.view.MenuItem;
import android.view.View;
import android.view.ViewGroup;
import android.view.animation.Animation;
import androidx.activity.result.ActivityResultCallback;
import androidx.activity.result.ActivityResultCaller;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContract;
import androidx.lifecycle.HasDefaultViewModelProviderFactory;
import androidx.lifecycle.Lifecycle;
import androidx.lifecycle.LifecycleOwner;
import androidx.lifecycle.LifecycleRegistry;
import androidx.lifecycle.LiveData;
import androidx.lifecycle.MutableLiveData;
import androidx.lifecycle.ViewModelProvider;
import androidx.lifecycle.ViewModelStore;
import androidx.lifecycle.ViewModelStoreOwner;
import com.lab.LabRuntime;

import java.util.Map;
import java.util.UUID;
import java.util.WeakHashMap;

public class Fragment implements LifecycleOwner, ViewModelStoreOwner, HasDefaultViewModelProviderFactory, ActivityResultCaller, View.OnCreateContextMenuListener {
    private static final Map<View, Fragment> VIEWS = new WeakHashMap<>();

    public static class InstantiationException extends RuntimeException {
        public InstantiationException(String msg, Exception cause) { super(msg, cause); }
        InstantiationException(String msg, Throwable cause) { super(msg, cause); }
    }

    /** State of a fragment as it is kept for a restart. */
    public static class SavedState implements android.os.Parcelable {
        final Bundle state;

        SavedState(Bundle state) {
            this.state = state;
        }

        @Override public int describeContents() { return 0; }
        @Override public void writeToParcel(android.os.Parcel dest, int flags) { dest.writeBundle(state); }
    }

    private final class ViewOwner implements LifecycleOwner {
        final LifecycleRegistry registry = new LifecycleRegistry(this);
        @Override public Lifecycle getLifecycle() { return registry; }
    }

    int state = FragmentManager.NONE;
    String who = UUID.randomUUID().toString();
    int containerId;
    int fragmentId;
    String tag;
    boolean added, removing, hidden, detached, inLayout, retain, retained, menuVisible = true, hasMenu, waiting;
    int nesting;
    int enterAnim;
    int launchers;
    Lifecycle.State max = Lifecycle.State.RESUMED;
    FragmentManager manager;
    FragmentManager children;
    Bundle saved;
    Bundle savedViews;
    ViewGroup container;
    View view;
    private final int layout;
    private FragmentActivity activity;
    private Bundle arguments;
    private boolean called;
    private boolean userVisible = true;
    private Fragment target;
    private int targetCode;
    private LifecycleRegistry registry = new LifecycleRegistry(this);
    private ViewOwner viewOwner;
    private final MutableLiveData<LifecycleOwner> viewOwnerData = new MutableLiveData<>();

    public Fragment() {
        this(0);
    }

    public Fragment(int contentLayoutId) {
        layout = contentLayoutId;
    }

    public static Fragment instantiate(Context context, String fname) { return instantiate(context, fname, null); }

    public static Fragment instantiate(Context context, String fname, Bundle args) {
        Fragment f = new FragmentFactory().instantiate(context.getClass().getClassLoader(), fname);
        if (args != null) f.setArguments(args);
        return f;
    }

    static Fragment labOf(View v) { return VIEWS.get(v); }

    /* ---------- for the app to override ---------- */

    public void onAttach(Context context) {
        called = true;
        onAttach((Activity) activity);
    }

    @Deprecated public void onAttach(Activity activity) { called = true; }
    public void onCreate(Bundle savedInstanceState) { called = true; }
    public View onCreateView(LayoutInflater inflater, ViewGroup container, Bundle savedInstanceState) { return layout == 0 ? null : inflater.inflate(layout, container, false); }
    public void onViewCreated(View view, Bundle savedInstanceState) { }
    @Deprecated public void onActivityCreated(Bundle savedInstanceState) { called = true; }
    public void onViewStateRestored(Bundle savedInstanceState) { called = true; }
    public void onStart() { called = true; }
    public void onResume() { called = true; }
    public void onSaveInstanceState(Bundle outState) { }
    public void onPause() { called = true; }
    public void onStop() { called = true; }
    public void onDestroyView() { called = true; }
    public void onDestroy() { called = true; }
    public void onDetach() { called = true; }
    public void onHiddenChanged(boolean hidden) { }
    public void onConfigurationChanged(Configuration newConfig) { called = true; }
    public void onLowMemory() { called = true; }
    public void onAttachFragment(Fragment childFragment) { }
    public void onInflate(Context context, AttributeSet attrs, Bundle savedInstanceState) { called = true; }
    public Animation onCreateAnimation(int transit, boolean enter, int nextAnim) { return null; }
    public LayoutInflater onGetLayoutInflater(Bundle savedInstanceState) { return LayoutInflater.labFor(requireContext(), children); }
    @Deprecated public void onCreateOptionsMenu(Menu menu, MenuInflater inflater) { }
    @Deprecated public void onPrepareOptionsMenu(Menu menu) { }
    @Deprecated public boolean onOptionsItemSelected(MenuItem item) { return false; }
    @Deprecated public void onDestroyOptionsMenu() { }
    @Override public void onCreateContextMenu(ContextMenu menu, View v, ContextMenu.ContextMenuInfo menuInfo) { requireActivity().onCreateContextMenu(menu, v, menuInfo); }
    public boolean onContextItemSelected(MenuItem item) { return false; }
    @Deprecated public void onActivityResult(int requestCode, int resultCode, Intent data) { }
    @Deprecated public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) { }

    /* ---------- steps of the manager ---------- */

    private void check(String method) {
        if (!called) throw new IllegalStateException("Fragment " + this + " did not call through to super." + method + "()");
    }

    void attach(FragmentManager m) {
        manager = m;
        activity = m.activity;
        if (children == null) children = new FragmentManager(activity, this);
        called = false;
        onAttach((Context) activity);
        check("onAttach");
        m.attached(this);
        children.state = FragmentManager.ATTACHED;
    }

    void create() {
        if (retained) {
            retained = false;
            children.move(FragmentManager.CREATED);
            return;
        }
        if (saved != null) children.restore(saved);
        called = false;
        onCreate(saved);
        check("onCreate");
        registry.setCurrentState(Lifecycle.State.CREATED);
        if (children.state < FragmentManager.CREATED) children.move(FragmentManager.CREATED);
    }

    void createView() {
        if (container == null && containerId != 0) {
            container = manager.container(this);
            if (container == null && !waiting) {
                String name = LabRuntime.res.ref(containerId);
                throw new IllegalArgumentException("No view found for id 0x" + Integer.toHexString(containerId) + " (" + (name == null ? "unknown" : LabRuntime.packageName + ":" + name.substring(1)) + ") for fragment " + this);
            }
        }
        children.fresh();
        viewOwner = new ViewOwner();
        view = onCreateView(onGetLayoutInflater(saved), container, saved);
        if (view == null) {
            viewOwner = null;
        } else {
            VIEWS.put(view, this);
            view.labSaveFromParent = false;
            if (container != null && view.getParent() == null) container.addView(view);
            else if (container != null && view.getParent() != container)
                throw new IllegalStateException("The specified child already has a parent. You must call removeView() on the child's parent first.");
            if (hidden) view.setVisibility(View.GONE);
            if (enterAnim != 0) view.startAnimation(android.view.animation.AnimationUtils.loadAnimation(activity, enterAnim));
            enterAnim = 0;
            viewOwnerData.setValue(viewOwner);
            onViewCreated(view, saved);
        }
        called = false;
        onActivityCreated(saved);
        check("onActivityCreated");
        if (view != null) {
            if (savedViews != null) Activity.labRestoreViews(view, savedViews);
            savedViews = null;
        }
        called = false;
        onViewStateRestored(saved);
        check("onViewStateRestored");
        if (viewOwner != null) viewOwner.registry.setCurrentState(Lifecycle.State.CREATED);
        children.move(FragmentManager.VIEW);
        saved = null;
    }

    void start() {
        children.fresh();
        children.executePendingTransactions();
        called = false;
        onStart();
        check("onStart");
        registry.setCurrentState(Lifecycle.State.STARTED);
        if (viewOwner != null) viewOwner.registry.setCurrentState(Lifecycle.State.STARTED);
        children.move(FragmentManager.STARTED);
    }

    void resume() {
        children.fresh();
        children.executePendingTransactions();
        called = false;
        onResume();
        check("onResume");
        registry.setCurrentState(Lifecycle.State.RESUMED);
        if (viewOwner != null) viewOwner.registry.setCurrentState(Lifecycle.State.RESUMED);
        children.move(FragmentManager.RESUMED);
    }

    void pause() {
        children.move(FragmentManager.STARTED);
        if (viewOwner != null) viewOwner.registry.setCurrentState(Lifecycle.State.STARTED);
        registry.setCurrentState(Lifecycle.State.STARTED);
        called = false;
        onPause();
        check("onPause");
    }

    void stop() {
        children.move(FragmentManager.VIEW);
        if (viewOwner != null) viewOwner.registry.setCurrentState(Lifecycle.State.CREATED);
        registry.setCurrentState(Lifecycle.State.CREATED);
        called = false;
        onStop();
        check("onStop");
    }

    void destroyView() {
        if (view != null && saved == null) {
            savedViews = new Bundle();
            Activity.labSaveViews(view, savedViews);
            Bundle b = new Bundle();
            onSaveInstanceState(b);
            if (!b.isEmpty()) saved = b;
        }
        children.move(FragmentManager.CREATED);
        if (viewOwner != null) viewOwner.registry.setCurrentState(Lifecycle.State.DESTROYED);
        called = false;
        onDestroyView();
        check("onDestroyView");
        if (view != null && view.getParent() instanceof ViewGroup) ((ViewGroup) view.getParent()).removeView(view);
        view = null;
        viewOwner = null;
        container = null;
        viewOwnerData.setValue(null);
    }

    void destroy(boolean keepModels) {
        if (retain && keepModels) {
            retained = true;
            return;
        }
        children.move(FragmentManager.NONE);
        registry.setCurrentState(Lifecycle.State.DESTROYED);
        called = false;
        onDestroy();
        check("onDestroy");
        if (!keepModels) activity.labClearStore(who);
    }

    void detach() {
        called = false;
        onDetach();
        check("onDetach");
        if (!retained) children = null;
        activity = null;
        manager = null;
        if (!added && !retained && nesting == 0) {
            // A removed fragment can be added again as a new one.
            registry = new LifecycleRegistry(this);
            removing = false;
            who = UUID.randomUUID().toString();
            inLayout = false;
            containerId = 0;
            fragmentId = 0;
            tag = null;
        }
    }

    Bundle save() {
        Bundle out = new Bundle();
        onSaveInstanceState(out);
        if (children != null) children.saveTo(out);
        return out;
    }

    /* ---------- information ---------- */

    @Override public Lifecycle getLifecycle() { return registry; }

    public LifecycleOwner getViewLifecycleOwner() {
        if (viewOwner == null) throw new IllegalStateException("Can't access the Fragment View's LifecycleOwner for " + this + " when getView() is null i.e., before onCreateView() or after onDestroyView()");
        return viewOwner;
    }

    public LiveData<LifecycleOwner> getViewLifecycleOwnerLiveData() { return viewOwnerData; }

    @Override
    public ViewModelStore getViewModelStore() {
        if (activity == null) throw new IllegalStateException("Can't access ViewModels from detached fragment");
        return activity.labStore(who);
    }

    @Override public ViewModelProvider.Factory getDefaultViewModelProviderFactory() { return new ViewModelProvider.AndroidViewModelFactory(LabRuntime.application()); }

    public final FragmentActivity getActivity() { return activity; }
    public Context getContext() { return activity; }
    public final Object getHost() { return activity; }
    public View getView() { return view; }
    public final Bundle getArguments() { return arguments; }
    public final String getTag() { return tag; }
    public final int getId() { return fragmentId; }
    public final boolean isAdded() { return activity != null && added; }
    public final boolean isDetached() { return detached; }
    public final boolean isRemoving() { return removing; }
    public final boolean isInLayout() { return inLayout; }
    public final boolean isResumed() { return state >= FragmentManager.RESUMED; }
    public final boolean isHidden() { return hidden || getParentFragment() != null && getParentFragment().isHidden(); }
    public final boolean isVisible() { return isAdded() && !isHidden() && view != null && view.isAttachedToWindow() && view.getVisibility() == View.VISIBLE; }
    public final boolean isStateSaved() { return manager != null && manager.isStateSaved(); }
    public final Fragment getParentFragment() { return manager == null ? null : manager.parent; }
    @Deprecated public final FragmentManager getFragmentManager() { return manager; }

    public final FragmentActivity requireActivity() {
        if (activity == null) throw new IllegalStateException("Fragment " + this + " not attached to an activity.");
        return activity;
    }

    public final Context requireContext() {
        if (activity == null) throw new IllegalStateException("Fragment " + this + " not attached to a context.");
        return activity;
    }

    public final View requireView() {
        if (view == null) throw new IllegalStateException("Fragment " + this + " did not return a View from onCreateView() or this was called before onCreateView().");
        return view;
    }

    public final Bundle requireArguments() {
        if (arguments == null) throw new IllegalStateException("Fragment " + this + " does not have any arguments.");
        return arguments;
    }

    public final Fragment requireParentFragment() {
        if (getParentFragment() == null) throw new IllegalStateException("Fragment " + this + (activity == null ? " is not attached to any Fragment or host" : " is not a child Fragment, it is directly attached to " + activity));
        return getParentFragment();
    }

    public final FragmentManager getParentFragmentManager() {
        if (manager == null) throw new IllegalStateException("Fragment " + this + " not associated with a fragment manager.");
        return manager;
    }

    public final FragmentManager getChildFragmentManager() {
        if (activity == null) throw new IllegalStateException("Fragment " + this + " has not been attached yet.");
        return children;
    }

    public void setArguments(Bundle args) {
        if (manager != null && isStateSaved()) throw new IllegalStateException("Fragment already added and state has been saved");
        arguments = args;
    }

    public final LayoutInflater getLayoutInflater() { return onGetLayoutInflater(null); }
    public final Resources getResources() { return requireContext().getResources(); }
    public final String getString(int resId) { return requireContext().getString(resId); }
    public final String getString(int resId, Object... formatArgs) { return requireContext().getString(resId, formatArgs); }
    public final CharSequence getText(int resId) { return requireContext().getText(resId); }

    @Deprecated
    public void setRetainInstance(boolean retain) { this.retain = retain; }
    @Deprecated public final boolean getRetainInstance() { return retain; }
    @Deprecated public void setTargetFragment(Fragment fragment, int requestCode) { target = fragment; targetCode = requestCode; }
    @Deprecated public final Fragment getTargetFragment() { return target; }
    @Deprecated public final int getTargetRequestCode() { return targetCode; }
    @Deprecated public void setUserVisibleHint(boolean isVisibleToUser) { userVisible = isVisibleToUser; }
    @Deprecated public boolean getUserVisibleHint() { return userVisible; }

    public void setInitialSavedState(SavedState state) {
        if (manager != null) throw new IllegalStateException("Fragment already added");
        saved = state == null ? null : state.state;
    }

    public void setHasOptionsMenu(boolean hasMenu) {
        this.hasMenu = hasMenu;
        if (isAdded() && !isHidden()) activity.invalidateOptionsMenu();
    }

    public void setMenuVisibility(boolean menuVisible) {
        this.menuVisible = menuVisible;
        if (hasMenu && isAdded() && !isHidden()) activity.invalidateOptionsMenu();
    }

    public void setEnterTransition(Object transition) { }
    public void setExitTransition(Object transition) { }
    public void postponeEnterTransition() { }
    public void startPostponedEnterTransition() { }

    /* ---------- actions ---------- */

    public void startActivity(Intent intent) { startActivity(intent, null); }

    public void startActivity(Intent intent, Bundle options) {
        if (activity == null) throw new IllegalStateException("Fragment " + this + " not attached to Activity");
        activity.startActivity(intent, options);
    }

    @Deprecated
    public void startActivityForResult(Intent intent, int requestCode) {
        if (activity == null) throw new IllegalStateException("Fragment " + this + " not attached to Activity");
        activity.labStartFrom(this, intent, requestCode);
    }

    @Deprecated public void startActivityForResult(Intent intent, int requestCode, Bundle options) { startActivityForResult(intent, requestCode); }

    @Deprecated
    public final void requestPermissions(String[] permissions, int requestCode) {
        if (activity == null) throw new IllegalStateException("Fragment " + this + " not attached to Activity");
        labRequestPermissions(permissions, requestCode);
    }

    private void labRequestPermissions(String[] names, int code) {
        com.lab.LabPermissions.request(activity, names, code, (grants) -> onRequestPermissionsResult(code, names, grants));
    }

    public boolean shouldShowRequestPermissionRationale(String permission) { return com.lab.LabPermissions.rationale(permission); }
    public void registerForContextMenu(View view) { view.setOnCreateContextMenuListener(this); }
    public void unregisterForContextMenu(View view) { view.setOnCreateContextMenuListener(null); }

    @Override
    public final <I, O> ActivityResultLauncher<I> registerForActivityResult(ActivityResultContract<I, O> contract, ActivityResultCallback<O> callback) {
        if (state > FragmentManager.CREATED)
            throw new IllegalStateException("Fragment " + this + " is attempting to registerForActivityResult after being created. Fragments must call registerForActivityResult() before they are created (i.e. initialization, onAttach(), or onCreate()).");
        String key = "#" + launchers++;
        return new ActivityResultLauncher<I>() {
            private ActivityResultLauncher<I> real;

            @Override
            public void launch(I input) {
                if (activity == null) throw new IllegalStateException("Operation cannot be started before fragment is in created state");
                real = activity.labLauncher("fragment_" + who + key, contract, callback);
                real.launch(input);
            }

            @Override
            public void unregister() {
                if (real != null) real.unregister();
            }
        };
    }

    /** Fields of a restored fragment. */
    final void labArguments(Bundle args) { arguments = args; }

    @Override public final boolean equals(Object o) { return super.equals(o); }
    @Override public final int hashCode() { return super.hashCode(); }

    @Override
    public String toString() {
        return getClass().getSimpleName() + "{" + Integer.toHexString(System.identityHashCode(this)) + "} (" + who + (fragmentId != 0 ? " id=0x" + Integer.toHexString(fragmentId) : "") + (tag != null ? " tag=" + tag : "") + ")";
    }
}
