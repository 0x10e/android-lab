package androidx.core.content;

import android.content.Context;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.drawable.Drawable;
import android.os.Bundle;
import com.lab.LabRuntime;

import java.util.concurrent.Executor;

public class ContextCompat {
    public static int getColor(Context context, int id) { return context.getColor(id); }
    public static ColorStateList getColorStateList(Context context, int id) { return context.getColorStateList(id); }
    public static Drawable getDrawable(Context context, int id) { return context.getDrawable(id); }
    public static int checkSelfPermission(Context context, String permission) { return context.checkSelfPermission(permission); }
    public static void startActivity(Context context, Intent intent, Bundle options) { context.startActivity(intent, options); }
    public static Executor getMainExecutor(Context context) { return LabRuntime.handler()::post; }
}
