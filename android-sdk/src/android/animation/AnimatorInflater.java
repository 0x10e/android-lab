package android.animation;

import android.content.Context;
import android.view.animation.AnimationUtils;
import com.lab.LabAttrs;
import com.lab.LabFormat;
import com.lab.LabJson;
import com.lab.LabRuntime;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/** Reads the files in res/animator. */
public class AnimatorInflater {
    public static Animator loadAnimator(Context context, int id) {
        return read(LabJson.map(LabRuntime.res.require("animator", id, "Resource ID").value));
    }

    private static Animator read(Map<String, Object> node) {
        LabAttrs a = new LabAttrs(LabJson.str(node.get("tag")), LabJson.map(node.get("attrs")));
        List<Object> children = LabJson.list(node.get("children"));
        if (a.tag.equals("set")) {
            AnimatorSet set = new AnimatorSet();
            List<Animator> all = new ArrayList<>();
            for (Object c : children) all.add(read(LabJson.map(c)));
            if ("sequentially".equals(a.get("android:ordering"))) set.playSequentially(all);
            else set.playTogether(all);
            return set;
        }
        ValueAnimator v = a.tag.equals("objectAnimator") ? new ObjectAnimator() : new ValueAnimator();
        if (children.isEmpty()) v.setValues(values(a));
        else {
            List<PropertyValuesHolder> all = new ArrayList<>();
            for (Object c : children) { Map<String, Object> m = LabJson.map(c); all.add(values(new LabAttrs(LabJson.str(m.get("tag")), LabJson.map(m.get("attrs"))))); }
            v.setValues(all.toArray(new PropertyValuesHolder[0]));
        }
        v.setDuration(a.integer("android:duration", 300));
        v.setStartDelay(a.integer("android:startOffset", 0));
        v.setRepeatCount("infinite".equals(a.get("android:repeatCount")) ? ValueAnimator.INFINITE : a.integer("android:repeatCount", 0));
        v.setRepeatMode("reverse".equals(a.get("android:repeatMode")) ? ValueAnimator.REVERSE : ValueAnimator.RESTART);
        if (a.has("android:interpolator")) v.setInterpolator(AnimationUtils.labInterpolator(a.get("android:interpolator")));
        return v;
    }

    private static PropertyValuesHolder values(LabAttrs a) {
        String name = a.has("android:propertyName") ? a.get("android:propertyName") : "";
        String to = a.get("android:valueTo"), from = a.get("android:valueFrom");
        String type = a.has("android:valueType") ? a.get("android:valueType") : LabFormat.parseColor(to) != null ? "colorType" : "floatType";
        if (type.equals("floatType")) {
            float t = LabFormat.px(to, 0) / (to != null && Character.isLetter(to.charAt(to.length() - 1)) ? 1 : LabFormat.DENSITY);
            if (from == null) return PropertyValuesHolder.ofFloat(name, t);
            return PropertyValuesHolder.ofFloat(name, LabFormat.px(from, 0) / (Character.isLetter(from.charAt(from.length() - 1)) ? 1 : LabFormat.DENSITY), t);
        }
        Integer t = LabFormat.parseColor(to), f = LabFormat.parseColor(from);
        if (t == null) t = LabJson.integer(to, 0);
        if (f == null && from != null) f = LabJson.integer(from, 0);
        PropertyValuesHolder h = f == null ? PropertyValuesHolder.ofInt(name, t) : PropertyValuesHolder.ofInt(name, f, t);
        if (type.equals("colorType")) h.setEvaluator(new ArgbEvaluator());
        return h;
    }
}
