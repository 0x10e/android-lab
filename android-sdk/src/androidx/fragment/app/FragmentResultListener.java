package androidx.fragment.app;

import android.os.Bundle;

public interface FragmentResultListener {
    void onFragmentResult(String requestKey, Bundle result);
}
