package android.view;

import android.content.Context;
import com.lab.LabInflater;

public abstract class LayoutInflater {
    private static final class Lab extends LayoutInflater {
        private final Context context;
        private final Object fragments;

        Lab(Context context, Object fragments) {
            this.context = context;
            this.fragments = fragments;
        }

        @Override
        public View inflate(int resource, ViewGroup root, boolean attachToRoot) {
            Object before = LabInflater.fragmentHost;
            LabInflater.fragmentHost = fragments;
            try {
                return super.inflate(resource, root, attachToRoot);
            } finally {
                LabInflater.fragmentHost = before;
            }
        }

        @Override public Context getContext() { return context; }
    }

    public abstract Context getContext();

    public static LayoutInflater from(Context context) {
        if (context == null) throw new NullPointerException("Attempt to invoke virtual method 'android.content.Context.getSystemService(java.lang.String)' on a null object reference");
        return new Lab(context, null);
    }

    /** Fragments named in the layout belong to the given FragmentManager. */
    public static LayoutInflater labFor(Context context, Object fragmentManager) {
        return new Lab(context, fragmentManager);
    }

    public View inflate(int resource, ViewGroup root) {
        return inflate(resource, root, root != null);
    }

    public View inflate(int resource, ViewGroup root, boolean attachToRoot) {
        return LabInflater.inflate(getContext(), resource, root, attachToRoot);
    }
}
