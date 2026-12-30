package androidx.lifecycle;

import com.lab.LabRuntime;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;

public abstract class LiveData<T> {
    private static final Object NOT_SET = new Object();

    private class Entry {
        final Observer<? super T> observer;
        boolean active;
        int seen = -1;

        Entry(Observer<? super T> observer) {
            this.observer = observer;
        }

        boolean shouldBeActive() { return true; }
        boolean isAttachedTo(LifecycleOwner owner) { return false; }
        void detach() { }

        final void changed(boolean on) {
            if (on == active) return;
            active = on;
            count(on ? 1 : -1);
            if (on) dispatch(this);
        }
    }

    private final class Bound extends Entry implements LifecycleEventObserver {
        final LifecycleOwner owner;

        Bound(LifecycleOwner owner, Observer<? super T> observer) {
            super(observer);
            this.owner = owner;
        }

        @Override boolean shouldBeActive() { return owner.getLifecycle().getCurrentState().isAtLeast(Lifecycle.State.STARTED); }
        @Override boolean isAttachedTo(LifecycleOwner o) { return owner == o; }
        @Override void detach() { owner.getLifecycle().removeObserver(this); }

        @Override
        public void onStateChanged(LifecycleOwner source, Lifecycle.Event event) {
            if (owner.getLifecycle().getCurrentState() == Lifecycle.State.DESTROYED) removeObserver(observer);
            else changed(shouldBeActive());
        }
    }

    private final Map<Observer<? super T>, Entry> observers = new LinkedHashMap<>();
    private final Object lock = new Object();
    private volatile Object data = NOT_SET;
    private Object pending = NOT_SET;
    private int version = -1;
    private int activeCount;
    private boolean dispatching;
    private boolean again;

    public LiveData() {
    }

    public LiveData(T value) {
        data = value;
        version = 0;
    }

    private static void main(String method) {
        if (LabRuntime.active && Thread.currentThread() != LabRuntime.uiThread) throw new IllegalStateException("Cannot invoke " + method + " on a background thread");
    }

    private void count(int by) {
        int before = activeCount;
        activeCount += by;
        if (before == 0 && activeCount > 0) onActive();
        else if (before > 0 && activeCount == 0) onInactive();
    }

    @SuppressWarnings("unchecked")
    private void dispatch(Entry e) {
        if (!e.active) return;
        if (!e.shouldBeActive()) {
            e.changed(false);
            return;
        }
        if (e.seen >= version) return;
        e.seen = version;
        e.observer.onChanged((T) data);
    }

    private void dispatchAll() {
        if (dispatching) {
            again = true;
            return;
        }
        dispatching = true;
        try {
            do {
                again = false;
                for (Entry e : new ArrayList<>(observers.values())) {
                    dispatch(e);
                    if (again) break;
                }
            } while (again);
        } finally {
            dispatching = false;
        }
    }

    public void observe(LifecycleOwner owner, Observer<? super T> observer) {
        main("observe");
        if (owner.getLifecycle().getCurrentState() == Lifecycle.State.DESTROYED) return;
        Entry old = observers.get(observer);
        if (old != null) {
            if (!old.isAttachedTo(owner)) throw new IllegalArgumentException("Cannot add the same observer with different lifecycles");
            return;
        }
        Bound b = new Bound(owner, observer);
        observers.put(observer, b);
        owner.getLifecycle().addObserver(b);
    }

    public void observeForever(Observer<? super T> observer) {
        main("observeForever");
        if (observers.containsKey(observer)) return;
        Entry e = new Entry(observer);
        observers.put(observer, e);
        e.changed(true);
    }

    public void removeObserver(Observer<? super T> observer) {
        main("removeObserver");
        Entry e = observers.remove(observer);
        if (e == null) return;
        e.detach();
        e.changed(false);
    }

    public void removeObservers(LifecycleOwner owner) {
        main("removeObservers");
        for (Entry e : new ArrayList<>(observers.values())) if (e.isAttachedTo(owner)) removeObserver(e.observer);
    }

    protected void postValue(T value) {
        synchronized (lock) {
            boolean waiting = pending != NOT_SET;
            pending = value;
            if (waiting) return;
        }
        LabRuntime.handler().post(this::deliver);
    }

    @SuppressWarnings("unchecked")
    private void deliver() {
        Object next;
        synchronized (lock) {
            next = pending;
            pending = NOT_SET;
        }
        setValue((T) next);
    }

    protected void setValue(T value) {
        main("setValue");
        version++;
        data = value;
        dispatchAll();
    }

    @SuppressWarnings("unchecked")
    public T getValue() { return data == NOT_SET ? null : (T) data; }
    public boolean isInitialized() { return data != NOT_SET; }
    public boolean hasObservers() { return !observers.isEmpty(); }
    public boolean hasActiveObservers() { return activeCount > 0; }
    protected void onActive() { }
    protected void onInactive() { }
}
