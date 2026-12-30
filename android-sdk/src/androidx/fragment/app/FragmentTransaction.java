package androidx.fragment.app;

import android.os.Bundle;
import android.view.View;
import androidx.lifecycle.Lifecycle;
import com.lab.LabRuntime;

import java.util.ArrayList;
import java.util.List;

public class FragmentTransaction {
    public static final int TRANSIT_NONE = 0;
    public static final int TRANSIT_FRAGMENT_OPEN = 4097;
    public static final int TRANSIT_FRAGMENT_CLOSE = 8194;
    public static final int TRANSIT_FRAGMENT_FADE = 4099;

    static final int ADD = 1, REPLACE = 2, REMOVE = 3, HIDE = 4, SHOW = 5, DETACH = 6, ATTACH = 7, PRIMARY = 8, MAX = 9;

    static final class Op {
        final int cmd;
        final Fragment f;
        Fragment before;
        Lifecycle.State max, oldMax;
        int enter;
        int popEnter;

        Op(int cmd, Fragment f) {
            this.cmd = cmd;
            this.f = f;
        }
    }

    final FragmentManager manager;
    List<Op> ops = new ArrayList<>();
    boolean stacked;
    String name;
    int index = -1;
    private final List<Runnable> after = new ArrayList<>();
    private boolean allowStack = true;
    private boolean committed;
    private int enter, popEnter;

    FragmentTransaction(FragmentManager manager) {
        this.manager = manager;
    }

    private FragmentTransaction op(int cmd, Fragment f) {
        Op o = new Op(cmd, f);
        o.enter = enter;
        o.popEnter = popEnter;
        ops.add(o);
        return this;
    }

    private Fragment make(Class<? extends Fragment> c, Bundle args) {
        Fragment f = manager.getFragmentFactory().instantiate(c.getClassLoader(), c.getName());
        if (args != null) f.setArguments(args);
        return f;
    }

    private FragmentTransaction place(int cmd, int containerViewId, Fragment f, String tag) {
        if (f == null) throw new NullPointerException("Attempt to invoke virtual method 'java.lang.Class java.lang.Object.getClass()' on a null object reference (fragment)");
        Class<?> c = f.getClass();
        int m = c.getModifiers();
        if (c.isAnonymousClass() || !java.lang.reflect.Modifier.isPublic(m) || (c.isMemberClass() && !java.lang.reflect.Modifier.isStatic(m)))
            throw new IllegalStateException("Fragment " + c.getCanonicalName() + " must be a public static class to be  properly recreated from instance state.");
        if (tag != null) {
            if (f.tag != null && !tag.equals(f.tag)) throw new IllegalStateException("Can't change tag of fragment " + f + ": was " + f.tag + " now " + tag);
            f.tag = tag;
        }
        if (containerViewId != 0) {
            if (containerViewId == View.NO_ID) throw new IllegalArgumentException("Can't add fragment " + f + " with tag " + tag + " to container view with no id");
            if (f.fragmentId != 0 && f.fragmentId != containerViewId)
                throw new IllegalStateException("Can't change container ID of fragment " + f + ": was " + f.fragmentId + " now " + containerViewId);
            f.containerId = f.fragmentId = containerViewId;
        }
        return op(cmd, f);
    }

    public FragmentTransaction add(Fragment fragment, String tag) { return place(ADD, 0, fragment, tag); }
    public FragmentTransaction add(int containerViewId, Fragment fragment) { return place(ADD, containerViewId, fragment, null); }
    public FragmentTransaction add(int containerViewId, Fragment fragment, String tag) { return place(ADD, containerViewId, fragment, tag); }
    public final FragmentTransaction add(Class<? extends Fragment> fragmentClass, Bundle args, String tag) { return add(make(fragmentClass, args), tag); }
    public final FragmentTransaction add(int containerViewId, Class<? extends Fragment> fragmentClass, Bundle args) { return add(containerViewId, make(fragmentClass, args)); }
    public final FragmentTransaction add(int containerViewId, Class<? extends Fragment> fragmentClass, Bundle args, String tag) { return add(containerViewId, make(fragmentClass, args), tag); }
    public FragmentTransaction replace(int containerViewId, Fragment fragment) { return replace(containerViewId, fragment, null); }

