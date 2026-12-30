package android.app;

/** The old fragment class; libraries still mention it. Use androidx.fragment.app.Fragment. */
@Deprecated
public class Fragment {
    public Fragment() { }
    public final Activity getActivity() { return null; }
}
