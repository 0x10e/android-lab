package android.app;

import android.content.ComponentName;
import android.content.ContextWrapper;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.res.Configuration;
import android.content.res.Resources;
import android.os.Bundle;
import android.view.ContextMenu;
import android.view.KeyEvent;
import android.view.LayoutInflater;
import android.view.Menu;
import android.view.MenuInflater;
import android.view.MenuItem;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.widget.FrameLayout;
import com.lab.LabBar;
import com.lab.LabHost;
import com.lab.LabMenu;
import com.lab.LabPermissions;
import com.lab.LabRuntime;
import com.lab.LabTouch;

import java.util.ArrayList;

public class Activity extends ContextWrapper {
    public static final int RESULT_CANCELED = 0;
    public static final int RESULT_OK = -1;
    public static final int RESULT_FIRST_USER = 1;

    private Intent currentIntent = new Intent();
    /** Back stack entry; null until the activity is attached and always null under LabRunner. */
    public LabRuntime.ActivityRecord labRecord;
    public final LabBar labBar = new LabBar();
    private FrameLayout labContent;
    /** The sizes of the views are known. */
    public boolean labLaid;
    private LabMenu labMenu;
    private boolean labMenuShown;
    private Bundle labSaved;
    private CharSequence title;
    private boolean called;
    private MenuInflater menuInflater;
    private Window window;
    private ActionBar actionBar;

    public Activity() {
        super(null);
    }

    /* ---------- lifecycle ---------- */

    protected void onCreate(Bundle savedInstanceState) { called = true; }
    protected void onStart() { called = true; }
    protected void onRestart() { called = true; }
    protected void onResume() { called = true; }
    protected void onPause() { called = true; }
    protected void onStop() { called = true; }
    protected void onDestroy() { called = true; }
    protected void onPostCreate(Bundle savedInstanceState) { }
    protected void onPostResume() { }
    protected void onNewIntent(Intent intent) { }
    protected void onUserLeaveHint() { }
    public void onConfigurationChanged(Configuration newConfig) { }
    public final void setVolumeControlStream(int streamType) { }
    public void onWindowFocusChanged(boolean hasFocus) { }

    protected void onSaveInstanceState(Bundle outState) {
        Bundle views = new Bundle();
        labSaveViews(labContent(), views);
        outState.putBundle("android:viewHierarchyState", views);
    }

    protected void onRestoreInstanceState(Bundle savedInstanceState) {
        Bundle views = savedInstanceState == null ? null : savedInstanceState.getBundle("android:viewHierarchyState");
        if (views != null) labRestoreViews(labContent(), views);
    }

    public static void labSaveViews(View v, Bundle out) {
        Object state = v.getId() == View.NO_ID ? null : v.labSaveState();
        if (state != null) out.labMap().put(String.valueOf(v.getId()), state);
        android.os.Parcelable own = v.getId() == View.NO_ID ? null : v.labOwnState();
        if (own != null && own != android.view.AbsSavedState.EMPTY_STATE) out.putParcelable("own" + v.getId(), own);
        if (v instanceof ViewGroup) for (View c : ((ViewGroup) v).labChildren()) if (c.labSaveFromParent) labSaveViews(c, out);
    }

    public static void labRestoreViews(View v, Bundle in) {
        Object state = in.get(String.valueOf(v.getId()));
        if (state != null) v.labRestoreState(state);
        android.os.Parcelable own = in.getParcelable("own" + v.getId());
        if (own != null) v.labOwnState(own);
        if (v instanceof ViewGroup) for (View c : new ArrayList<>(((ViewGroup) v).labChildren())) if (c.labSaveFromParent) labRestoreViews(c, in);
    }

    /* ---------- LabSession side ---------- */

    public final void labAttach(LabRuntime.ActivityRecord r) {
        labRecord = r;
        currentIntent = r.intent;
        attachBaseContext(LabRuntime.application());
        title = LabRuntime.label(r.className);
    }

    public final void labCall(String stage, Bundle saved) {
        called = false;
        if (stage.equals("onPause") || stage.equals("onStop") || stage.equals("onDestroy")) labStage(stage);
        switch (stage) {
            case "onCreate": onCreate(saved); break;
            case "onStart": onStart(); break;
            case "onRestart": onRestart(); break;
            case "onResume": onResume(); break;
            case "onPause": onPause(); break;
            case "onStop": onStop(); break;
            default: onDestroy(); break;
        }
        if (!called) throw new SuperNotCalledException("Activity {" + LabRuntime.packageName + "/" + getClass().getName() + "} did not call through to super." + stage + "()");
        LabRuntime.application().labStage(this, stage, saved);
        if (stage.equals("onCreate")) onPostCreate(saved);
        if (stage.equals("onResume")) onPostResume();
        if (stage.equals("onCreate") || stage.equals("onStart") || stage.equals("onResume")) labStage(stage);
        if (stage.equals("onDestroy")) labStage("gone");
    }

