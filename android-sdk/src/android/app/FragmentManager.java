package android.app;

/** Belongs to the old fragment class. Use getSupportFragmentManager(). */
@Deprecated
public abstract class FragmentManager {
    public abstract Fragment findFragmentByTag(String tag);
    public boolean isDestroyed() { return false; }
}
