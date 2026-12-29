package androidx.appcompat.app;

/**
 * Minimal stand-in packaged into Zero-Gradle APKs, so lesson code that extends
 * AppCompatActivity runs on a real device without the AndroidX libraries.
 */
public class AppCompatActivity extends android.app.Activity {
    public ActionBar getSupportActionBar() {
        android.app.ActionBar bar = getActionBar();
        return bar == null ? null : new ActionBar(bar);
    }

    public void supportInvalidateOptionsMenu() {
        invalidateOptionsMenu();
    }
}
