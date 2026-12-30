package androidx.fragment.app;

import java.lang.reflect.InvocationTargetException;

public class FragmentFactory {
    @SuppressWarnings("unchecked")
    public static Class<? extends Fragment> loadFragmentClass(ClassLoader classLoader, String className) {
        try {
            Class<?> c = Class.forName(className, true, classLoader);
            if (!Fragment.class.isAssignableFrom(c)) throw new Fragment.InstantiationException("Unable to instantiate fragment " + className + ": make sure class is a valid subclass of Fragment", null);
            return (Class<? extends Fragment>) c;
        } catch (ClassNotFoundException e) {
            throw new Fragment.InstantiationException("Unable to instantiate fragment " + className + ": make sure class name exists", e);
        }
    }

    public Fragment instantiate(ClassLoader classLoader, String className) {
        Class<? extends Fragment> c = loadFragmentClass(classLoader, className);
        try {
            return c.getConstructor().newInstance();
        } catch (NoSuchMethodException e) {
            throw new Fragment.InstantiationException("Unable to instantiate fragment " + className + ": could not find Fragment constructor", e);
        } catch (InvocationTargetException e) {
            throw new Fragment.InstantiationException("Unable to instantiate fragment " + className + ": calling Fragment constructor caused an exception", e.getCause());
        } catch (ReflectiveOperationException e) {
            throw new Fragment.InstantiationException("Unable to instantiate fragment " + className + ": make sure class name exists, is public, and has an empty constructor that is public", e);
        }
    }
}
