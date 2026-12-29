package android.content;

import java.util.LinkedHashMap;
import java.util.Map;

public interface SharedPreferences {
    String getString(String key, String defValue);
    int getInt(String key, int defValue);
    boolean getBoolean(String key, boolean defValue);
    float getFloat(String key, float defValue);
    long getLong(String key, long defValue);
    boolean contains(String key);
    Map<String, ?> getAll();
    Editor edit();

    interface Editor {
        Editor putString(String key, String value);
        Editor putInt(String key, int value);
        Editor putBoolean(String key, boolean value);
        Editor putFloat(String key, float value);
        Editor putLong(String key, long value);
        Editor remove(String key);
        Editor clear();
        boolean commit();
        void apply();
    }

    class InMemory implements SharedPreferences {
        private final Map<String, Object> store;

        public InMemory(Map<String, Object> backingMap) {
            this.store = backingMap != null ? backingMap : new LinkedHashMap<>();
        }

        @Override
        public String getString(String key, String defValue) {
            Object v = store.get(key);
            return v == null ? defValue : String.valueOf(v);
        }

        @Override
        public int getInt(String key, int defValue) {
            Object v = store.get(key);
            if (v instanceof Number) return ((Number) v).intValue();
            if (v instanceof String) {
                try { return Integer.parseInt((String) v); } catch (Exception ignored) {}
            }
            return defValue;
        }

        @Override
        public boolean getBoolean(String key, boolean defValue) {
            Object v = store.get(key);
            if (v instanceof Boolean) return (Boolean) v;
            if (v instanceof String) return Boolean.parseBoolean((String) v);
            return defValue;
        }

        @Override
        public float getFloat(String key, float defValue) {
            Object v = store.get(key);
            if (v instanceof Number) return ((Number) v).floatValue();
            if (v instanceof String) {
                try { return Float.parseFloat((String) v); } catch (Exception ignored) {}
            }
            return defValue;
        }

        @Override
        public long getLong(String key, long defValue) {
            Object v = store.get(key);
            if (v instanceof Number) return ((Number) v).longValue();
            if (v instanceof String) {
                try { return Long.parseLong((String) v); } catch (Exception ignored) {}
            }
            return defValue;
        }

        @Override
        public boolean contains(String key) {
            return store.containsKey(key);
        }

        @Override
        public Map<String, ?> getAll() {
            return new LinkedHashMap<>(store);
        }

        @Override
        public Editor edit() {
            return new Editor() {
                private final Map<String, Object> pending = new LinkedHashMap<>();
                private final java.util.Set<String> removed = new java.util.HashSet<>();
                private boolean clearAll = false;

                @Override public Editor putString(String key, String value) { pending.put(key, value); removed.remove(key); return this; }
                @Override public Editor putInt(String key, int value) { pending.put(key, value); removed.remove(key); return this; }
                @Override public Editor putBoolean(String key, boolean value) { pending.put(key, value); removed.remove(key); return this; }
                @Override public Editor putFloat(String key, float value) { pending.put(key, value); removed.remove(key); return this; }
                @Override public Editor putLong(String key, long value) { pending.put(key, value); removed.remove(key); return this; }
                @Override public Editor remove(String key) { removed.add(key); pending.remove(key); return this; }
                @Override public Editor clear() { clearAll = true; pending.clear(); removed.clear(); return this; }

                @Override
                public boolean commit() {
                    if (clearAll) store.clear();
                    for (String k : removed) store.remove(k);
                    store.putAll(pending);
                    return true;
                }

                @Override
                public void apply() {
                    commit();
                }
            };
        }
    }
}
