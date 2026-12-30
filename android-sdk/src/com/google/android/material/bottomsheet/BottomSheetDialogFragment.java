package com.google.android.material.bottomsheet;

import android.app.Dialog;
import android.os.Bundle;
import androidx.fragment.app.DialogFragment;

public class BottomSheetDialogFragment extends DialogFragment {
    public BottomSheetDialogFragment() { }
    public BottomSheetDialogFragment(int contentLayoutId) { super(contentLayoutId); }
    @Override public Dialog onCreateDialog(Bundle savedInstanceState) { return new BottomSheetDialog(requireContext(), getTheme()); }
}
