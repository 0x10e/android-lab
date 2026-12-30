package androidx.lifecycle;

import com.lab.LabRuntime;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Brings every observer to the state of its owner, one event at a time. */
public class LifecycleRegistry extends Lifecycle {
    private static final class Entry {
        State state;

        Entry(State state) {
            this.state = state;
        }
    }

    private final LifecycleOwner owner;
    private final Map<LifecycleObserver, Entry> observers = new LinkedHashMap<>();
    private State state = State.INITIALIZED;
    private boolean syncing;

    public LifecycleRegistry(LifecycleOwner provider) {
        owner = provider;
    }

    @Override public State getCurrentState() { return state; }
    public int getObserverCount() { return observers.size(); }
    public void markState(State state) { setCurrentState(state); }
    public void handleLifecycleEvent(Event event) { setCurrentState(event.getTargetState()); }

    public void setCurrentState(State next) {
        if (state == next) return;
        state = next;
        sync();
    }

    @Override
    public void addObserver(LifecycleObserver observer) {
        if (observer == null) throw new NullPointerException("observer");
        if (LabRuntime.active && Thread.currentThread() != LabRuntime.uiThread) throw new IllegalStateException("Method addObserver must be called on the main thread");
        if (observers.containsKey(observer)) return;
        observers.put(observer, new Entry(state == State.DESTROYED ? State.DESTROYED : State.INITIALIZED));
        sync();
    }

    @Override
    public void removeObserver(LifecycleObserver observer) {
        observers.remove(observer);
    }

    private void sync() {
        if (syncing) return;
        syncing = true;
        try {
            for (boolean again = true; again; ) {
                again = false;
                List<LifecycleObserver> down = new ArrayList<>(observers.keySet());
                for (int i = down.size() - 1; i >= 0; i--) again |= step(down.get(i), true);
                for (LifecycleObserver o : new ArrayList<>(observers.keySet())) again |= step(o, false);
            }
        } finally {
            syncing = false;
        }
    }

    private boolean step(LifecycleObserver o, boolean down) {
        boolean moved = false;
        Entry e;
        while ((e = observers.get(o)) != null && (down ? e.state.compareTo(state) > 0 : e.state.compareTo(state) < 0)) {
            Event event = down ? Event.downFrom(e.state) : Event.upFrom(e.state);
            if (event == null) break;
            e.state = event.getTargetState();
            moved = true;
            send(o, event);
        }
        return moved;
    }

    private void send(LifecycleObserver o, Event event) {
        if (o instanceof DefaultLifecycleObserver) {
            DefaultLifecycleObserver d = (DefaultLifecycleObserver) o;
            switch (event) {
                case ON_CREATE: d.onCreate(owner); break;
                case ON_START: d.onStart(owner); break;
                case ON_RESUME: d.onResume(owner); break;
                case ON_PAUSE: d.onPause(owner); break;
                case ON_STOP: d.onStop(owner); break;
                default: d.onDestroy(owner); break;
            }
        }
        if (o instanceof LifecycleEventObserver) ((LifecycleEventObserver) o).onStateChanged(owner, event);
        for (Class<?> c = o.getClass(); c != null && c != Object.class; c = c.getSuperclass()) {
            for (Method m : c.getDeclaredMethods()) {
                @SuppressWarnings("deprecation") OnLifecycleEvent a = m.getAnnotation(OnLifecycleEvent.class);
                if (a == null || (a.value() != event && a.value() != Event.ON_ANY)) continue;
                Object[] args = {owner, event};
                try {
                    m.setAccessible(true);
                    m.invoke(o, java.util.Arrays.copyOf(args, m.getParameterCount()));
                } catch (InvocationTargetException x) {
                    throw new RuntimeException("Failed to call observer method", x.getCause());
                } catch (IllegalAccessException x) {
                    throw new RuntimeException(x);
                }
            }
        }
    }
}
