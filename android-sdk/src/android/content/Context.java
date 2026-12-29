package android.content;

import com.lab.LabHost;

public class Context {
    public static final int MODE_PRIVATE = 0;

    public Context getApplicationContext() {
        return this;
    }

    public Context getBaseContext() {
        return this;
    }

    public SharedPreferences getSharedPreferences(String name, int mode) {
        return LabHost.getSharedPreferences(name);
    }

    public String getString(int resId) {
        return LabHost.getStringResource(resId);
    }

    public void startActivity(Intent intent) {
        LabHost.recordStartActivity(intent);
    }
}
