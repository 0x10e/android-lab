package androidx.lifecycle;

/** The whole app: started while one of its activities is visible. */
public class ProcessLifecycleOwner implements LifecycleOwner {
    private static final ProcessLifecycleOwner INSTANCE = new ProcessLifecycleOwner();
    private final LifecycleRegistry registry = new LifecycleRegistry(this);

    private ProcessLifecycleOwner() {
        registry.setCurrentState(Lifecycle.State.CREATED);
    }

    public static LifecycleOwner get() { return INSTANCE; }
    @Override public Lifecycle getLifecycle() { return registry; }
    public static void labState(boolean front) { INSTANCE.registry.setCurrentState(front ? Lifecycle.State.RESUMED : Lifecycle.State.CREATED); }
}
