package com.lab;

import android.content.Context;
import android.util.AttributeSet;
import android.view.InflateException;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;
import android.widget.AutoCompleteTextView;
import android.widget.Button;
import android.widget.CalendarView;
import android.widget.CheckBox;
import android.widget.Chronometer;
import android.widget.DatePicker;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.GridLayout;
import android.widget.GridView;
import android.widget.HorizontalScrollView;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.NumberPicker;
import android.widget.ProgressBar;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.RatingBar;
import android.widget.RelativeLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.Space;
import android.widget.Spinner;
import android.widget.Switch;
import android.widget.TableLayout;
import android.widget.TableRow;
import android.widget.TextView;
import android.widget.TimePicker;
import android.widget.ToggleButton;
import androidx.appcompat.widget.AppCompatButton;
import androidx.appcompat.widget.SwitchCompat;
import androidx.appcompat.widget.Toolbar;
import androidx.cardview.widget.CardView;
import androidx.constraintlayout.widget.ConstraintLayout;
import androidx.recyclerview.widget.RecyclerView;
import com.google.android.material.button.MaterialButton;
import com.google.android.material.card.MaterialCardView;
import com.google.android.material.floatingactionbutton.FloatingActionButton;
import com.google.android.material.textfield.TextInputEditText;
import com.google.android.material.textfield.TextInputLayout;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Modifier;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Turns a parsed layout tree into live views. */
public final class LabInflater {
    private static final Map<String, Class<? extends View>> TAGS = new HashMap<>();
    /** Containers without an own class here; drawn and measured like the class they map to. */
    private static final Map<String, Class<? extends View>> SIMILAR = new HashMap<>();
    static {
        List<Class<? extends View>> all = Arrays.asList(View.class, TextView.class, EditText.class, Button.class, ImageButton.class,
            ImageView.class, CheckBox.class, RadioButton.class, RadioGroup.class, Switch.class, ToggleButton.class, ProgressBar.class,
            SeekBar.class, RatingBar.class, Spinner.class, ListView.class, GridView.class, LinearLayout.class, FrameLayout.class,
            RelativeLayout.class, TableLayout.class, TableRow.class, GridLayout.class, ScrollView.class, HorizontalScrollView.class,
            Space.class, AutoCompleteTextView.class, Chronometer.class, DatePicker.class, TimePicker.class, CalendarView.class,
            NumberPicker.class, WebView.class, ConstraintLayout.class, CardView.class, RecyclerView.class, MaterialButton.class,
            MaterialCardView.class, TextInputLayout.class, TextInputEditText.class, FloatingActionButton.class, Toolbar.class,
            SwitchCompat.class, AppCompatButton.class);
        for (Class<? extends View> c : all) {
            TAGS.put(c.getName(), c);
            if (c.getName().startsWith("android.")) TAGS.put(c.getSimpleName(), c);
        }
        SIMILAR.put("android.widget.Toolbar", Toolbar.class);
        SIMILAR.put("Toolbar", Toolbar.class);
        SIMILAR.put("com.google.android.material.appbar.MaterialToolbar", Toolbar.class);
        SIMILAR.put("com.google.android.material.appbar.AppBarLayout", LinearLayout.class);
        SIMILAR.put("androidx.appcompat.widget.LinearLayoutCompat", LinearLayout.class);
        SIMILAR.put("androidx.coordinatorlayout.widget.CoordinatorLayout", FrameLayout.class);
        SIMILAR.put("androidx.core.widget.NestedScrollView", ScrollView.class);
        SIMILAR.put("androidx.gridlayout.widget.GridLayout", GridLayout.class);
        SIMILAR.put("com.google.android.material.switchmaterial.SwitchMaterial", SwitchCompat.class);
        SIMILAR.put("com.google.android.material.materialswitch.MaterialSwitch", SwitchCompat.class);
        SIMILAR.put("com.google.android.material.textview.MaterialTextView", TextView.class);
        SIMILAR.put("androidx.appcompat.widget.AppCompatTextView", TextView.class);
        SIMILAR.put("androidx.appcompat.widget.AppCompatEditText", EditText.class);
        SIMILAR.put("androidx.appcompat.widget.AppCompatImageView", ImageView.class);
        SIMILAR.put("androidx.appcompat.widget.AppCompatImageButton", ImageButton.class);
        SIMILAR.put("androidx.appcompat.widget.AppCompatCheckBox", CheckBox.class);
        SIMILAR.put("androidx.appcompat.widget.AppCompatRadioButton", RadioButton.class);
        SIMILAR.put("androidx.appcompat.widget.AppCompatSpinner", Spinner.class);
    }

    private LabInflater() {}

    static boolean isFramework(Class<?> c) {
        return TAGS.containsKey(c.getName()) || c.getName().startsWith("android.");
    }

    public static View inflate(Context ctx, int layoutId, ViewGroup root, boolean attach) {
        Map<String, Object> tree = builtin(layoutId);
        if (tree == null) {
            // LabRunner has no layout files; any id gives an empty container there.
            if (!LabRuntime.active) return new LinearLayout(ctx);
            tree = LabJson.map(LabRuntime.res.require("layout", layoutId, "Resource ID").value);
        }
        if ("merge".equals(tree.get("tag"))) {
            if (root == null || !attach) throw new InflateException("<merge /> can be used only with a valid ViewGroup root and attachToRoot=true");
            for (Object c : LabJson.list(tree.get("children"))) addTo(ctx, LabJson.map(c), root);
            return root;
        }
        LabAttrs a = attrs(tree);
        View v = build(ctx, tree, a);
        if (root == null) return v;
        ViewGroup.LayoutParams lp = root.generateLayoutParams(a);
        v.labInflatedParams(lp);
        if (!attach) return v;
        root.addView(v, lp);
        return root;
    }

