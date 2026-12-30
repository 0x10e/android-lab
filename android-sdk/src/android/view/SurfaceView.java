package android.view;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.util.AttributeSet;
import com.lab.LabPen;
import com.lab.LabRuntime;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.locks.ReentrantLock;

/** A surface that a thread of the app draws on. */
public class SurfaceView extends View {
    private final List<SurfaceHolder.Callback> callbacks = new ArrayList<>();
    private final ReentrantLock lock = new ReentrantLock();
    private final Surface surface = new Surface(this::ready);
    private LabPen pen;
    private volatile int width, height;
    private volatile boolean created;
    private volatile String shown;
    private long lastPost;

    private final SurfaceHolder holder = new SurfaceHolder() {
        @Override public void addCallback(Callback callback) { synchronized (callbacks) { if (!callbacks.contains(callback)) callbacks.add(callback); } }
        @Override public void removeCallback(Callback callback) { synchronized (callbacks) { callbacks.remove(callback); } }
        @Override public boolean isCreating() { return !created; }
        @Override public void setFixedSize(int width, int height) { }
        @Override public void setFormat(int format) { }
        @Override public void setKeepScreenOn(boolean screenOn) { }
        @Override public Canvas lockCanvas(Rect dirty) { return lockCanvas(); }

        @Override
        public Canvas lockCanvas() {
            if (!ready()) return null;
            lock.lock();
            pen = new LabPen();
            return Canvas.labRecord(pen, width, height);
        }

        @Override
        public void unlockCanvasAndPost(Canvas canvas) {
            if (!lock.isHeldByCurrentThread()) throw new IllegalStateException("Surface has already been released or was not locked.");
            String next = pen.json(width, height);
            pen = null;
            lock.unlock();
            shown = next;
            LabRuntime.redraw();
            // A real screen takes sixty pictures a second and makes the thread wait for its turn.
            long wait = lastPost + 16 - android.os.SystemClock.uptimeMillis();
            if (wait > 0 && Thread.currentThread() != LabRuntime.uiThread) android.os.SystemClock.sleep(wait);
            lastPost = android.os.SystemClock.uptimeMillis();
        }

        @Override public Rect getSurfaceFrame() { return new Rect(0, 0, width, height); }
        @Override public Surface getSurface() { return surface; }
    };

    public SurfaceView(Context context) { this(context, null); }
    public SurfaceView(Context context, AttributeSet attrs) { super(context, attrs); }
    public SurfaceView(Context context, AttributeSet attrs, int defStyleAttr, int defStyleRes) { this(context, attrs, defStyleAttr); }
    public SurfaceView(Context context, AttributeSet attrs, int defStyleAttr) { this(context, attrs); }

    private boolean ready() { return created && !LabRuntime.background; }

    public SurfaceHolder getHolder() { return holder; }
    public void setZOrderOnTop(boolean onTop) { }
    public void setZOrderMediaOverlay(boolean isMediaOverlay) { }

    private List<SurfaceHolder.Callback> each() { synchronized (callbacks) { return new ArrayList<>(callbacks); } }

    /** The surface exists only while the view is visible on the screen. */
    @Override
    public final boolean labSurface(boolean visible) {
        boolean on = visible && getWidth() > 0 && getHeight() > 0;
        if (on && (!created || width != getWidth() || height != getHeight())) {
            boolean fresh = !created;
            width = getWidth();
            height = getHeight();
            created = true;
            if (fresh) for (SurfaceHolder.Callback c : each()) c.surfaceCreated(holder);
            for (SurfaceHolder.Callback c : each()) c.surfaceChanged(holder, PixelFormat.RGBA_8888, width, height);
            return true;
        }
        if (!on && created) {
            for (SurfaceHolder.Callback c : each()) c.surfaceDestroyed(holder);
            created = false;
            shown = null;
            return true;
        }
        return false;
    }

    @Override protected String labDrawing(int w, int h) { return shown; }
}
