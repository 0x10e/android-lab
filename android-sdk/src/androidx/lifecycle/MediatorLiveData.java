package androidx.lifecycle;

import java.util.LinkedHashMap;
import java.util.Map;

public class MediatorLiveData<T> extends MutableLiveData<T> {
    private final Map<LiveData<?>, Observer<Object>> sources = new LinkedHashMap<>();

    public MediatorLiveData() {
    }

    public MediatorLiveData(T value) {
        super(value);
    }

    @SuppressWarnings("unchecked")
    public <S> void addSource(LiveData<S> source, Observer<? super S> onChanged) {
        if (source == null) throw new NullPointerException("source cannot be null");
        if (sources.containsKey(source)) throw new IllegalArgumentException("This source was already added with the different observer");
        Observer<Object> o = v -> onChanged.onChanged((S) v);
        sources.put(source, o);
        if (hasActiveObservers()) ((LiveData<Object>) source).observeForever(o);
    }

    @SuppressWarnings("unchecked")
    public <S> void removeSource(LiveData<S> source) {
        Observer<Object> o = sources.remove(source);
        if (o != null) ((LiveData<Object>) source).removeObserver(o);
    }

    @SuppressWarnings("unchecked")
    @Override
    protected void onActive() {
        for (Map.Entry<LiveData<?>, Observer<Object>> e : new LinkedHashMap<>(sources).entrySet()) ((LiveData<Object>) e.getKey()).observeForever(e.getValue());
    }

    @SuppressWarnings("unchecked")
    @Override
    protected void onInactive() {
        for (Map.Entry<LiveData<?>, Observer<Object>> e : new LinkedHashMap<>(sources).entrySet()) ((LiveData<Object>) e.getKey()).removeObserver(e.getValue());
    }
}
