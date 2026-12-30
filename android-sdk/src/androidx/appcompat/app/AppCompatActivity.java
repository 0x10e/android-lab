package androidx.appcompat.app;

import android.view.MenuItem;
import androidx.fragment.app.FragmentActivity;
import androidx.appcompat.widget.Toolbar;
import com.lab.LabRuntime;

public class AppCompatActivity extends FragmentActivity {
    private ActionBar supportActionBar;

    public AppCompatActivity() {
    }

    public AppCompatActivity(int contentLayoutId) {
        super(contentLayoutId);
    }

    public ActionBar getSupportActionBar() {
        if (supportActionBar == null) supportActionBar = ActionBar.labCreate(this);
        return supportActionBar;
    }

    public void setSupportActionBar(Toolbar toolbar) {
        labBar.toolbar = toolbar;
        if (toolbar == null) return;
        toolbar.setTitle(toolbar.getTitle() != null ? toolbar.getTitle() : labTitle());
        labBar.title = toolbar.getTitle();
    }

    @Override
    public android.app.ActionBar getActionBar() {
        if (LabRuntime.active) LabRuntime.warn("AppCompatActivity içinde getActionBar() gerçek cihazda null döner; getSupportActionBar() kullan.");
        return super.getActionBar();
    }

    public void supportInvalidateOptionsMenu() { invalidateOptionsMenu(); }
    public boolean onSupportNavigateUp() { return false; }

    @Override
    public boolean onOptionsItemSelected(MenuItem item) {
        return item.getItemId() == android.R.id.home && labBar.up && onSupportNavigateUp();
    }
}
