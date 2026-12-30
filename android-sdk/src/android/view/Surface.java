package android.view;

public class Surface {
    public static final int ROTATION_0 = 0;
    public static final int ROTATION_90 = 1;
    public static final int ROTATION_180 = 2;
    public static final int ROTATION_270 = 3;

    private final java.util.function.BooleanSupplier valid;

    Surface(java.util.function.BooleanSupplier valid) { this.valid = valid; }
    public boolean isValid() { return valid.getAsBoolean(); }
    public void release() { }
}
