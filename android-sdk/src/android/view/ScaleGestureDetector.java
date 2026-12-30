package android.view;

import android.content.Context;
import com.lab.LabRuntime;

/** Needs two fingers; the virtual phone has one, so the listener is never called there. */
public class ScaleGestureDetector {
    public interface OnScaleGestureListener {
        boolean onScale(ScaleGestureDetector detector);
        boolean onScaleBegin(ScaleGestureDetector detector);
        void onScaleEnd(ScaleGestureDetector detector);
    }

    public static class SimpleOnScaleGestureListener implements OnScaleGestureListener {
        @Override public boolean onScale(ScaleGestureDetector detector) { return false; }
        @Override public boolean onScaleBegin(ScaleGestureDetector detector) { return true; }
        @Override public void onScaleEnd(ScaleGestureDetector detector) { }
    }

    public ScaleGestureDetector(Context context, OnScaleGestureListener listener) {
        LabRuntime.warn("Pinching needs two fingers: try ScaleGestureDetector on a phone or an emulator / İki parmak gerekiyor, ScaleGestureDetector'ı telefonda veya emülatörde dene.");
    }

    public boolean onTouchEvent(MotionEvent event) { return true; }
    public float getScaleFactor() { return 1; }
    public float getFocusX() { return 0; }
    public float getFocusY() { return 0; }
    public float getCurrentSpan() { return 0; }
    public float getPreviousSpan() { return 0; }
    public boolean isInProgress() { return false; }
}
