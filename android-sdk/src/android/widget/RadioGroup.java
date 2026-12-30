package android.widget;

import android.content.Context;
import android.util.AttributeSet;
import android.view.View;
import com.lab.LabAttrs;
import com.lab.LabRuntime;

public class RadioGroup extends LinearLayout {
    public interface OnCheckedChangeListener {
        void onCheckedChanged(RadioGroup group, int checkedId);
    }

    public static class LayoutParams extends LinearLayout.LayoutParams {
        public LayoutParams(Context c, AttributeSet attrs) { super(c, attrs); }
        public LayoutParams(int w, int h) { super(w, h); }
        public LayoutParams(int w, int h, float initWeight) { super(w, h, initWeight); }
    }

    private int checkedId = -1;
    private boolean busy;
    private String initial;
    private OnCheckedChangeListener listener;

    public RadioGroup() {
        this(null, null);
    }

    public RadioGroup(Context context) {
        this(context, null);
    }

    public RadioGroup(Context context, AttributeSet attrs) {
        super(context, attrs);
        LabAttrs a = LabAttrs.of(attrs);
        if (a == null || !a.has("android:orientation")) setOrientation(VERTICAL);
        if (a != null) initial = a.get("android:checkedButton");
    }

    public RadioGroup(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }
    public RadioGroup(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }

    @Override
    protected void onFinishInflate() {
        super.onFinishInflate();
        int id = LabRuntime.res.idOf(initial, -1);
        if (id != -1) check(id);
    }

    @Override
    protected void labChildAdded(View child) {
        if (!(child instanceof RadioButton)) return;
        final RadioButton b = (RadioButton) child;
        if (b.getId() == NO_ID) b.setId(View.generateViewId());
        b.labGroupListener((v, on) -> {
            if (busy) return;
            if (on) select(v.getId());
        });
        if (b.isChecked()) select(b.getId());
    }

    @Override
    protected void labChildRemoved(View child) {
        if (child instanceof RadioButton) ((RadioButton) child).labGroupListener(null);
    }

    private void set(int id, boolean on) {
        for (View c : labChildren()) if (c instanceof RadioButton && c.getId() == id) ((RadioButton) c).setChecked(on);
    }

    private void select(int id) {
        busy = true;
        if (checkedId != -1 && checkedId != id) set(checkedId, false);
        if (id != -1) set(id, true);
        busy = false;
        checkedId = id;
        if (listener != null) listener.onCheckedChanged(this, id);
    }

    public void check(int id) {
        if (id != -1 && id == checkedId) return;
        select(id);
    }

    public int getCheckedRadioButtonId() {
        return checkedId;
    }

    public void clearCheck() {
        check(-1);
    }

    public void setOnCheckedChangeListener(OnCheckedChangeListener listener) {
        this.listener = listener;
    }

    @Override
    public LayoutParams generateLayoutParams(AttributeSet attrs) {
        return new LayoutParams(getContext(), attrs);
    }
}
