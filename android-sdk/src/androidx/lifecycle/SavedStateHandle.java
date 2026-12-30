package androidx.lifecycle;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

public final class SavedStateHandle {
    private final Map<String, Object> values = new LinkedHashMap<>();
    private final Map<String, MutableLiveData<Object>> live = new HashMap<>();

    public SavedStateHandle() {
    }

    public SavedStateHandle(Map<String, ?> initialState) {
        values.putAll(initialState);
    }

    public boolean contains(String key) { return values.containsKey(key); }
    public Set<String> keys() { return values.keySet(); }
    @SuppressWarnings("unchecked") public <T> T get(String key) { return (T) values.get(key); }

    public <T> void set(String key, T value) {
        values.put(key, value);
        if (live.containsKey(key)) live.get(key).setValue(value);
    }

    @SuppressWarnings("unchecked")
    public <T> T remove(String key) {
        live.remove(key);
        return (T) values.remove(key);
    }

    public <T> MutableLiveData<T> getLiveData(String key) { return data(key); }

    public <T> MutableLiveData<T> getLiveData(String key, T initialValue) {
        if (!values.containsKey(key)) values.put(key, initialValue);
        return data(key);
    }

    @SuppressWarnings("unchecked")
    private <T> MutableLiveData<T> data(String key) {
        MutableLiveData<Object> d = live.get(key);
        if (d == null) {
            d = new MutableLiveData<Object>() {
                @Override
                public void setValue(Object v) {
                    values.put(key, v);
                    super.setValue(v);
                }
            };
            if (values.containsKey(key)) d.setValue(values.get(key));
            live.put(key, d);
        }
        return (MutableLiveData<T>) (MutableLiveData<?>) d;
    }
}
