package android.view;

import android.graphics.Canvas;
import android.graphics.Rect;

public interface SurfaceHolder {
    interface Callback {
        void surfaceCreated(SurfaceHolder holder);
        void surfaceChanged(SurfaceHolder holder, int format, int width, int height);
        void surfaceDestroyed(SurfaceHolder holder);
    }

    void addCallback(Callback callback);
    void removeCallback(Callback callback);
    boolean isCreating();
    void setFixedSize(int width, int height);
    void setFormat(int format);
    void setKeepScreenOn(boolean screenOn);
    Canvas lockCanvas();
    Canvas lockCanvas(Rect dirty);
    default Canvas lockHardwareCanvas() { return lockCanvas(); }
    void unlockCanvasAndPost(Canvas canvas);
    Rect getSurfaceFrame();
    Surface getSurface();
}
