package androidx.lifecycle.viewmodel;

import java.util.HashMap;
import java.util.Map;

public abstract class CreationExtras {
    protected final Map<Key<?>, Object> map = new HashMap<>();

    public interface Key<T> {
    }

    public static final class Empty extends CreationExtras {
        public static final Empty INSTANCE = new Empty();
    }

    @SuppressWarnings("unchecked")
    public <T> T get(Key<T> key) { return (T) map.get(key); }
}
