package androidx.core.app;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;

public final class TaskStackBuilder {
    private final android.app.TaskStackBuilder real;
    private TaskStackBuilder(Context context) { real = android.app.TaskStackBuilder.create(context); }
    public static TaskStackBuilder create(Context context) { return new TaskStackBuilder(context); }
    public TaskStackBuilder addNextIntent(Intent nextIntent) { real.addNextIntent(nextIntent); return this; }
    public TaskStackBuilder addNextIntentWithParentStack(Intent nextIntent) { real.addNextIntentWithParentStack(nextIntent); return this; }
    public TaskStackBuilder addParentStack(Class<?> sourceActivityClass) { real.addParentStack(sourceActivityClass); return this; }
    public int getIntentCount() { return real.getIntentCount(); }
    public PendingIntent getPendingIntent(int requestCode, int flags) { return real.getPendingIntent(requestCode, flags); }
    public void startActivities() { real.startActivities(); }
}
