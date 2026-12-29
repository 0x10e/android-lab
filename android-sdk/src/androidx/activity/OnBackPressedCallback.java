package androidx.activity;

public abstract class OnBackPressedCallback {
    private boolean enabled;
    private Runnable removal;

    public OnBackPressedCallback(boolean enabled) {
        this.enabled = enabled;
    }

    public abstract void handleOnBackPressed();
    public final void setEnabled(boolean enabled) { this.enabled = enabled; }
    public final boolean isEnabled() { return enabled; }
    public final void remove() { if (removal != null) removal.run(); }
    void onRemove(Runnable r) { removal = r; }
}
