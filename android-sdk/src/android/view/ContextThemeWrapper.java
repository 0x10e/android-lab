package android.view;

import android.content.Context;
import android.content.ContextWrapper;
import android.content.res.Configuration;
import android.content.res.Resources;

public class ContextThemeWrapper extends ContextWrapper {
    private Resources.Theme theme;
    private int themeId;

    public ContextThemeWrapper() { super(null); }

    public ContextThemeWrapper(Context base, int themeResId) {
        super(base);
        themeId = themeResId;
    }

    public ContextThemeWrapper(Context base, Resources.Theme theme) {
        super(base);
        this.theme = theme;
    }

    public void applyOverrideConfiguration(Configuration overrideConfiguration) { }

    public void setTheme(int resid) {
        themeId = resid;
        theme = null;
    }

    @Override
    public Resources.Theme getTheme() {
        if (theme == null) {
            theme = getResources().newTheme();
            if (themeId != 0) theme.applyStyle(themeId, true);
        }
        return theme;
    }
}
