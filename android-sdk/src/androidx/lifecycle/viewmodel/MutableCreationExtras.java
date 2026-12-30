package androidx.lifecycle.viewmodel;

public final class MutableCreationExtras extends CreationExtras {
    public <T> void set(Key<T> key, T value) { map.put(key, value); }
}
