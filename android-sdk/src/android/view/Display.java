package android.view;

import android.content.res.Resources;
import android.util.DisplayMetrics;
import com.lab.LabRuntime;

public final class Display {
    public void getMetrics(DisplayMetrics outMetrics) {
        outMetrics.setTo(Resources.getSystem().getDisplayMetrics());
    }

    public void getRealMetrics(DisplayMetrics outMetrics) {
        getMetrics(outMetrics);
    }

    public static final int DEFAULT_DISPLAY = 0;

    public void getSize(android.graphics.Point outSize) { outSize.set(getWidth(), getHeight()); }
    public void getRealSize(android.graphics.Point outSize) { getSize(outSize); }
    public float getRefreshRate() { return 60; }
    public int getDisplayId() { return DEFAULT_DISPLAY; }
    public String getName() { return "Built-in Screen"; }

    public int getWidth() {
        return Resources.getSystem().getDisplayMetrics().widthPixels;
    }

    public int getHeight() {
        return Resources.getSystem().getDisplayMetrics().heightPixels;
    }

    public int getRotation() {
        return LabRuntime.landscape ? 1 : 0;
    }
}
