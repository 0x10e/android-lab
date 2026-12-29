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
