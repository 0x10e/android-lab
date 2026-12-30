package androidx.core.view;

import android.content.Context;
import android.os.Handler;
import android.view.GestureDetector;
import android.view.MotionEvent;

public final class GestureDetectorCompat {
    private final GestureDetector detector;

    public GestureDetectorCompat(Context context, GestureDetector.OnGestureListener listener) { this(context, listener, null); }
    public GestureDetectorCompat(Context context, GestureDetector.OnGestureListener listener, Handler handler) { detector = new GestureDetector(context, listener, handler); }
    public boolean onTouchEvent(MotionEvent event) { return detector.onTouchEvent(event); }
    public void setIsLongpressEnabled(boolean enabled) { detector.setIsLongpressEnabled(enabled); }
    public boolean isLongpressEnabled() { return detector.isLongpressEnabled(); }
    public void setOnDoubleTapListener(GestureDetector.OnDoubleTapListener listener) { detector.setOnDoubleTapListener(listener); }
}
