package android.database;

/** Rows of the virtual phone are read at once, so there is never a window. */
public abstract class AbstractWindowedCursor extends AbstractCursor {
    public CursorWindow getWindow() { return null; }
    public void setWindow(CursorWindow window) { }
    public boolean hasWindow() { return false; }
}
