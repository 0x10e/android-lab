package androidx.lifecycle;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.Map;

public class ViewModelStore {
    private final Map<String, ViewModel> map = new HashMap<>();

    public final void put(String key, ViewModel viewModel) {
        ViewModel old = map.put(key, viewModel);
        if (old != null) old.labClear();
    }

    public final ViewModel get(String key) { return map.get(key); }

    public final void clear() {
        for (ViewModel vm : new ArrayList<>(map.values())) vm.labClear();
        map.clear();
    }
}