    private static LabAttrs attrs(Map<String, Object> node) {
        return new LabAttrs(LabJson.str(node.get("tag")), LabJson.map(node.get("attrs")));
    }

    private static void addTo(Context ctx, Map<String, Object> node, ViewGroup parent) {
        String tag = LabJson.str(node.get("tag"));
        if (tag.equals("requestFocus") || tag.equals("tag")) return;
        LabAttrs a = attrs(node);
        View v = build(ctx, node, a);
        ViewGroup.LayoutParams lp = parent.generateLayoutParams(a);
        v.labInflatedParams(lp);
        parent.addView(v, -1, lp);
    }

    private static View build(Context ctx, Map<String, Object> node, LabAttrs a) {
        List<Object> children = LabJson.list(node.get("children"));
        View v = create(ctx, a, !children.isEmpty());
        v.labSetTag(a.tag);
        if (v instanceof ViewGroup) for (Object c : children) addTo(ctx, LabJson.map(c), (ViewGroup) v);
        v.labFinishInflate();
        return v;
    }

    private static View create(Context ctx, LabAttrs a, boolean container) {
        String name = a.tag.equals("view") && a.has("class") ? a.get("class") : a.tag;
        Class<? extends View> known = TAGS.containsKey(name) ? TAGS.get(name) : SIMILAR.get(name);
        Class<?> cls = known;
        if (cls == null && name.indexOf('.') > 0) {
            try {
                cls = Class.forName(name);
            } catch (ClassNotFoundException e) {
                cls = null;
            }
        }
        if (cls == null || !View.class.isAssignableFrom(cls) || Modifier.isAbstract(cls.getModifiers())) {
            LabRuntime.warn("Bilinmeyen görünüm: <" + name + ">. Boş bir kutu olarak gösteriliyor.");
            return container ? new FrameLayout(ctx, a) : new View(ctx, a);
        }
        try {
            return (View) cls.getConstructor(Context.class, AttributeSet.class).newInstance(ctx, a);
        } catch (NoSuchMethodException e) {
            throw new InflateException("Error inflating class " + name + ": public " + cls.getSimpleName() + "(Context, AttributeSet) constructor is missing", e);
        } catch (InvocationTargetException e) {
            throw new InflateException("Error inflating class " + name, e.getCause());
        } catch (ReflectiveOperationException e) {
            throw new InflateException("Error inflating class " + name, e);
        }
    }

    private static Map<String, Object> node(String tag, List<Object> children, String... attrs) {
        Map<String, Object> m = new LinkedHashMap<>();
        Map<String, Object> a = new LinkedHashMap<>();
        for (int i = 0; i < attrs.length; i += 2) a.put(attrs[i], attrs[i + 1]);
        m.put("tag", tag);
        m.put("attrs", a);
        m.put("children", children);
        return m;
    }

    /** The android.R.layout rows used with adapters. */
    private static Map<String, Object> builtin(int id) {
        List<Object> none = new ArrayList<>();
        String w = "android:layout_width", h = "android:layout_height", mp = "match_parent", wc = "wrap_content";
        switch (id) {
            case android.R.layout.simple_list_item_2:
            case android.R.layout.two_line_list_item:
            case android.R.layout.simple_list_item_activated_2:
                return node("LinearLayout", Arrays.<Object>asList(
                    node("TextView", none, "android:id", "@android:id/text1", w, mp, h, wc, "android:textSize", "16sp"),
                    node("TextView", none, "android:id", "@android:id/text2", w, mp, h, wc, "android:textSize", "14sp")),
                    w, mp, h, wc, "android:orientation", "vertical", "android:padding", "16dp");
            case android.R.layout.simple_spinner_item:
                return node("TextView", none, "android:id", "@android:id/text1", w, mp, h, wc, "android:textSize", "16sp", "android:maxLines", "1");
            case android.R.layout.simple_list_item_1:
            case android.R.layout.simple_list_item_activated_1:
            case android.R.layout.simple_list_item_checked:
            case android.R.layout.simple_list_item_multiple_choice:
            case android.R.layout.simple_list_item_single_choice:
            case android.R.layout.simple_selectable_list_item:
            case android.R.layout.simple_spinner_dropdown_item:
            case android.R.layout.simple_dropdown_item_1line:
            case android.R.layout.simple_expandable_list_item_1:
            case android.R.layout.select_dialog_item:
            case android.R.layout.select_dialog_singlechoice:
            case android.R.layout.select_dialog_multichoice:
            case android.R.layout.simple_gallery_item:
            case android.R.layout.test_list_item:
                return node("TextView", none, "android:id", "@android:id/text1", w, mp, h, "48dp", "android:textSize", "16sp",
                    "android:gravity", "center_vertical", "android:paddingLeft", "16dp", "android:paddingRight", "16dp");
            default:
                return null;
        }
    }
}
