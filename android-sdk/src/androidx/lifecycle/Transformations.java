package androidx.lifecycle;

import androidx.arch.core.util.Function;

import java.util.Objects;

public final class Transformations {
    private Transformations() {
    }

    public static <X, Y> LiveData<Y> map(LiveData<X> source, Function<X, Y> mapFunction) {
        MediatorLiveData<Y> result = new MediatorLiveData<>();
        result.addSource(source, x -> result.setValue(mapFunction.apply(x)));
        return result;
    }

    public static <X, Y> LiveData<Y> switchMap(LiveData<X> source, Function<X, LiveData<Y>> switchMapFunction) {
        MediatorLiveData<Y> result = new MediatorLiveData<>();
        result.addSource(source, new Observer<X>() {
            private LiveData<Y> current;

            @Override
            public void onChanged(X x) {
                LiveData<Y> next = switchMapFunction.apply(x);
                if (next == current) return;
                if (current != null) result.removeSource(current);
                current = next;
                if (next != null) result.addSource(next, result::setValue);
            }
        });
        return result;
    }

    public static <X> LiveData<X> distinctUntilChanged(LiveData<X> source) {
        MediatorLiveData<X> result = new MediatorLiveData<>();
        boolean[] first = {true};
        result.addSource(source, x -> {
            if (!first[0] && Objects.equals(result.getValue(), x)) return;
            first[0] = false;
            result.setValue(x);
        });
        return result;
    }
}
