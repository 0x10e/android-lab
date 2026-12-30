package android.util;

import java.util.LinkedHashMap;
import java.util.Map;

/** Keeps the entries that were used last. */
public class LruCache<K, V> {
    private final LinkedHashMap<K, V> map = new LinkedHashMap<>(0, 0.75f, true);
    private int size, maxSize, puts, creates, evictions, hits, misses;

    public LruCache(int maxSize) {
        if (maxSize <= 0) throw new IllegalArgumentException("maxSize <= 0");
        this.maxSize = maxSize;
    }

    public void resize(int maxSize) {
        if (maxSize <= 0) throw new IllegalArgumentException("maxSize <= 0");
        synchronized (this) { this.maxSize = maxSize; }
        trimToSize(maxSize);
    }

    public final V get(K key) {
        if (key == null) throw new NullPointerException("key == null");
        synchronized (this) {
            V v = map.get(key);
            if (v != null) { hits++; return v; }
            misses++;
        }
        V made = create(key);
        if (made == null) return null;
        synchronized (this) {
            creates++;
            V old = map.put(key, made);
            if (old != null) { map.put(key, old); return old; }
            size += safeSizeOf(key, made);
        }
        trimToSize(maxSize);
        return made;
    }

    public final V put(K key, V value) {
        if (key == null || value == null) throw new NullPointerException("key == null || value == null");
        V old;
        synchronized (this) {
            puts++;
            size += safeSizeOf(key, value);
            old = map.put(key, value);
            if (old != null) size -= safeSizeOf(key, old);
        }
        if (old != null) entryRemoved(false, key, old, value);
        trimToSize(maxSize);
        return old;
    }

    public void trimToSize(int max) {
        while (true) {
            Map.Entry<K, V> e;
            synchronized (this) {
                if (size <= max || map.isEmpty()) return;
                e = map.entrySet().iterator().next();
                map.remove(e.getKey());
                size -= safeSizeOf(e.getKey(), e.getValue());
                evictions++;
            }
            entryRemoved(true, e.getKey(), e.getValue(), null);
        }
    }

    public final V remove(K key) {
        V old;
        synchronized (this) {
            old = map.remove(key);
            if (old != null) size -= safeSizeOf(key, old);
        }
        if (old != null) entryRemoved(false, key, old, null);
        return old;
    }

    protected void entryRemoved(boolean evicted, K key, V oldValue, V newValue) { }
    protected V create(K key) { return null; }

    private int safeSizeOf(K key, V value) {
        int n = sizeOf(key, value);
        if (n < 0) throw new IllegalStateException("Negative size: " + key + "=" + value);
        return n;
    }

    protected int sizeOf(K key, V value) { return 1; }
    public final void evictAll() { trimToSize(-1); }
    public synchronized final int size() { return size; }
    public synchronized final int maxSize() { return maxSize; }
    public synchronized final int hitCount() { return hits; }
    public synchronized final int missCount() { return misses; }
    public synchronized final int createCount() { return creates; }
    public synchronized final int putCount() { return puts; }
    public synchronized final int evictionCount() { return evictions; }
    public synchronized final Map<K, V> snapshot() { return new LinkedHashMap<>(map); }
}
