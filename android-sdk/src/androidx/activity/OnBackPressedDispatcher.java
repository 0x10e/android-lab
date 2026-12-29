package androidx.activity;

import androidx.lifecycle.LifecycleOwner;

import java.util.ArrayList;
import java.util.List;

public final class OnBackPressedDispatcher {
    private final List<OnBackPressedCallback> callbacks = new ArrayList<>();
    private final Runnable fallback;

    public OnBackPressedDispatcher(Runnable fallbackOnBackPressed) {
        fallback = fallbackOnBackPressed;
    }

    public void addCallback(OnBackPressedCallback callback) {
        callbacks.add(callback);
        callback.onRemove(() -> callbacks.remove(callback));
    }

    public void addCallback(LifecycleOwner owner, OnBackPressedCallback callback) { addCallback(callback); }

    public boolean hasEnabledCallbacks() {
        for (OnBackPressedCallback c : callbacks) if (c.isEnabled()) return true;
        return false;
    }

    public void onBackPressed() {
        for (int i = callbacks.size() - 1; i >= 0; i--) {
            if (!callbacks.get(i).isEnabled()) continue;
            callbacks.get(i).handleOnBackPressed();
            return;
        }
        fallback.run();
    }
}