    /** Moves the androidx lifecycle: after the callback on the way up, before it on the way down. */
    protected void labStage(String stage) {
    }

    /** Menu entries of fragments and menu providers. */
    protected boolean labExtraMenu(LabMenu menu, MenuInflater inflater) { return false; }
    protected boolean labExtraMenuClick(MenuItem item) { return false; }

    private static final class SuperNotCalledException extends RuntimeException {
        SuperNotCalledException(String message) {
            super(message);
        }
    }

    public final void labSave(Bundle out) {
        onSaveInstanceState(out);
        LabRuntime.application().labStage(this, "save", out);
        labSaved = out;
    }

    public final Bundle labSaved() { return labSaved; }
    public final void labRestore(Bundle saved) { if (saved != null) onRestoreInstanceState(saved); }
    public final void labNewIntent(Intent i) { onNewIntent(i); }
    public final void labLeave() { onUserLeaveHint(); }
    public final void labResult(int requestCode, int resultCode, Intent data) { onActivityResult(requestCode, resultCode, data); }
    public final LabMenu labMenu() { return labMenuShown ? labMenu : null; }

    /** The window content: setContentView() fills it. */
    public final FrameLayout labContent() {
        if (labContent == null) {
            labContent = new FrameLayout(this);
            labContent.setLayoutParams(new FrameLayout.LayoutParams(-1, -1));
            labContent.setId(android.R.id.content);
        }
        return labContent;
    }

    public final void labEnsureMenu() {
        if (labMenu != null) return;
        labContent().labSetAttached();
        labMenu = new LabMenu(this);
        boolean own = onCreateOptionsMenu(labMenu);
        boolean extra = labExtraMenu(labMenu, getMenuInflater());
        labMenuShown = (own | extra) && onPrepareOptionsMenu(labMenu);
    }

    public final void labMenuClick(MenuItem item) {
        if (onOptionsItemSelected(item) || labExtraMenuClick(item) || item.getItemId() != android.R.id.home) return;
        // Android opens the parent activity here; without a manifest parent the closest thing is closing this one.
        if (labBar.up && !isTaskRoot()) finish();
    }

    public String labTitle() {
        CharSequence t = labBar.title != null ? labBar.title : title;
        return t == null ? "" : t.toString();
    }

    private void requireAttached(String what) {
        if (LabRuntime.active && labRecord == null)
            throw new NullPointerException("Attempt to invoke virtual method '" + what + "' on a null object reference (Activity henüz hazır değil; bunu onCreate() içinde çağır)");
    }

    /* ---------- content ---------- */

    public void setContentView(int layoutResID) {
        if (!LabRuntime.active) {
            LabHost.setLayoutId(layoutResID);
            return;
        }
        labContent().removeAllViews();
        LayoutInflater.from(this).inflate(layoutResID, labContent());
    }

