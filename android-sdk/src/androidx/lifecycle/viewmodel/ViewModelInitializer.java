package androidx.lifecycle.viewmodel;

import androidx.lifecycle.ViewModel;

import androidx.arch.core.util.Function;

public final class ViewModelInitializer<T extends ViewModel> {
    public final Class<T> clazz;
    public final Function<CreationExtras, T> initializer;

    public ViewModelInitializer(Class<T> clazz, Function<CreationExtras, T> initializer) {
        this.clazz = clazz;
        this.initializer = initializer;
    }
}
