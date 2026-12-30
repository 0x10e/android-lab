package androidx.core.util;

public final class Pools {
    public interface Pool<T> {
        T acquire();
        boolean release(T instance);
    }

    private Pools() {}

    public static class SimplePool<T> implements Pool<T> {
        private final Object[] pool;
        private int size;

        public SimplePool(int maxPoolSize) {
            if (maxPoolSize <= 0) throw new IllegalArgumentException("The max pool size must be > 0");
            pool = new Object[maxPoolSize];
        }

        @Override
        @SuppressWarnings("unchecked")
        public T acquire() {
            if (size == 0) return null;
            T last = (T) pool[--size];
            pool[size] = null;
            return last;
        }

        @Override
        public boolean release(T instance) {
            for (int i = 0; i < size; i++) if (pool[i] == instance) throw new IllegalStateException("Already in the pool!");
            if (size == pool.length) return false;
            pool[size++] = instance;
            return true;
        }
    }

    public static class SynchronizedPool<T> extends SimplePool<T> {
        public SynchronizedPool(int maxPoolSize) { super(maxPoolSize); }
        @Override public synchronized T acquire() { return super.acquire(); }
        @Override public synchronized boolean release(T instance) { return super.release(instance); }
    }
}
