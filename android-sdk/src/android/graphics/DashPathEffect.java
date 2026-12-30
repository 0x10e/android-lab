package android.graphics;

public class DashPathEffect extends PathEffect {
    public final float[] labIntervals;
    public final float labPhase;

    public DashPathEffect(float[] intervals, float phase) {
        if (intervals.length < 2) throw new ArrayIndexOutOfBoundsException();
        labIntervals = intervals.clone();
        labPhase = phase;
    }
}
