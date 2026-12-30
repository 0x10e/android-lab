package androidx.activity;

import androidx.lifecycle.Lifecycle;
import androidx.lifecycle.LifecycleEventObserver;
import androidx.lifecycle.LifecycleOwner;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public final class OnBackPressedDispatcher {
    private final List<OnBackPressedCallback> callbacks = new ArrayList<>();
    private final Map<OnBackPressedCallback, LifecycleOwner> owners = new HashMap<>();
    private final Runnable fallback;

    public OnBackPressedDispatcher(Runnable fallbackOnBackPressed) {
        fallback = fallbackOnBackPressed;
    }

    public void addCallback(OnBackPressedCallback callback) {
        callbacks.add(callback);
        callback.onRemove(() -> {
            callbacks.remove(callback);
            owners.remove(callback);
        });
    }

    /** The callback works while its owner is started and is dropped with it. */
    public void addCallback(LifecycleOwner owner, OnBackPressedCallback callback) {
        if (owner.getLifecycle().getCurrentState() == Lifecycle.State.DESTROYED) return;
        addCallback(callback);
        owners.put(callback, owner);
        owner.getLifecycle().addObserver((LifecycleEventObserver) (source, event) -> {
            if (event == Lifecycle.Event.ON_DESTROY) callback.remove();
        });
    }

    private boolean ready(OnBackPressedCallback c) {
        LifecycleOwner owner = owners.get(c);
        return c.isEnabled() && (owner == null || owner.getLifecycle().getCurrentState().isAtLeast(Lifecycle.State.STARTED));
    }

    public boolean hasEnabledCallbacks() {
        for (OnBackPressedCallback c : callbacks) if (ready(c)) return true;
        return false;
    }

    public void onBackPressed() {
        for (int i = callbacks.size() - 1; i >= 0; i--) {
            if (!ready(callbacks.get(i))) continue;
            callbacks.get(i).handleOnBackPressed();
            return;
        }
        fallback.run();
    }
}
