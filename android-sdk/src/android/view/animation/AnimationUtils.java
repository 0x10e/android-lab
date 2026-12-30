package android.view.animation;

import android.content.Context;
import com.lab.LabAttrs;
import com.lab.LabFormat;
import com.lab.LabJson;
import com.lab.LabRuntime;

import java.util.Map;

/** Reads the files in res/anim and the few animations Android has itself. */
public class AnimationUtils {
    public static long currentAnimationTimeMillis() { return android.os.SystemClock.uptimeMillis(); }

    public static Animation loadAnimation(Context context, int id) {
        Animation a = builtin(id);
        return a != null ? a : read(LabJson.map(LabRuntime.res.require("anim", id, "Animation resource ID").value));
    }

    private static Animation builtin(int id) {
        Animation a;
        if (id == android.R.anim.fade_in) a = new AlphaAnimation(0, 1);
        else if (id == android.R.anim.fade_out) a = new AlphaAnimation(1, 0);
        else if (id == android.R.anim.slide_in_left || id == android.R.anim.slide_out_right) {
            boolean in = id == android.R.anim.slide_in_left;
            AnimationSet s = new AnimationSet(false);
            s.addAnimation(new TranslateAnimation(Animation.RELATIVE_TO_PARENT, in ? -0.5f : 0, Animation.RELATIVE_TO_PARENT, in ? 0 : 0.5f, 0, 0, 0, 0));
            s.addAnimation(new AlphaAnimation(in ? 0 : 1, in ? 1 : 0));
            a = s;
        } else return null;
        a.setDuration(300);
        return a;
    }

    public static Animation makeInAnimation(Context c, boolean fromLeft) { return loadAnimation(c, android.R.anim.slide_in_left); }
    public static Animation makeOutAnimation(Context c, boolean toRight) { return loadAnimation(c, android.R.anim.slide_out_right); }

    private static int type(String v) { return v == null || !v.contains("%") ? Animation.ABSOLUTE : v.endsWith("p") ? Animation.RELATIVE_TO_PARENT : Animation.RELATIVE_TO_SELF; }

    private static float value(LabAttrs a, String key, float def) {
        String v = a.get("android:" + key);
        if (v == null) return def;
        if (v.contains("%")) return Float.parseFloat(v.substring(0, v.indexOf('%')).trim()) / 100;
        return Character.isLetter(v.charAt(v.length() - 1)) ? LabFormat.px(v, def) : Float.parseFloat(v);
    }

    private static int type(LabAttrs a, String key) { return type(a.get("android:" + key)); }

    private static Animation read(Map<String, Object> node) {
        LabAttrs a = new LabAttrs(LabJson.str(node.get("tag")), LabJson.map(node.get("attrs")));
        switch (a.tag) {
            case "set": {
                AnimationSet s = new AnimationSet(a.bool("android:shareInterpolator", true));
                for (Object c : LabJson.list(node.get("children"))) s.addAnimation(read(LabJson.map(c)));
                s.labRead(a);
                if (a.has("android:duration")) s.setDuration(a.integer("android:duration", 0));
                return s;
            }
            case "alpha": return new AlphaAnimation(value(a, "fromAlpha", 1), value(a, "toAlpha", 1)).labRead(a);
            case "translate": return new TranslateAnimation(type(a, "fromXDelta"), value(a, "fromXDelta", 0), type(a, "toXDelta"), value(a, "toXDelta", 0),
                type(a, "fromYDelta"), value(a, "fromYDelta", 0), type(a, "toYDelta"), value(a, "toYDelta", 0)).labRead(a);
            case "rotate": return new RotateAnimation(value(a, "fromDegrees", 0), value(a, "toDegrees", 0), type(a, "pivotX"), value(a, "pivotX", 0), type(a, "pivotY"), value(a, "pivotY", 0)).labRead(a);
            case "scale": return new ScaleAnimation(value(a, "fromXScale", 1), value(a, "toXScale", 1), value(a, "fromYScale", 1), value(a, "toYScale", 1),
                type(a, "pivotX"), value(a, "pivotX", 0), type(a, "pivotY"), value(a, "pivotY", 0)).labRead(a);
            default: throw new RuntimeException("Unknown animation name: " + a.tag);
        }
    }

    public static Interpolator loadInterpolator(Context context, int id) { return labInterpolator(LabRuntime.res.ref(id)); }

    public static Interpolator labInterpolator(String ref) {
        String n = ref == null ? "" : ref.substring(ref.lastIndexOf('/') + 1);
        switch (n) {
            case "linear_interpolator": case "linear": return new LinearInterpolator();
            case "accelerate_interpolator": case "accelerate_quad": return new AccelerateInterpolator();
            case "decelerate_interpolator": case "decelerate_quad": return new DecelerateInterpolator();
            case "accelerate_cubic": return new AccelerateInterpolator(1.5f);
            case "decelerate_cubic": return new DecelerateInterpolator(1.5f);
            case "anticipate_interpolator": case "anticipate": return new AnticipateInterpolator();
            case "overshoot_interpolator": case "overshoot": return new OvershootInterpolator();
            case "anticipate_overshoot_interpolator": case "anticipate_overshoot": return new AnticipateOvershootInterpolator();
            case "bounce_interpolator": case "bounce": return new BounceInterpolator();
            case "cycle_interpolator": case "cycle": return new CycleInterpolator(1);
            case "fast_out_slow_in": return new PathInterpolator(0.4f, 0, 0.2f, 1);
            default: return new AccelerateDecelerateInterpolator();
        }
    }
}
