package androidx.core.content;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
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
    public static final int RECEIVER_VISIBLE_TO_INSTANT_APPS = 1;
    public static final int RECEIVER_EXPORTED = 2;
    public static final int RECEIVER_NOT_EXPORTED = 4;
    public static Intent registerReceiver(Context context, BroadcastReceiver receiver, IntentFilter filter, int flags) { return context.registerReceiver(receiver, filter, flags); }
    public static void startForegroundService(Context context, Intent intent) { context.startForegroundService(intent); }
    public static <T> T getSystemService(Context context, Class<T> serviceClass) { return context.getSystemService(serviceClass); }
    public static String getString(Context context, int resId) { return context.getString(resId); }
    public static java.io.File getDataDir(Context context) { return context.getDataDir(); }
    public static java.io.File[] getExternalFilesDirs(Context context, String type) { return new java.io.File[]{context.getExternalFilesDir(type)}; }
    public static void startActivity(Context context, Intent intent, Bundle options) { context.startActivity(intent, options); }
    public static Executor getMainExecutor(Context context) { return LabRuntime.handler()::post; }
}
