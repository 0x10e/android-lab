package androidx.fragment.app;

import android.content.Intent;
import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.MenuInflater;
import android.view.MenuItem;
import androidx.activity.ComponentActivity;
import com.lab.LabMenu;

import java.util.ArrayList;
import java.util.List;

public class FragmentActivity extends ComponentActivity {
    private static final int FIRST_FRAGMENT_REQUEST = 0x20000;

    private FragmentManager fragments;
    private boolean started;
    private final List<Object[]> requests = new ArrayList<>();

    public FragmentActivity() {
    }

    public FragmentActivity(int contentLayoutId) {
        super(contentLayoutId);
    }

    public FragmentManager getSupportFragmentManager() {
        if (fragments == null) fragments = new FragmentManager(this, null);
        return fragments;
    }

    public void onAttachFragment(Fragment fragment) { }
    @Deprecated public void supportInvalidateOptionsMenu() { invalidateOptionsMenu(); }
    public void supportFinishAfterTransition() { finish(); }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        FragmentManager fm = getSupportFragmentManager();
        fm.state = FragmentManager.ATTACHED;
        fm.restore(savedInstanceState);
        fm.move(FragmentManager.CREATED);
        labInitialContent();
    }

    @Override
    protected void onStart() {
        FragmentManager fm = getSupportFragmentManager();
        fm.fresh();
        super.onStart();
        if (!started) {
            started = true;
            fm.move(FragmentManager.VIEW);
        }
        fm.executePendingTransactions();
        fm.move(FragmentManager.STARTED);
    }

    @Override
    protected void onResume() {
        getSupportFragmentManager().fresh();
        super.onResume();
        getSupportFragmentManager().executePendingTransactions();
    }

    @Override
    protected void onPostResume() {
        super.onPostResume();
        onResumeFragments();
    }

    protected void onResumeFragments() { getSupportFragmentManager().move(FragmentManager.RESUMED); }

    @Override
    protected void onPause() {
        super.onPause();
        getSupportFragmentManager().move(FragmentManager.STARTED);
    }

    @Override
    protected void onStop() {
        super.onStop();
        getSupportFragmentManager().move(FragmentManager.VIEW);
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        getSupportFragmentManager().move(FragmentManager.NONE);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        getSupportFragmentManager().saveTo(outState);
    }

    @Override public LayoutInflater getLayoutInflater() { return LayoutInflater.labFor(this, getSupportFragmentManager()); }

    @Override
    protected boolean labExtraMenu(LabMenu menu, MenuInflater inflater) {
        boolean any = super.labExtraMenu(menu, inflater);
        return getSupportFragmentManager().createMenu(menu, inflater) | any;
    }

    @Override protected boolean labExtraMenuClick(MenuItem item) { return super.labExtraMenuClick(item) || getSupportFragmentManager().menuItem(item); }
    @Override public boolean onContextItemSelected(MenuItem item) { return getSupportFragmentManager().contextItem(item); }

    final void labStartFrom(Fragment f, Intent intent, int requestCode) {
        if (requestCode < 0) {
            startActivity(intent);
            return;
        }
        requests.add(new Object[]{f.who, requestCode});
        startActivityForResult(intent, FIRST_FRAGMENT_REQUEST + requests.size() - 1);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        getSupportFragmentManager().fresh();
        int i = requestCode - FIRST_FRAGMENT_REQUEST;
        if (i < 0 || i >= requests.size()) {
            super.onActivityResult(requestCode, resultCode, data);
            return;
        }
        Object[] r = requests.get(i);
        Fragment f = getSupportFragmentManager().labFindWho((String) r[0]);
        if (f != null) f.onActivityResult((Integer) r[1], resultCode, data);
    }
}
