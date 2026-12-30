package com.google.android.material.chip;

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;
import android.view.ViewGroup;
import android.widget.LinearLayout;
import com.lab.LabAttrs;

import java.util.ArrayList;
import java.util.List;

public class ChipGroup extends LinearLayout {
    public interface OnCheckedStateChangeListener {
        void onCheckedChanged(ChipGroup group, List<Integer> checkedIds);
    }

    @Deprecated
    public interface OnCheckedChangeListener {
        void onCheckedChanged(ChipGroup group, int checkedId);
    }

    private boolean single;
    private boolean busy;
    private OnCheckedStateChangeListener states;
    private OnCheckedChangeListener old;

    public ChipGroup(Context context) { this(context, null); }

    public ChipGroup(Context context, AttributeSet attrs) {
        super(context, attrs);
        LabAttrs a = LabAttrs.of(attrs);
        single = a != null && a.bool("app:singleSelection", false);
    }

    @Override
    protected void labChildAdded(View child) {
        if (!(child instanceof Chip)) return;
        if (child.getId() == NO_ID) child.setId(View.generateViewId());
        ((Chip) child).labGroup((b, on) -> changed((Chip) b, on));
    }

    private void changed(Chip c, boolean on) {
        if (busy) return;
        busy = true;
        if (on && single) for (View v : labChildren()) if (v instanceof Chip && v != c) ((Chip) v).setChecked(false);
        busy = false;
        if (states != null) states.onCheckedChanged(this, getCheckedChipIds());
        if (old != null && single) old.onCheckedChanged(this, getCheckedChipId());
    }

    public List<Integer> getCheckedChipIds() {
        List<Integer> out = new ArrayList<>();
        for (View v : labChildren()) if (v instanceof Chip && ((Chip) v).isChecked()) out.add(v.getId());
        return out;
    }

    public int getCheckedChipId() { return single && !getCheckedChipIds().isEmpty() ? getCheckedChipIds().get(0) : NO_ID; }
    public void check(int id) { View v = findViewById(id); if (v instanceof Chip) ((Chip) v).setChecked(true); }
    public void clearCheck() { for (View v : labChildren()) if (v instanceof Chip) ((Chip) v).setChecked(false); }
    public void setSingleSelection(boolean singleSelection) { single = singleSelection; }
    public void setOnCheckedStateChangeListener(OnCheckedStateChangeListener listener) { states = listener; }
    @Deprecated public void setOnCheckedChangeListener(OnCheckedChangeListener listener) { old = listener; }
    @Override protected LayoutParams generateDefaultLayoutParams() { return new LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT); }
}
