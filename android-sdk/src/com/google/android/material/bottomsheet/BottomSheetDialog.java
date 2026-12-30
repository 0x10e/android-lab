package com.google.android.material.bottomsheet;

import android.content.Context;
import android.view.View;
import androidx.appcompat.app.AppCompatDialog;

public class BottomSheetDialog extends AppCompatDialog {
    public BottomSheetDialog(Context context) {
        super(context);
        labSheet = true;
    }

    public BottomSheetDialog(Context context, int theme) { this(context); }

    public BottomSheetBehavior<View> getBehavior() { return BottomSheetBehavior.from(labView() == null ? new View(getContext()) : labView()); }
}
