package androidx.fragment.app;

import android.content.Context;
import android.os.Bundle;
import android.view.Menu;
import android.view.MenuInflater;
import android.view.MenuItem;
import android.view.View;
import android.view.ViewGroup;
import androidx.activity.OnBackPressedCallback;
import androidx.lifecycle.Lifecycle;
import androidx.lifecycle.LifecycleEventObserver;
import androidx.lifecycle.LifecycleOwner;
import com.lab.LabRuntime;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class FragmentManager {
    public static final int POP_BACK_STACK_INCLUSIVE = 1;
    static final int NONE = -1, ATTACHED = 0, CREATED = 1, VIEW = 2, STARTED = 3, RESUMED = 4;
    private static final String KEY = "android:support:fragments";

    public interface BackStackEntry {
        int getId();
        String getName();
    }

    public interface OnBackStackChangedListener {
        void onBackStackChanged();
    }

    public abstract static class FragmentLifecycleCallbacks {
        public void onFragmentAttached(FragmentManager fm, Fragment f, Context context) { }
        public void onFragmentCreated(FragmentManager fm, Fragment f, Bundle savedInstanceState) { }
        public void onFragmentViewCreated(FragmentManager fm, Fragment f, View v, Bundle savedInstanceState) { }
        public void onFragmentStarted(FragmentManager fm, Fragment f) { }
        public void onFragmentResumed(FragmentManager fm, Fragment f) { }
        public void onFragmentPaused(FragmentManager fm, Fragment f) { }
        public void onFragmentStopped(FragmentManager fm, Fragment f) { }
        public void onFragmentViewDestroyed(FragmentManager fm, Fragment f) { }
        public void onFragmentDestroyed(FragmentManager fm, Fragment f) { }
        public void onFragmentDetached(FragmentManager fm, Fragment f) { }
    }

    /** What survives recreate(). */
    private static final class Saved {
        final List<Object[]> fragments = new ArrayList<>();
        final List<FragmentTransaction> stack = new ArrayList<>();
        final Map<String, Bundle> results = new HashMap<>();
        String primary;
        int nextIndex;
    }

    final FragmentActivity activity;
    final Fragment parent;
    int state = NONE;
    int nextIndex;
    private final List<Fragment> added = new ArrayList<>();
    private final List<Fragment> active = new ArrayList<>();
    private final List<FragmentTransaction> stack = new ArrayList<>();
    private List<Runnable> pending = new ArrayList<>();
    private final List<OnBackStackChangedListener> stackListeners = new ArrayList<>();
    private final List<FragmentLifecycleCallbacks> callbacks = new ArrayList<>();
    private final List<FragmentOnAttachListener> attachListeners = new ArrayList<>();
    private final Map<String, Bundle> results = new HashMap<>();
    private final Map<String, Object[]> resultListeners = new HashMap<>();
    private Fragment primary;
    private FragmentFactory factory;
    private boolean saved;
    private boolean destroyed;
    private boolean executing;
    private boolean scheduled;
    private boolean moving;
    private boolean moveAgain;
    private final OnBackPressedCallback back = new OnBackPressedCallback(false) {
        @Override public void handleOnBackPressed() { popBackStackImmediate(); }
    };

    FragmentManager(FragmentActivity activity, Fragment parent) {
        this.activity = activity;
        this.parent = parent;
        activity.getOnBackPressedDispatcher().addCallback(back);
    }

    /* ---------- transactions ---------- */

    public FragmentTransaction beginTransaction() { return new FragmentTransaction(this); }

    void enqueue(Runnable r, boolean loss) {
        if (!loss) {
            if (state == NONE) throw new IllegalStateException(destroyed ? "FragmentManager has been destroyed" : "FragmentManager has not been attached to a host.");
            if (isStateSaved()) throw new IllegalStateException("Can not perform this action after onSaveInstanceState");
        } else if (state == NONE) {
            return;
        }
        pending.add(r);
        if (scheduled) return;
        scheduled = true;
        LabRuntime.handler().post(() -> {
            scheduled = false;
            if (state != NONE) executePendingTransactions();
        });
    }

    void runNow(Runnable r, boolean loss) {
        if (executing) throw new IllegalStateException("FragmentManager is already executing transactions");
        if (loss && destroyed) return;
        if (state == NONE) throw new IllegalStateException(destroyed ? "FragmentManager has been destroyed" : "FragmentManager has not been attached to a host.");
        if (!loss && isStateSaved()) throw new IllegalStateException("Can not perform this action after onSaveInstanceState");
        executing = true;
        try {
            r.run();
        } finally {
            executing = false;
        }
        sync();
        update();
    }

    public boolean executePendingTransactions() {
        if (executing) throw new IllegalStateException("FragmentManager is already executing transactions");
        boolean any = false;
        while (!pending.isEmpty() && state != NONE) {
            List<Runnable> now = pending;
            pending = new ArrayList<>();
            executing = true;
            try {
                for (Runnable r : now) r.run();
            } finally {
                executing = false;
            }
            sync();
            any = true;
        }
        update();
        return any;
    }

    private void include(Fragment f) {
        if (added.contains(f)) throw new IllegalStateException("Fragment already added: " + f);
        if (f.manager != null && f.manager != this) throw new IllegalStateException("Fragment " + f + " already attached to a different FragmentManager");
        added.add(f);
        if (!active.contains(f)) active.add(f);
        f.added = true;
        f.removing = false;
        f.detached = false;
        menuChanged(f);
    }

    private void exclude(Fragment f) {
        added.remove(f);
        f.added = false;
        f.removing = true;
        if (primary == f) primary = null;
        menuChanged(f);
    }

    private void menuChanged(Fragment f) {
        if (f.hasMenu && f.menuVisible) activity.invalidateOptionsMenu();
    }

    private void setHidden(Fragment f, boolean on) {
        if (f.hidden == on) return;
        f.hidden = on;
        if (f.view != null) f.view.setVisibility(on ? View.GONE : View.VISIBLE);
        menuChanged(f);
        f.onHiddenChanged(on);
    }

    private void setDetached(Fragment f, boolean on) {
        if (f.detached == on) return;
        f.detached = on;
        if (on) added.remove(f);
        else if (!added.contains(f)) added.add(f);
        f.added = !on;
        menuChanged(f);
    }

    void run(FragmentTransaction t) {
        List<FragmentTransaction.Op> done = new ArrayList<>();
        for (FragmentTransaction.Op op : t.ops) {
            Fragment f = op.f;
            switch (op.cmd) {
                case FragmentTransaction.REPLACE:
                    boolean present = false;
                    for (int i = added.size() - 1; i >= 0; i--) {
                        Fragment old = added.get(i);
                        if (old.containerId != f.containerId) continue;
                        if (old == f) {
                            present = true;
                            continue;
                        }
                        FragmentTransaction.Op out = new FragmentTransaction.Op(FragmentTransaction.REMOVE, old);
                        out.popEnter = op.popEnter;
                        done.add(out);
                        exclude(old);
                    }
                    if (present) break;
                    FragmentTransaction.Op in = new FragmentTransaction.Op(FragmentTransaction.ADD, f);
                    done.add(in);
                    f.enterAnim = op.enter;
                    include(f);
                    break;
                case FragmentTransaction.ADD: f.enterAnim = op.enter; include(f); done.add(op); break;
                case FragmentTransaction.REMOVE: exclude(f); done.add(op); break;
                case FragmentTransaction.HIDE: setHidden(f, true); done.add(op); break;
                case FragmentTransaction.SHOW: setHidden(f, false); done.add(op); break;
                case FragmentTransaction.DETACH: setDetached(f, true); done.add(op); break;
                case FragmentTransaction.ATTACH: setDetached(f, false); done.add(op); break;
                case FragmentTransaction.PRIMARY: op.before = primary; primary = f; done.add(op); break;
                default: op.oldMax = f.max; f.max = op.max; done.add(op); break;
            }
        }
        t.ops = done;
        if (t.stacked) {
            for (FragmentTransaction.Op op : done) if (op.f != null) op.f.nesting++;
            stack.add(t);
            changed = true;
        }
        t.done();
    }

    private boolean changed;

    private void undo(FragmentTransaction t) {
        for (int i = t.ops.size() - 1; i >= 0; i--) {
            FragmentTransaction.Op op = t.ops.get(i);
            Fragment f = op.f;
            if (f != null) f.nesting--;
            switch (op.cmd) {
                case FragmentTransaction.ADD: exclude(f); break;
                case FragmentTransaction.REMOVE: f.enterAnim = op.popEnter; include(f); break;
                case FragmentTransaction.HIDE: setHidden(f, false); break;
                case FragmentTransaction.SHOW: setHidden(f, true); break;
                case FragmentTransaction.DETACH: setDetached(f, false); break;
                case FragmentTransaction.ATTACH: setDetached(f, true); break;
                case FragmentTransaction.PRIMARY: primary = op.before; break;
                default: f.max = op.oldMax; break;
            }
        }
        changed = true;
    }

    private boolean pop(String name, int id, int flags) {
        if (stack.isEmpty()) return false;
        int last = stack.size() - 1;
        int from = last;
        if (name != null || id >= 0) {
            while (from >= 0 && !(name != null ? name.equals(stack.get(from).name) : stack.get(from).index == id)) from--;
            if (from < 0) return false;
            if ((flags & POP_BACK_STACK_INCLUSIVE) != 0) {
                while (from > 0 && (name != null ? name.equals(stack.get(from - 1).name) : stack.get(from - 1).index == id)) from--;
            } else {
                from++;
            }
        } else if ((flags & POP_BACK_STACK_INCLUSIVE) != 0) {
            from = 0;
        }
        for (int i = last; i >= from; i--) undo(stack.remove(i));
        return from <= last;
    }

    public void popBackStack() { enqueue(() -> pop(null, -1, 0), false); }
    public void popBackStack(String name, int flags) { enqueue(() -> pop(name, -1, flags), false); }

    public void popBackStack(int id, int flags) {
        if (id < 0) throw new IllegalArgumentException("Bad id: " + id);
        enqueue(() -> pop(null, id, flags), false);
    }

    public boolean popBackStackImmediate() { return popNow(null, -1, 0); }
    public boolean popBackStackImmediate(String name, int flags) { return popNow(name, -1, flags); }
    public boolean popBackStackImmediate(int id, int flags) { return popNow(null, id, flags); }

    private boolean popNow(String name, int id, int flags) {
        executePendingTransactions();
        if (primary != null && name == null && id < 0 && primary.children != null && primary.children.popBackStackImmediate()) return true;
        boolean[] did = {false};
        runNow(() -> did[0] = pop(name, id, flags), false);
        return did[0];
    }

    private void update() {
        back.setEnabled(!stack.isEmpty() && isPrimary());
        for (Fragment f : active) if (f.children != null) f.children.update();
        if (!changed) return;
        changed = false;
        for (OnBackStackChangedListener l : new ArrayList<>(stackListeners)) l.onBackStackChanged();
    }

    private boolean isPrimary() {
        for (FragmentManager m = this; m.parent != null; m = m.parent.manager) if (m.parent.manager == null || m.parent.manager.primary != m.parent) return false;
        return true;
    }

    /* ---------- states ---------- */

    private int target(Fragment f) {
        if (!f.added && !f.detached) return f.nesting > 0 ? Math.min(state, CREATED) : NONE;
        int t = state;
        if (f.detached || f.waiting && f.container == null) t = Math.min(t, CREATED);
        if (f.max == Lifecycle.State.STARTED) t = Math.min(t, STARTED);
        else if (f.max == Lifecycle.State.CREATED) t = Math.min(t, CREATED);
        else if (f.max == Lifecycle.State.INITIALIZED) t = Math.min(t, ATTACHED);
        // The view of a layout fragment exists before the activity has started.
        return f.inLayout && t == CREATED && f.view != null ? VIEW : t;
    }

    void move(int next) {
        state = next;
        sync();
        if (next == NONE) {
            destroyed = true;
            back.remove();
        }
    }

    private void sync() {
        if (moving) {
            moveAgain = true;
            return;
        }
        moving = true;
        try {
            do {
                moveAgain = false;
                for (Fragment f : new ArrayList<>(added)) step(f, target(f));
                for (Fragment f : new ArrayList<>(active)) if (!added.contains(f)) step(f, target(f));
            } while (moveAgain);
        } finally {
            moving = false;
        }
    }

    private void step(Fragment f, int to) {
        while (f.state < to) {
            switch (f.state) {
                case NONE: f.state = ATTACHED; f.attach(this); each(c -> c.onFragmentAttached(this, f, activity)); break;
                case ATTACHED: f.state = CREATED; f.create(); each(c -> c.onFragmentCreated(this, f, null)); break;
                case CREATED:
                    f.state = VIEW;
                    f.createView();
                    if (f.view != null) each(c -> c.onFragmentViewCreated(this, f, f.view, null));
                    break;
                case VIEW: f.state = STARTED; f.start(); deliverResults(); each(c -> c.onFragmentStarted(this, f)); break;
                default: f.state = RESUMED; f.resume(); each(c -> c.onFragmentResumed(this, f)); break;
            }
            to = Math.min(to, target(f));
        }
        while (f.state > to) {
            switch (f.state) {
                case RESUMED: f.state = STARTED; f.pause(); each(c -> c.onFragmentPaused(this, f)); break;
                case STARTED: f.state = VIEW; f.stop(); each(c -> c.onFragmentStopped(this, f)); break;
                case VIEW: f.state = CREATED; f.destroyView(); each(c -> c.onFragmentViewDestroyed(this, f)); break;
                case CREATED: f.state = ATTACHED; f.destroy(activity.isChangingConfigurations()); each(c -> c.onFragmentDestroyed(this, f)); break;
                default:
                    f.state = NONE;
                    active.remove(f);
                    f.detach();
                    each(c -> c.onFragmentDetached(this, f));
                    break;
            }
        }
    }

    private void each(java.util.function.Consumer<FragmentLifecycleCallbacks> c) {
        for (FragmentLifecycleCallbacks x : new ArrayList<>(callbacks)) c.accept(x);
    }

    void attached(Fragment f) {
        activity.onAttachFragment(f);
        if (parent != null) parent.onAttachFragment(f);
        for (FragmentOnAttachListener l : new ArrayList<>(attachListeners)) l.onAttachFragment(this, f);
    }

    ViewGroup container(Fragment f) {
        View root = parent == null ? null : parent.view;
        View v = parent == null ? activity.findViewById(f.containerId) : root == null ? null : root.findViewById(f.containerId);
        if (v != null && !(v instanceof ViewGroup)) throw new ClassCastException(v.getClass().getName() + " cannot be cast to android.view.ViewGroup");
        return (ViewGroup) v;
    }

    /** Fragments named in a layout file; after recreate() the restored one is used again. */
    void labFromLayout(FragmentContainerView host, String name, String tag, boolean now) {
        Fragment f = host.getId() == View.NO_ID ? null : findFragmentById(host.getId());
        if (f == null && tag != null) f = findFragmentByTag(tag);
        boolean fresh = f == null;
        if (fresh) {
            f = getFragmentFactory().instantiate(activity.getClass().getClassLoader(), name.startsWith(".") ? LabRuntime.packageName + name : name);
            f.tag = tag;
            f.containerId = f.fragmentId = host.getId() == View.NO_ID ? 0 : host.getId();
        }
        f.inLayout = now;
        if (f.view == null) f.container = host;
        if (fresh) {
            Fragment made = f;
            include(made);
        }
        if (state >= CREATED && !moving) step(f, now ? VIEW : target(f));
    }

    /** A page of ViewPager2: the adapter owns the container. */
    public void labPage(ViewGroup box, Fragment f, String tag) {
        f.container = box;
        f.waiting = true;
        if (!added.contains(f)) {
            f.tag = tag;
            f.containerId = f.fragmentId = box.getId();
            include(f);
        }
        sync();
    }

    public void labPageGone(Fragment f) {
        exclude(f);
        sync();
    }

    public void labMax(Fragment f, Lifecycle.State max) {
        if (f.max == max) return;
        f.max = max;
        sync();
    }

    Fragment labFindDeep(int id) {
        Fragment f = findFragmentById(id);
        for (int i = 0; f == null && i < active.size(); i++) if (active.get(i).children != null) f = active.get(i).children.labFindDeep(id);
        return f;
    }

    Fragment labFindWho(String who) {
        for (Fragment f : active) {
            if (f.who.equals(who)) return f;
            Fragment c = f.children == null ? null : f.children.labFindWho(who);
            if (c != null) return c;
        }
        return null;
    }

    /* ---------- saved state ---------- */

    void fresh() {
        saved = false;
        for (Fragment f : active) if (f.children != null) f.children.fresh();
    }

    void saveTo(Bundle out) {
        if (!executing) executePendingTransactions();
        saved = true;
        if (active.isEmpty()) return;
        Saved s = new Saved();
        for (Fragment f : active) {
            Bundle views = f.savedViews;
            if (f.view != null) android.app.Activity.labSaveViews(f.view, views = new Bundle());
            Bundle state = f.state >= CREATED ? f.save() : f.saved;
            if (state != null && f.view == null && f.saved != null) for (Map.Entry<String, Object> e : f.saved.labMap().entrySet()) state.labMap().putIfAbsent(e.getKey(), e.getValue());
            s.fragments.add(new Object[]{f, f.getClass().getName(), state, views, f.nesting, added.contains(f)});
        }
        s.stack.addAll(stack);
        s.primary = primary == null ? null : primary.who;
        s.results.putAll(results);
        s.nextIndex = nextIndex;
        out.labMap().put(KEY, s);
    }

    void restore(Bundle in) {
        Object o = in == null ? null : in.labMap().get(KEY);
        if (!(o instanceof Saved)) return;
        Saved s = (Saved) o;
        Map<String, Fragment> byWho = new HashMap<>();
        for (Object[] x : s.fragments) {
            Fragment old = (Fragment) x[0];
            Fragment f = old.retain && old.retained ? old : getFragmentFactory().instantiate(activity.getClass().getClassLoader(), (String) x[1]);
            byWho.put(old.who, f);
            if (f != old) {
                f.who = old.who;
                f.labArguments(old.getArguments());
                f.saved = (Bundle) x[2];
                f.tag = old.tag;
                f.hidden = old.hidden;
                f.detached = old.detached;
                f.max = old.max;
                f.containerId = old.containerId;
                f.fragmentId = old.fragmentId;
                f.inLayout = old.inLayout;
                f.waiting = old.waiting;
            }
            f.savedViews = (Bundle) x[3];
            f.nesting = (Integer) x[4];
            active.add(f);
            if ((Boolean) x[5]) {
                added.add(f);
                f.added = true;
            }
        }
        for (FragmentTransaction t : s.stack) {
            FragmentTransaction copy = new FragmentTransaction(this);
            copy.stacked = true;
            copy.name = t.name;
            copy.index = t.index;
            for (FragmentTransaction.Op op : t.ops) {
                FragmentTransaction.Op c = new FragmentTransaction.Op(op.cmd, op.f == null ? null : byWho.get(op.f.who));
                c.before = op.before == null ? null : byWho.get(op.before.who);
                c.max = op.max;
                c.oldMax = op.oldMax;
                c.popEnter = op.popEnter;
                copy.ops.add(c);
            }
            stack.add(copy);
        }
        primary = byWho.get(s.primary);
        results.putAll(s.results);
        nextIndex = s.nextIndex;
        update();
    }

    /* ---------- questions ---------- */

    public Fragment findFragmentById(int id) {
        for (int i = added.size() - 1; i >= 0; i--) if (added.get(i).fragmentId == id) return added.get(i);
        for (int i = active.size() - 1; i >= 0; i--) if (active.get(i).fragmentId == id) return active.get(i);
        return null;
    }

    public Fragment findFragmentByTag(String tag) {
        if (tag == null) return null;
        for (int i = added.size() - 1; i >= 0; i--) if (tag.equals(added.get(i).tag)) return added.get(i);
        for (int i = active.size() - 1; i >= 0; i--) if (tag.equals(active.get(i).tag)) return active.get(i);
        return null;
    }

    @SuppressWarnings("unchecked")
    public static <F extends Fragment> F findFragment(View view) {
        for (View v = view; v != null; v = v.getParent() instanceof View ? (View) v.getParent() : null) if (Fragment.labOf(v) != null) return (F) Fragment.labOf(v);
        throw new IllegalStateException("View " + view + " does not have a Fragment set");
    }

    public List<Fragment> getFragments() { return new ArrayList<>(added); }
    public int getBackStackEntryCount() { return stack.size(); }

    public BackStackEntry getBackStackEntryAt(int index) {
        FragmentTransaction t = stack.get(index);
        return new BackStackEntry() {
            @Override public int getId() { return t.index; }
            @Override public String getName() { return t.name; }
        };
    }

    public Fragment getPrimaryNavigationFragment() { return primary; }
    public boolean isStateSaved() { return saved; }
    public boolean isDestroyed() { return destroyed; }
    public FragmentFactory getFragmentFactory() { return factory != null ? factory : parent != null && parent.manager != null ? parent.manager.getFragmentFactory() : (factory = new FragmentFactory()); }
    public void setFragmentFactory(FragmentFactory fragmentFactory) { factory = fragmentFactory; }
    public void addOnBackStackChangedListener(OnBackStackChangedListener listener) { stackListeners.add(listener); }
    public void removeOnBackStackChangedListener(OnBackStackChangedListener listener) { stackListeners.remove(listener); }
    public void addFragmentOnAttachListener(FragmentOnAttachListener listener) { attachListeners.add(listener); }
    public void removeFragmentOnAttachListener(FragmentOnAttachListener listener) { attachListeners.remove(listener); }
    public void registerFragmentLifecycleCallbacks(FragmentLifecycleCallbacks cb, boolean recursive) { callbacks.add(cb); }
    public void unregisterFragmentLifecycleCallbacks(FragmentLifecycleCallbacks cb) { callbacks.remove(cb); }
    public static void enableDebugLogging(boolean enabled) { }

    public Fragment.SavedState saveFragmentInstanceState(Fragment f) {
        if (f.manager != this) throw new IllegalStateException("Fragment " + f + " is not currently in the FragmentManager");
        return new Fragment.SavedState(f.save());
    }

    public void putFragment(Bundle bundle, String key, Fragment fragment) {
        if (fragment.manager != this) throw new IllegalStateException("Fragment " + fragment + " is not currently in the FragmentManager");
        bundle.putString(key, fragment.who);
    }

    public Fragment getFragment(Bundle bundle, String key) {
        String who = bundle.getString(key);
        return who == null ? null : labFindWho(who);
    }

    /* ---------- results between fragments ---------- */

    public final void setFragmentResult(String requestKey, Bundle result) {
        results.put(requestKey, result);
        deliverResults();
    }

    public final void clearFragmentResult(String requestKey) { results.remove(requestKey); }
    public final void clearFragmentResultListener(String requestKey) { resultListeners.remove(requestKey); }

    public final void setFragmentResultListener(String requestKey, LifecycleOwner lifecycleOwner, FragmentResultListener listener) {
        if (lifecycleOwner.getLifecycle().getCurrentState() == Lifecycle.State.DESTROYED) return;
        Object[] entry = {lifecycleOwner, listener};
        resultListeners.put(requestKey, entry);
        lifecycleOwner.getLifecycle().addObserver((LifecycleEventObserver) (source, event) -> {
            if (resultListeners.get(requestKey) != entry) return;
            if (event == Lifecycle.Event.ON_START) deliverResults();
            if (event == Lifecycle.Event.ON_DESTROY) resultListeners.remove(requestKey);
        });
    }

    private void deliverResults() {
        for (String key : new ArrayList<>(results.keySet())) {
            Object[] l = resultListeners.get(key);
            if (l == null || !((LifecycleOwner) l[0]).getLifecycle().getCurrentState().isAtLeast(Lifecycle.State.STARTED)) continue;
            ((FragmentResultListener) l[1]).onFragmentResult(key, results.remove(key));
        }
    }

    /* ---------- menus ---------- */

    boolean createMenu(Menu menu, MenuInflater inflater) {
        boolean any = false;
        for (Fragment f : new ArrayList<>(added)) {
            if (f.isHidden() || f.state < CREATED) continue;
            if (f.hasMenu && f.menuVisible) {
                f.onCreateOptionsMenu(menu, inflater);
                f.onPrepareOptionsMenu(menu);
                any = true;
            }
            if (f.children != null) any |= f.children.createMenu(menu, inflater);
        }
        return any;
    }

    boolean menuItem(MenuItem item) {
        for (Fragment f : new ArrayList<>(added)) {
            if (f.isHidden()) continue;
            if (f.hasMenu && f.menuVisible && f.onOptionsItemSelected(item)) return true;
            if (f.children != null && f.children.menuItem(item)) return true;
        }
        return false;
    }

    boolean contextItem(MenuItem item) {
        for (Fragment f : new ArrayList<>(added)) {
            if (f.isHidden()) continue;
            if (f.onContextItemSelected(item) || f.children != null && f.children.contextItem(item)) return true;
        }
        return false;
    }
}
