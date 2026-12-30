package androidx.lifecycle;

import android.app.Application;
import androidx.lifecycle.viewmodel.CreationExtras;
import androidx.lifecycle.viewmodel.MutableCreationExtras;
import androidx.lifecycle.viewmodel.ViewModelInitializer;
import com.lab.LabRuntime;

import java.lang.reflect.InvocationTargetException;

public class ViewModelProvider {
    public interface Factory {
        default <T extends ViewModel> T create(Class<T> modelClass) {
            throw new UnsupportedOperationException("Factory.create(String) is unsupported.  This Factory requires `CreationExtras` to be passed into `create` method.");
        }

        default <T extends ViewModel> T create(Class<T> modelClass, CreationExtras extras) { return create(modelClass); }

        static Factory from(ViewModelInitializer<?>... initializers) {
            return new Factory() {
                @Override
                public <T extends ViewModel> T create(Class<T> modelClass, CreationExtras extras) {
                    for (ViewModelInitializer<?> i : initializers) if (i.clazz == modelClass) return modelClass.cast(i.initializer.apply(extras));
                    throw new IllegalArgumentException("No initializer set for given class " + modelClass.getName());
                }
            };
        }
    }

    private static <T extends ViewModel> T make(Class<T> c, Class<?>[] types, Object... args) {
        try {
            return c.getConstructor(types).newInstance(args);
        } catch (InvocationTargetException e) {
            throw new RuntimeException("Cannot create an instance of " + c, e.getCause());
        } catch (ReflectiveOperationException e) {
            throw new RuntimeException("Cannot create an instance of " + c, e);
        }
    }

    public static class NewInstanceFactory implements Factory {
        @Override public <T extends ViewModel> T create(Class<T> modelClass) { return make(modelClass, new Class<?>[0]); }
    }

    /** Also hands out the Application and a SavedStateHandle when a constructor asks for them. */
    public static class AndroidViewModelFactory extends NewInstanceFactory {
        public static final CreationExtras.Key<Application> APPLICATION_KEY = new CreationExtras.Key<Application>() { };
        private static AndroidViewModelFactory instance;
        private final Application application;

        public AndroidViewModelFactory() {
            this(LabRuntime.application());
        }

        public AndroidViewModelFactory(Application application) {
            this.application = application;
        }

        public static AndroidViewModelFactory getInstance(Application application) {
            if (instance == null) instance = new AndroidViewModelFactory(application);
            return instance;
        }

        @Override
        public <T extends ViewModel> T create(Class<T> c) {
            Class<?>[][] shapes = {{Application.class, SavedStateHandle.class}, {SavedStateHandle.class}, {Application.class}};
            for (Class<?>[] shape : shapes) {
                try {
                    c.getConstructor(shape);
                } catch (NoSuchMethodException e) {
                    continue;
                }
                Object[] args = new Object[shape.length];
                for (int i = 0; i < args.length; i++) args[i] = shape[i] == Application.class ? application : new SavedStateHandle();
                return make(c, shape, args);
            }
            return super.create(c);
        }
    }

    private final ViewModelStore store;
    private final Factory factory;

    public ViewModelProvider(ViewModelStoreOwner owner) {
        this(owner, owner instanceof HasDefaultViewModelProviderFactory ? ((HasDefaultViewModelProviderFactory) owner).getDefaultViewModelProviderFactory() : new NewInstanceFactory());
    }

    public ViewModelProvider(ViewModelStoreOwner owner, Factory factory) {
        this(owner.getViewModelStore(), factory);
    }

    public ViewModelProvider(ViewModelStore store, Factory factory) {
        this.store = store;
        this.factory = factory;
    }

    public <T extends ViewModel> T get(Class<T> modelClass) {
        String name = modelClass.getCanonicalName();
        if (name == null) throw new IllegalArgumentException("Local and anonymous classes can not be ViewModels");
        return get("androidx.lifecycle.ViewModelProvider.DefaultKey:" + name, modelClass);
    }

    public <T extends ViewModel> T get(String key, Class<T> modelClass) {
        ViewModel old = store.get(key);
        if (modelClass.isInstance(old)) return modelClass.cast(old);
        MutableCreationExtras extras = new MutableCreationExtras();
        extras.set(AndroidViewModelFactory.APPLICATION_KEY, LabRuntime.application());
        T made = factory.create(modelClass, extras);
        store.put(key, made);
        return made;
    }
}
