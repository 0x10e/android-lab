package androidx.activity;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.view.Menu;
import android.view.MenuInflater;
import android.view.MenuItem;
import androidx.activity.result.ActivityResultCallback;
import androidx.activity.result.ActivityResultCaller;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContract;
import androidx.core.view.MenuHost;
import androidx.core.view.MenuProvider;
import androidx.lifecycle.HasDefaultViewModelProviderFactory;
import androidx.lifecycle.Lifecycle;
import androidx.lifecycle.LifecycleEventObserver;
import androidx.lifecycle.LifecycleOwner;
import androidx.lifecycle.LifecycleRegistry;
import androidx.lifecycle.ViewModelProvider;
import androidx.lifecycle.ViewModelStore;
import androidx.lifecycle.ViewModelStoreOwner;
import com.lab.LabMenu;
import com.lab.LabRuntime;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

public class ComponentActivity extends Activity implements LifecycleOwner, ViewModelStoreOwner, HasDefaultViewModelProviderFactory, ActivityResultCaller, MenuHost {
    private static final int FIRST_REQUEST = 0x10000;

    private final Map<String, Launcher<?, ?>> launchers = new HashMap<>();
    private final Map<MenuProvider, Object[]> menuProviders = new LinkedHashMap<>();
    private final LifecycleRegistry registry = new LifecycleRegistry(this);
    private final int layout;
    private int launcherCount;
    private OnBackPressedDispatcher dispatcher;

    public ComponentActivity() {
        this(0);
    }

    public ComponentActivity(int contentLayoutId) {
        layout = contentLayoutId;
    }

    /** Sets the layout given to the constructor. */
    protected final void labInitialContent() {
        if (layout != 0) setContentView(layout);
    }

    /* ---------- lifecycle ---------- */

    @Override public Lifecycle getLifecycle() { return registry; }

    @Override
    protected final void labStage(String stage) {
        switch (stage) {
            case "onCreate": registry.setCurrentState(Lifecycle.State.CREATED); break;
            case "onStart": registry.setCurrentState(Lifecycle.State.STARTED); break;
            case "onResume": registry.setCurrentState(Lifecycle.State.RESUMED); break;
            case "onPause": registry.setCurrentState(Lifecycle.State.STARTED); break;
            case "onStop": registry.setCurrentState(Lifecycle.State.CREATED); break;
            case "onDestroy":
                registry.setCurrentState(Lifecycle.State.DESTROYED);
                break;
            default:
                if (!isChangingConfigurations()) for (Object s : labRecord.retained.values()) if (s instanceof ViewModelStore) ((ViewModelStore) s).clear();
                break;
        }
    }

    @Override
    public ViewModelStore getViewModelStore() {
        if (labRecord == null) throw new IllegalStateException("Your activity is not yet attached to the Application instance. You can't request ViewModel before onCreate call.");
        return labStore("");
    }

    /** View models live in the back stack entry, so they stay over recreate(). */
    public final ViewModelStore labStore(String who) { return (ViewModelStore) labRecord.retained.computeIfAbsent("store:" + who, k -> new ViewModelStore()); }

    public final void labClearStore(String who) {
        Object s = labRecord.retained.remove("store:" + who);
        if (s != null) ((ViewModelStore) s).clear();
    }

    @Override public ViewModelProvider.Factory getDefaultViewModelProviderFactory() { return new ViewModelProvider.AndroidViewModelFactory(LabRuntime.application()); }

    /* ---------- results ---------- */

    private final class Launcher<I, O> extends ActivityResultLauncher<I> {
        private final ActivityResultContract<I, O> contract;
        private final ActivityResultCallback<O> callback;
        private final String key;

        Launcher(String key, ActivityResultContract<I, O> contract, ActivityResultCallback<O> callback) {
            this.key = key;
            this.contract = contract;
            this.callback = callback;
        }

        /** The same number after recreate(), so that the answer finds its launcher. */
        private int requestCode() {
            @SuppressWarnings("unchecked") List<String> keys = (List<String>) labRecord.retained.computeIfAbsent("launchers", k -> new ArrayList<String>());
            if (!keys.contains(key)) keys.add(key);
            return FIRST_REQUEST + keys.indexOf(key);
        }

