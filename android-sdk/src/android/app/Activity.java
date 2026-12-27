package android.app;

import android.content.Context;
import android.os.Bundle;
import android.view.View;
import com.lab.LabHost;

public class Activity extends Context {
    protected void onCreate(Bundle savedInstanceState) {
    }

    public void setContentView(int layoutResID) {
        LabHost.setLayoutId(layoutResID);
    }

    @SuppressWarnings("unchecked")
    public <T extends View> T findViewById(int id) {
        return (T) LabHost.findViewById(id);
    }
}
