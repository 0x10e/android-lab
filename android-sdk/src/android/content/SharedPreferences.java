package android.content;

import android.os.Bundle;
import com.lab.LabRuntime;

import java.util.ArrayList;
import java.util.IdentityHashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

public interface SharedPreferences {
    String getString(String key, String defValue);
    Set<String> getStringSet(String key, Set<String> defValues);
    int getInt(String key, int defValue);
    boolean getBoolean(String key, boolean defValue);
    float getFloat(String key, float defValue);
    long getLong(String key, long defValue);
    boolean contains(String key);
    Map<String, ?> getAll();
    Editor edit();
    void registerOnSharedPreferenceChangeListener(OnSharedPreferenceChangeListener listener);
    void unregisterOnSharedPreferenceChangeListener(OnSharedPreferenceChangeListener listener);

    interface OnSharedPreferenceChangeListener {
        void onSharedPreferenceChanged(SharedPreferences sharedPreferences, String key);
    }

    interface Editor {
        Editor putString(String key, String value);
        Editor putStringSet(String key, Set<String> values);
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
        private static final Map<Map<String, Object>, Set<OnSharedPreferenceChangeListener>> LISTENERS = new IdentityHashMap<>();
        private final Map<String, Object> store;

        public InMemory(Map<String, Object> backingMap) {
            this.store = backingMap != null ? backingMap : new LinkedHashMap<>();
        }

        private Object value(String key) {
            synchronized (store) {
                return store.get(key);
            }
        }

        /** A wrong type throws ClassCastException like Android; LabRunner stores everything as text. */
        private <T> T typed(String key, Class<T> type, T def) {
            Object v = value(key);
            if (v == null) return def;
            if (LabRuntime.active || type.isInstance(v)) return type.cast(v);
            Bundle b = new Bundle();
            b.labMap().put(key, v);
            Object o = type == Integer.class ? (Object) b.getInt(key, (Integer) def) : type == Long.class ? (Object) b.getLong(key, (Long) def)
                : type == Float.class ? (Object) b.getFloat(key, (Float) def) : type == Boolean.class ? (Object) b.getBoolean(key, (Boolean) def) : String.valueOf(v);
            return type.cast(o);
        }

        @Override public String getString(String key, String defValue) { return typed(key, String.class, defValue); }
        @Override public int getInt(String key, int defValue) { return typed(key, Integer.class, defValue); }
        @Override public boolean getBoolean(String key, boolean defValue) { return typed(key, Boolean.class, defValue); }
        @Override public float getFloat(String key, float defValue) { return typed(key, Float.class, defValue); }
        @Override public long getLong(String key, long defValue) { return typed(key, Long.class, defValue); }

        @Override
        @SuppressWarnings("unchecked")
        public Set<String> getStringSet(String key, Set<String> defValues) {
            Object v = value(key);
            return v == null ? defValues : new LinkedHashSet<>((Set<String>) v);
        }

        @Override
        public boolean contains(String key) {
            return value(key) != null;
        }

        @Override
        public Map<String, ?> getAll() {
            synchronized (store) {
                return new LinkedHashMap<>(store);
            }
        }

        @Override
        public void registerOnSharedPreferenceChangeListener(OnSharedPreferenceChangeListener l) {
            synchronized (LISTENERS) {
                LISTENERS.computeIfAbsent(store, k -> new LinkedHashSet<>()).add(l);
            }
        }

        @Override
        public void unregisterOnSharedPreferenceChangeListener(OnSharedPreferenceChangeListener l) {
            synchronized (LISTENERS) {
                if (LISTENERS.containsKey(store)) LISTENERS.get(store).remove(l);
            }
        }

        private void write(boolean clear, Map<String, Object> changes) {
            List<String> changed = new ArrayList<>();
            synchronized (store) {
                if (clear) store.clear();
                for (Map.Entry<String, Object> e : changes.entrySet()) {
                    Object old = e.getValue() == null ? store.remove(e.getKey()) : store.put(e.getKey(), e.getValue());
                    if (!Objects.equals(old, e.getValue())) changed.add(e.getKey());
                }
            }
            LabRuntime.prefsChanged();
            Set<OnSharedPreferenceChangeListener> ls;
            synchronized (LISTENERS) {
                ls = new LinkedHashSet<>(LISTENERS.getOrDefault(store, new LinkedHashSet<>()));
            }
            for (OnSharedPreferenceChangeListener l : ls) for (String k : changed) LabRuntime.handler().post(() -> l.onSharedPreferenceChanged(this, k));
        }

        @Override
        public Editor edit() {
            return new Editor() {
                /** null marks a removal. */
                private final Map<String, Object> changes = new LinkedHashMap<>();
                private boolean clear;

                private Editor put(String key, Object value) { changes.put(key, value); return this; }
                @Override public Editor putString(String key, String value) { return put(key, value); }
                @Override public Editor putStringSet(String key, Set<String> v) { return put(key, v == null ? null : new LinkedHashSet<>(v)); }
                @Override public Editor putInt(String key, int value) { return put(key, value); }
                @Override public Editor putBoolean(String key, boolean value) { return put(key, value); }
                @Override public Editor putFloat(String key, float value) { return put(key, value); }
                @Override public Editor putLong(String key, long value) { return put(key, value); }
                @Override public Editor remove(String key) { return put(key, null); }
                @Override public Editor clear() { clear = true; return this; }

                @Override
                public boolean commit() {
                    write(clear, changes);
                    clear = false;
                    changes.clear();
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
