package androidx.lifecycle;

import java.io.Closeable;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

public abstract class ViewModel {
    private final List<Closeable> closeables = new ArrayList<>();

    public ViewModel() {
    }

    public void addCloseable(Closeable closeable) { closeables.add(closeable); }
    protected void onCleared() { }

    final void labClear() {
        for (Closeable c : closeables) {
            try {
                c.close();
            } catch (IOException e) {
                throw new RuntimeException(e);
            }
        }
        onCleared();
    }
}
