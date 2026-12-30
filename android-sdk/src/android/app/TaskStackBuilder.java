package android.app;

import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import com.lab.LabRuntime;

import java.util.ArrayList;
import java.util.List;

public class TaskStackBuilder {
    private final Context context;
    private final List<Intent> intents = new ArrayList<>();

    private TaskStackBuilder(Context context) { this.context = context; }
    public static TaskStackBuilder create(Context context) { return new TaskStackBuilder(context); }

    public TaskStackBuilder addNextIntent(Intent nextIntent) { intents.add(nextIntent); return this; }

    public TaskStackBuilder addParentStack(Class<?> sourceActivityClass) {
        int at = intents.size();
        for (String p = LabRuntime.parentOf(sourceActivityClass.getName()); p != null; p = LabRuntime.parentOf(p)) intents.add(at, new Intent().setClassName(context, p));
        return this;
    }

    public TaskStackBuilder addNextIntentWithParentStack(Intent nextIntent) {
        for (String p = LabRuntime.parentOf(nextIntent.getTargetClassName()); p != null; p = LabRuntime.parentOf(p)) intents.add(0, new Intent().setClassName(context, p));
        return addNextIntent(nextIntent);
    }

    public int getIntentCount() { return intents.size(); }
    public Intent[] getIntents() { return intents.toArray(new Intent[0]); }
    public PendingIntent getPendingIntent(int requestCode, int flags) { return getPendingIntent(requestCode, flags, null); }

    public PendingIntent getPendingIntent(int requestCode, int flags, Bundle options) {
        if (intents.isEmpty()) throw new IllegalStateException("No intents added to TaskStackBuilder; cannot getPendingIntent");
        Intent[] all = getIntents();
        all[0] = new Intent(all[0]).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        return PendingIntent.getActivities(context, requestCode, all, flags);
    }

    public void startActivities() { for (Intent i : intents) context.startActivity(new Intent(i).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
}