    public void setContentView(View view) {
        setContentView(view, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    }

    public void setContentView(View view, ViewGroup.LayoutParams params) {
        labContent().removeAllViews();
        labContent().addView(view, params);
    }

    public void addContentView(View view, ViewGroup.LayoutParams params) {
        labContent().addView(view, params);
    }

    @SuppressWarnings("unchecked")
    public <T extends View> T findViewById(int id) {
        if (!LabRuntime.active) return (T) LabHost.findViewById(id);
        requireAttached("android.view.View android.view.Window.findViewById(int)");
        return labContent().findViewById(id);
    }

    public final <T extends View> T requireViewById(int id) {
        T v = findViewById(id);
        if (v == null) throw new IllegalArgumentException("ID does not reference a View inside this Activity");
        return v;
    }

    public View getCurrentFocus() { return labContent().findFocus(); }
    public LayoutInflater getLayoutInflater() { return LayoutInflater.from(this); }

    public Window getWindow() {
        if (window == null) window = Window.labCreate(labContent());
        return window;
    }

    public WindowManager getWindowManager() { return (WindowManager) getSystemService(WINDOW_SERVICE); }
    public final boolean requestWindowFeature(int featureId) { if (featureId == Window.FEATURE_NO_TITLE) labBar.hidden = true; return true; }

    @Override
    public Resources getResources() {
        requireAttached("android.content.res.Resources android.content.Context.getResources()");
        return super.getResources();
    }

    @Override
    public SharedPreferences getSharedPreferences(String name, int mode) {
        requireAttached("android.content.SharedPreferences android.content.Context.getSharedPreferences(java.lang.String, int)");
        return super.getSharedPreferences(name, mode);
    }

    public SharedPreferences getPreferences(int mode) { return getSharedPreferences(getLocalClassName(), mode); }

    /* ---------- title and menus ---------- */

    public void setTitle(CharSequence title) {
        if (!LabRuntime.active) LabHost.setActivityTitle(title == null ? "" : title.toString());
        this.title = title;
        if (labBar.title != null) labBar.setTitle(title);
    }

    public void setTitle(int titleId) { setTitle(getString(titleId)); }
    public final CharSequence getTitle() { return title; }

    public ActionBar getActionBar() {
        if (actionBar == null) actionBar = ActionBar.labCreate(this);
        return actionBar;
    }

    public boolean onCreateOptionsMenu(Menu menu) { return true; }
    public boolean onPrepareOptionsMenu(Menu menu) { return true; }
    public boolean onOptionsItemSelected(MenuItem item) { return false; }
    public void onOptionsMenuClosed(Menu menu) { }
    public void invalidateOptionsMenu() { labMenu = null; labMenuShown = false; }
    public void openOptionsMenu() { }

    public MenuInflater getMenuInflater() {
        if (menuInflater == null) menuInflater = new MenuInflater(this);
        return menuInflater;
    }

    public void registerForContextMenu(View view) { view.setOnCreateContextMenuListener(this::onCreateContextMenu); }
    public void unregisterForContextMenu(View view) { view.setOnCreateContextMenuListener(null); }
    public void openContextMenu(View view) { view.showContextMenu(); }
    public void onCreateContextMenu(ContextMenu menu, View v, ContextMenu.ContextMenuInfo menuInfo) { }
    public boolean onContextItemSelected(MenuItem item) { return false; }

    /* ---------- navigation ---------- */

    public Intent getIntent() { return currentIntent; }
    public void setIntent(Intent newIntent) { this.currentIntent = newIntent != null ? newIntent : new Intent(); }
    public void startActivityForResult(Intent intent, int requestCode) { startActivityForResult(intent, requestCode, null); }

    public void startActivityForResult(Intent intent, int requestCode, Bundle options) {
        if (LabRuntime.active) LabRuntime.startActivity(intent, this, requestCode);
        else LabHost.recordStartActivity(intent);
    }

    protected void onActivityResult(int requestCode, int resultCode, Intent data) { }
    public final void setResult(int resultCode) { setResult(resultCode, null); }

    public final void setResult(int resultCode, Intent data) {
        if (labRecord == null) return;
        labRecord.resultCode = resultCode;
        labRecord.resultData = data;
        if (data != null) data.labCopyExtras();
    }

    public void finish() {
        if (LabRuntime.active) LabRuntime.finish(labRecord);
        else LabHost.recordFinish();
    }

    public void finishAffinity() { if (LabRuntime.active) LabRuntime.finishAll(); else LabHost.recordFinish(); }
    public void finishAndRemoveTask() { finishAffinity(); }
    public void finishAfterTransition() { finish(); }
    public boolean isFinishing() { return labRecord != null && labRecord.finishing; }
    public boolean isDestroyed() { return labRecord != null && labRecord.isDestroyed(); }
    public boolean isTaskRoot() { return LabRuntime.isRoot(labRecord); }
    public boolean isChangingConfigurations() { return labRecord != null && labRecord.changing; }
    public boolean moveTaskToBack(boolean nonRoot) { LabRuntime.moveToBack(); return true; }
    public void recreate() { if (labRecord != null) LabRuntime.recreate(labRecord); }
    public void onBackPressed() { finish(); }
    public boolean onKeyDown(int keyCode, KeyEvent event) { return false; }
    public boolean onKeyUp(int keyCode, KeyEvent event) { return false; }
    public boolean onTouchEvent(MotionEvent event) { return false; }
    public boolean dispatchTouchEvent(MotionEvent ev) { return LabTouch.toViews(ev) || onTouchEvent(ev); }
    public boolean onNavigateUp() { finish(); return true; }
    public void overridePendingTransition(int enterAnim, int exitAnim) { }
    public ComponentName getComponentName() { return new ComponentName(LabRuntime.packageName, getClass().getName()); }

    public String getLocalClassName() {
        String n = getClass().getName();
        return n.startsWith(LabRuntime.packageName + ".") ? n.substring(LabRuntime.packageName.length() + 1) : n;
    }

    public void setRequestedOrientation(int requestedOrientation) {
        if (requestedOrientation == 0) LabRuntime.setLandscape(true);
        else if (requestedOrientation == 1) LabRuntime.setLandscape(false);
    }

    public final void requestPermissions(String[] permissions, int requestCode) {
        LabPermissions.request(this, permissions, requestCode, null);
    }

    public final Application getApplication() { return LabRuntime.application(); }

    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) { }
    public boolean shouldShowRequestPermissionRationale(String permission) { return LabPermissions.rationale(permission); }

    private static void runLater(Runnable r) { LabRuntime.handler().post(r); }

    public final void runOnUiThread(Runnable action) {
        if (!LabRuntime.active || Thread.currentThread() == LabRuntime.uiThread) action.run();
        else runLater(action);
    }
}