    public FragmentTransaction replace(int containerViewId, Fragment fragment, String tag) {
        if (containerViewId == 0) throw new IllegalArgumentException("Must use non-zero containerViewId");
        return place(REPLACE, containerViewId, fragment, tag);
    }

    public final FragmentTransaction replace(int containerViewId, Class<? extends Fragment> fragmentClass, Bundle args) { return replace(containerViewId, make(fragmentClass, args), null); }
    public final FragmentTransaction replace(int containerViewId, Class<? extends Fragment> fragmentClass, Bundle args, String tag) { return replace(containerViewId, make(fragmentClass, args), tag); }
    public FragmentTransaction remove(Fragment fragment) { return op(REMOVE, known(fragment)); }
    public FragmentTransaction hide(Fragment fragment) { return op(HIDE, known(fragment)); }
    public FragmentTransaction show(Fragment fragment) { return op(SHOW, known(fragment)); }
    public FragmentTransaction detach(Fragment fragment) { return op(DETACH, known(fragment)); }
    public FragmentTransaction attach(Fragment fragment) { return op(ATTACH, fragment); }
    public FragmentTransaction setPrimaryNavigationFragment(Fragment fragment) { return op(PRIMARY, fragment); }

    public FragmentTransaction setMaxLifecycle(Fragment fragment, Lifecycle.State state) {
        op(MAX, fragment);
        ops.get(ops.size() - 1).max = state;
        return this;
    }

    private Fragment known(Fragment f) {
        if (f == null) throw new NullPointerException("Attempt to read from field 'androidx.fragment.app.FragmentManager androidx.fragment.app.Fragment.mFragmentManager' on a null object reference");
        if (f.manager != null && f.manager != manager) throw new IllegalStateException("Cannot use Fragment attached to a different FragmentManager. Fragment " + f + " is already attached to a FragmentManager.");
        return f;
    }

    public boolean isEmpty() { return ops.isEmpty(); }
    public FragmentTransaction setCustomAnimations(int enter, int exit) { return setCustomAnimations(enter, exit, 0, 0); }

    public FragmentTransaction setCustomAnimations(int enter, int exit, int popEnter, int popExit) {
        this.enter = enter;
        this.popEnter = popEnter;
        return this;
    }

    public FragmentTransaction setTransition(int transition) { return this; }
    public FragmentTransaction addSharedElement(View sharedElement, String name) { return this; }
    public FragmentTransaction setReorderingAllowed(boolean reorderingAllowed) { return this; }

    public FragmentTransaction addToBackStack(String name) {
        if (!allowStack) throw new IllegalStateException("This FragmentTransaction is not allowed to be added to the back stack.");
        stacked = true;
        this.name = name;
        return this;
    }

    public boolean isAddToBackStackAllowed() { return allowStack; }

    public FragmentTransaction disallowAddToBackStack() {
        if (stacked) throw new IllegalStateException("This transaction is already being added to the back stack");
        allowStack = false;
        return this;
    }

    public FragmentTransaction runOnCommit(Runnable runnable) {
        disallowAddToBackStack();
        after.add(runnable);
        return this;
    }

    private void once() {
        if (committed) throw new IllegalStateException("commit already called");
        committed = true;
    }

    public int commit() { return enqueue(false); }
    public int commitAllowingStateLoss() { return enqueue(true); }

    private int enqueue(boolean loss) {
        once();
        if (stacked) index = manager.nextIndex++;
        manager.enqueue(() -> manager.run(this), loss);
        return index;
    }

    public void commitNow() { now(false); }
    public void commitNowAllowingStateLoss() { now(true); }

    private void now(boolean loss) {
        disallowAddToBackStack();
        once();
        manager.runNow(() -> manager.run(this), loss);
    }

    void done() {
        for (Runnable r : after) r.run();
    }
}
