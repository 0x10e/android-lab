package android.app;

import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import com.lab.LabHost;

public class Activity extends Context {
    private Intent currentIntent = new Intent();

    protected void onCreate(Bundle savedInstanceState) {
    }

    protected void onStart() {
    }

    protected void onResume() {
    }

    public void setContentView(int layoutResID) {
        LabHost.setLayoutId(layoutResID);
    }

    public void setTitle(CharSequence title) {
        LabHost.setActivityTitle(title == null ? "" : title.toString());
    }

    public void setTitle(int titleId) {
        LabHost.setActivityTitle(getString(titleId));
    }

    public Intent getIntent() {
        return currentIntent;
    }

    public void setIntent(Intent newIntent) {
        this.currentIntent = newIntent != null ? newIntent : new Intent();
    }

    public void finish() {
        LabHost.recordFinish();
    }

    @SuppressWarnings("unchecked")
    public <T extends View> T findViewById(int id) {
        return (T) LabHost.findViewById(id);
    }
}
