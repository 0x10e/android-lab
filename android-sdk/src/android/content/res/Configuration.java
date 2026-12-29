package android.content.res;

import com.lab.LabRuntime;

import java.util.Locale;

public final class Configuration {
    public static final int ORIENTATION_UNDEFINED = 0;
    public static final int ORIENTATION_PORTRAIT = 1;
    public static final int ORIENTATION_LANDSCAPE = 2;
    public static final int UI_MODE_NIGHT_MASK = 48;
    public static final int UI_MODE_NIGHT_NO = 16;
    public static final int UI_MODE_NIGHT_YES = 32;

    public int orientation = LabRuntime.landscape ? ORIENTATION_LANDSCAPE : ORIENTATION_PORTRAIT;
    public Locale locale = Locale.getDefault();
    public float fontScale = 1f;
    public int uiMode = 1 | UI_MODE_NIGHT_NO;
    public int densityDpi = 420;
    public int screenWidthDp = LabRuntime.landscape ? 914 : 411;
    public int screenHeightDp = LabRuntime.landscape ? 411 : 914;
}
