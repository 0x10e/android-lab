package android.view;

import android.content.Context;
import com.lab.LabInflater;

public abstract class LayoutInflater {
    private static final class Lab extends LayoutInflater {
        private final Context context;

        Lab(Context context) {
            this.context = context;
        }

        @Override public Context getContext() { return context; }
    }

    public abstract Context getContext();

    public static LayoutInflater from(Context context) {
        if (context == null) throw new NullPointerException("Attempt to invoke virtual method 'android.content.Context.getSystemService(java.lang.String)' on a null object reference");
        return new Lab(context);
    }

    public View inflate(int resource, ViewGroup root) {
        return inflate(resource, root, root != null);
    }

    public View inflate(int resource, ViewGroup root, boolean attachToRoot) {
        return LabInflater.inflate(getContext(), resource, root, attachToRoot);
    }
}
