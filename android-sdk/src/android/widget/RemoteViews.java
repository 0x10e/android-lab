package android.widget;

import android.app.PendingIntent;
import android.graphics.Bitmap;
import android.os.Parcel;
import android.os.Parcelable;

/** Layouts for widgets on the home screen; the virtual phone does not show those. */
public class RemoteViews implements Parcelable {
    private final String packageName;
    private final int layoutId;

    public RemoteViews(String packageName, int layoutId) { this.packageName = packageName; this.layoutId = layoutId; }
    public String getPackage() { return packageName; }
    public int getLayoutId() { return layoutId; }
    public void setTextViewText(int viewId, CharSequence text) { }
    public void setTextColor(int viewId, int color) { }
    public void setImageViewResource(int viewId, int srcId) { }
    public void setImageViewBitmap(int viewId, Bitmap bitmap) { }
    public void setViewVisibility(int viewId, int visibility) { }
    public void setProgressBar(int viewId, int max, int progress, boolean indeterminate) { }
    public void setInt(int viewId, String methodName, int value) { }
    public void setOnClickPendingIntent(int viewId, PendingIntent pendingIntent) { }
    @Override public int describeContents() { return 0; }
    @Override public void writeToParcel(Parcel dest, int flags) { }
}
