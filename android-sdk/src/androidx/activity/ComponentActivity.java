package androidx.activity;

import android.app.Activity;
import android.content.Intent;
import androidx.activity.result.ActivityResultCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContract;
import androidx.lifecycle.LifecycleOwner;
import com.lab.LabRuntime;

import java.util.ArrayList;
import java.util.List;

public class ComponentActivity extends Activity implements LifecycleOwner {
    private static final int FIRST_REQUEST = 0x10000;

    private final List<Launcher<?, ?>> launchers = new ArrayList<>();
    private OnBackPressedDispatcher dispatcher;

    private final class Launcher<I, O> extends ActivityResultLauncher<I> {
        private final ActivityResultContract<I, O> contract;
        private final ActivityResultCallback<O> callback;
        private final int requestCode;

        Launcher(ActivityResultContract<I, O> contract, ActivityResultCallback<O> callback) {
            this.contract = contract;
            this.callback = callback;
            requestCode = FIRST_REQUEST + launchers.size();
        }

        @Override
        public void launch(I input) {
            O now = contract.labImmediate(input);
            if (now != null) LabRuntime.handler().post(() -> callback.onActivityResult(now));
            else startActivityForResult(contract.createIntent(ComponentActivity.this, input), requestCode);
        }

        void deliver(int resultCode, Intent data) {
            callback.onActivityResult(contract.parseResult(resultCode, data));
        }

        @Override
        public void unregister() {
        }
    }

    public final <I, O> ActivityResultLauncher<I> registerForActivityResult(ActivityResultContract<I, O> contract, ActivityResultCallback<O> callback) {
        Launcher<I, O> l = new Launcher<>(contract, callback);
        launchers.add(l);
        return l;
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        int i = requestCode - FIRST_REQUEST;
        if (i >= 0 && i < launchers.size()) launchers.get(i).deliver(resultCode, data);
        else super.onActivityResult(requestCode, resultCode, data);
    }

    public final OnBackPressedDispatcher getOnBackPressedDispatcher() {
        if (dispatcher == null) dispatcher = new OnBackPressedDispatcher(super::onBackPressed);
        return dispatcher;
    }

    @Override
    public void onBackPressed() {
        getOnBackPressedDispatcher().onBackPressed();
    }
}