        @Override
        public void launch(I input) {
            if (labRecord == null) throw new IllegalStateException("Attempting to launch an unregistered ActivityResultLauncher with contract " + contract + " and input " + input + ". You must ensure the ActivityResultLauncher is registered before calling launch().");
            O now = contract.labImmediate(input);
            if (now != null) LabRuntime.handler().post(() -> callback.onActivityResult(now));
            else startActivityForResult(contract.createIntent(ComponentActivity.this, input), requestCode());
        }

        void deliver(int resultCode, Intent data) { callback.onActivityResult(contract.parseResult(resultCode, data)); }
        @Override public void unregister() { launchers.remove(key); }
    }

    public final <I, O> ActivityResultLauncher<I> labLauncher(String key, ActivityResultContract<I, O> contract, ActivityResultCallback<O> callback) {
        Launcher<I, O> l = new Launcher<>(key, contract, callback);
        launchers.put(key, l);
        return l;
    }

    @Override
    public final <I, O> ActivityResultLauncher<I> registerForActivityResult(ActivityResultContract<I, O> contract, ActivityResultCallback<O> callback) {
        if (registry.getCurrentState().isAtLeast(Lifecycle.State.STARTED))
            throw new IllegalStateException("LifecycleOwner " + this + " is attempting to register while current state is " + registry.getCurrentState() + ". LifecycleOwners must call register before they are STARTED.");
        return labLauncher("activity_rq#" + launcherCount++, contract, callback);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        int i = requestCode - FIRST_REQUEST;
        List<?> keys = (List<?>) labRecord.retained.get("launchers");
        if (i < 0 || keys == null || i >= keys.size()) {
            super.onActivityResult(requestCode, resultCode, data);
            return;
        }
        Launcher<?, ?> l = launchers.get(String.valueOf(keys.get(i)));
        if (l != null) l.deliver(resultCode, data);
    }

    /* ---------- back ---------- */

    public final OnBackPressedDispatcher getOnBackPressedDispatcher() {
        if (dispatcher == null) dispatcher = new OnBackPressedDispatcher(super::onBackPressed);
        return dispatcher;
    }

    @Override
    public void onBackPressed() {
        getOnBackPressedDispatcher().onBackPressed();
    }

    /* ---------- menus ---------- */

    @Override public void addMenuProvider(MenuProvider provider) { addMenuProvider(provider, this, Lifecycle.State.INITIALIZED); }
    @Override public void addMenuProvider(MenuProvider provider, LifecycleOwner owner) { addMenuProvider(provider, owner, Lifecycle.State.INITIALIZED); }

    @Override
    public void addMenuProvider(MenuProvider provider, LifecycleOwner owner, Lifecycle.State state) {
        menuProviders.put(provider, new Object[]{owner, state});
        invalidateOptionsMenu();
        owner.getLifecycle().addObserver((LifecycleEventObserver) (source, event) -> {
            if (event == Lifecycle.Event.ON_DESTROY) removeMenuProvider(provider);
            else if (menuProviders.containsKey(provider) && state != Lifecycle.State.INITIALIZED) invalidateOptionsMenu();
        });
    }

    @Override
    public void removeMenuProvider(MenuProvider provider) {
        if (menuProviders.remove(provider) != null) invalidateOptionsMenu();
    }

    @Override public void invalidateMenu() { invalidateOptionsMenu(); }

    private List<MenuProvider> shownProviders() {
        List<MenuProvider> out = new ArrayList<>();
        for (Map.Entry<MenuProvider, Object[]> e : menuProviders.entrySet())
            if (((LifecycleOwner) e.getValue()[0]).getLifecycle().getCurrentState().isAtLeast((Lifecycle.State) e.getValue()[1])) out.add(e.getKey());
        return out;
    }

    @Override
    protected boolean labExtraMenu(LabMenu menu, MenuInflater inflater) {
        List<MenuProvider> list = shownProviders();
        for (MenuProvider p : list) p.onCreateMenu(menu, inflater);
        for (MenuProvider p : list) p.onPrepareMenu(menu);
        return !list.isEmpty();
    }

    @Override
    protected boolean labExtraMenuClick(MenuItem item) {
        for (MenuProvider p : shownProviders()) if (p.onMenuItemSelected(item)) return true;
        return false;
    }

    @Override public boolean onPrepareOptionsMenu(Menu menu) { return super.onPrepareOptionsMenu(menu); }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
    }
}
