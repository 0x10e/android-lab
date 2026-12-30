package android.graphics;

import java.awt.geom.FlatteningPathIterator;
import java.awt.geom.PathIterator;
import java.util.ArrayList;
import java.util.List;

/** Length of a path and the points along it. */
public class PathMeasure {
    /** One list of x, y pairs for each contour. */
    private final List<List<float[]>> contours = new ArrayList<>();
    private int at;

    public PathMeasure() { }
    public PathMeasure(Path path, boolean forceClosed) { setPath(path, forceClosed); }

    public void setPath(Path path, boolean forceClosed) {
        contours.clear();
        at = 0;
        if (path == null) return;
        List<float[]> now = null;
        float[] c = new float[6];
        for (PathIterator it = new FlatteningPathIterator(path.labShape().getPathIterator(null), 0.2); !it.isDone(); it.next()) {
            int k = it.currentSegment(c);
            if (k == PathIterator.SEG_MOVETO) contours.add(now = new ArrayList<>());
            if (now == null) continue;
            now.add(k == PathIterator.SEG_CLOSE ? now.get(0) : new float[]{c[0], c[1]});
        }
        contours.removeIf(l -> l.size() < 2);
        if (forceClosed) for (List<float[]> l : contours) if (l.get(0) != l.get(l.size() - 1)) l.add(l.get(0));
    }

    private static float distance(float[] a, float[] b) { return (float) Math.hypot(b[0] - a[0], b[1] - a[1]); }

    public float getLength() {
        float sum = 0;
        if (at < contours.size()) for (int i = 1; i < contours.get(at).size(); i++) sum += distance(contours.get(at).get(i - 1), contours.get(at).get(i));
        return sum;
    }

    public boolean isClosed() { return at < contours.size() && contours.get(at).get(0) == contours.get(at).get(contours.get(at).size() - 1); }
    public boolean nextContour() { return ++at < contours.size(); }

    public boolean getPosTan(float distance, float[] pos, float[] tan) {
        if (at >= contours.size()) return false;
        List<float[]> l = contours.get(at);
        float left = Math.max(0, Math.min(getLength(), distance));
        for (int i = 1; i < l.size(); i++) {
            float d = distance(l.get(i - 1), l.get(i));
            if ((left > d && i < l.size() - 1) || d == 0) { left -= d; continue; }
            float k = Math.min(1, left / d);
            float dx = l.get(i)[0] - l.get(i - 1)[0], dy = l.get(i)[1] - l.get(i - 1)[1];
            if (pos != null) { pos[0] = l.get(i - 1)[0] + dx * k; pos[1] = l.get(i - 1)[1] + dy * k; }
            if (tan != null) { tan[0] = dx / d; tan[1] = dy / d; }
            return true;
        }
        return false;
    }

    public boolean getSegment(float startD, float stopD, Path dst, boolean startWithMoveTo) {
        if (at >= contours.size() || startD >= stopD) return false;
        List<float[]> l = contours.get(at);
        float[] p = new float[2];
        if (!getPosTan(startD, p, null)) return false;
        if (startWithMoveTo || dst.isEmpty()) dst.moveTo(p[0], p[1]);
        else dst.lineTo(p[0], p[1]);
        float sum = 0;
        for (int i = 1; i < l.size(); i++) {
            sum += distance(l.get(i - 1), l.get(i));
            if (sum > startD && sum < stopD) dst.lineTo(l.get(i)[0], l.get(i)[1]);
        }
        getPosTan(stopD, p, null);
        dst.lineTo(p[0], p[1]);
        return true;
    }
}
