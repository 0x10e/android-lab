package androidx.core.graphics;

import android.graphics.Path;

/** Reads the path notation of vector files ("M12,2L2,7l10,5z"). */
public final class PathParser {
    private final String s;
    private int i;

    private PathParser(String s) { this.s = s; }

    public static Path createPathFromPathData(String pathData) {
        return new PathParser(pathData == null ? "" : pathData).read();
    }

    private void space() {
        while (i < s.length() && (s.charAt(i) == ',' || Character.isWhitespace(s.charAt(i)))) i++;
    }

    private boolean number() {
        space();
        return i < s.length() && ("+-.".indexOf(s.charAt(i)) >= 0 || Character.isDigit(s.charAt(i)));
    }

    private float next() {
        space();
        int start = i;
        boolean dot = false, exp = false;
        for (; i < s.length(); i++) {
            char c = s.charAt(i);
            if (Character.isDigit(c)) continue;
            if ((c == '-' || c == '+') && (i == start || "eE".indexOf(s.charAt(i - 1)) >= 0)) continue;
            if (c == '.' && !dot && !exp) dot = true;
            else if ((c == 'e' || c == 'E') && !exp && i > start) exp = true;
            else break;
        }
        try {
            return Float.parseFloat(s.substring(start, i));
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Wrong pathData at " + start + ": " + s);
        }
    }

    /** The two flags of an arc may be written without a space: "a1,1 0 012,2". */
    private boolean flag() {
        space();
        if (i < s.length() && (s.charAt(i) == '0' || s.charAt(i) == '1')) return s.charAt(i++) == '1';
        return next() != 0;
    }

    private Path read() {
        Path p = new Path();
        float x = 0, y = 0, startX = 0, startY = 0, cx = 0, cy = 0;
        char before = 0;
        for (space(); i < s.length(); space()) {
            char cmd = s.charAt(i++);
            if ("MmLlHhVvCcSsQqTtAaZz".indexOf(cmd) < 0) throw new IllegalArgumentException("Wrong pathData at " + (i - 1) + ": " + s);
            char big = Character.toUpperCase(cmd);
            if (big == 'Z') {
                p.close();
                x = startX;
                y = startY;
                before = 'Z';
                continue;
            }
            boolean first = true;
            do {
                float ox = cmd == big ? 0 : x, oy = cmd == big ? 0 : y;
                if (before == 'Z' && big != 'M') p.moveTo(x, y);
                float x1, y1, x2, y2;
                switch (big) {
                    case 'M':
                        x = ox + next(); y = oy + next();
                        if (first) { p.moveTo(x, y); startX = x; startY = y; } else p.lineTo(x, y);
                        break;
                    case 'L': x = ox + next(); y = oy + next(); p.lineTo(x, y); break;
                    case 'H': x = ox + next(); p.lineTo(x, y); break;
                    case 'V': y = oy + next(); p.lineTo(x, y); break;
                    case 'C':
                    case 'S':
                        if (big == 'C') { x1 = ox + next(); y1 = oy + next(); }
                        else { boolean smooth = before == 'C' || before == 'S'; x1 = smooth ? 2 * x - cx : x; y1 = smooth ? 2 * y - cy : y; }
                        x2 = ox + next(); y2 = oy + next();
                        x = ox + next(); y = oy + next();
                        p.cubicTo(x1, y1, x2, y2, x, y);
                        cx = x2; cy = y2;
                        break;
                    case 'Q':
                    case 'T':
                        if (big == 'Q') { x1 = ox + next(); y1 = oy + next(); }
                        else { boolean smooth = before == 'Q' || before == 'T'; x1 = smooth ? 2 * x - cx : x; y1 = smooth ? 2 * y - cy : y; }
                        x = ox + next(); y = oy + next();
                        p.quadTo(x1, y1, x, y);
                        cx = x1; cy = y1;
                        break;
                    default:
                        float rx = Math.abs(next()), ry = Math.abs(next()), turn = next();
                        boolean large = flag(), sweep = flag();
                        float fromX = x, fromY = y;
                        x = ox + next(); y = oy + next();
                        arc(p, fromX, fromY, x, y, rx, ry, Math.toRadians(turn), large, sweep);
                }
                before = big;
                first = false;
            } while (number());
        }
        return p;
    }

    /** An arc of an ellipse as curves, as the SVG standard describes it. */
    private static void arc(Path p, double x0, double y0, double x, double y, double rx, double ry, double turn, boolean large, boolean sweep) {
        if (x0 == x && y0 == y) return;
        if (rx == 0 || ry == 0) { p.lineTo((float) x, (float) y); return; }
        double cos = Math.cos(turn), sin = Math.sin(turn);
        double dx = (x0 - x) / 2, dy = (y0 - y) / 2;
        double ax = cos * dx + sin * dy, ay = cos * dy - sin * dx;
        double fit = ax * ax / (rx * rx) + ay * ay / (ry * ry);
        if (fit > 1) { rx *= Math.sqrt(fit); ry *= Math.sqrt(fit); }
        double down = rx * rx * ay * ay + ry * ry * ax * ax;
        double k = Math.sqrt(Math.max(0, (rx * rx * ry * ry - down) / down)) * (large == sweep ? -1 : 1);
        double bx = k * rx * ay / ry, by = -k * ry * ax / rx;
        double mx = cos * bx - sin * by + (x0 + x) / 2, my = sin * bx + cos * by + (y0 + y) / 2;
        double from = Math.atan2((ay - by) / ry, (ax - bx) / rx);
        double angle = Math.atan2((-ay - by) / ry, (-ax - bx) / rx) - from;
        if (sweep && angle < 0) angle += 2 * Math.PI;
        if (!sweep && angle > 0) angle -= 2 * Math.PI;
        int parts = (int) Math.ceil(Math.abs(angle) / (Math.PI / 2) - 1e-9);
        double step = angle / parts, h = 4 / 3.0 * Math.tan(step / 4);
        for (int n = 0; n < parts; n++) {
            double a = from + n * step, b = a + step;
            double ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
            double px = rx * (ca - h * sa), py = ry * (sa + h * ca), qx = rx * (cb + h * sb), qy = ry * (sb - h * cb), ex = rx * cb, ey = ry * sb;
            boolean last = n == parts - 1;
            p.cubicTo((float) (cos * px - sin * py + mx), (float) (sin * px + cos * py + my), (float) (cos * qx - sin * qy + mx), (float) (sin * qx + cos * qy + my),
                (float) (last ? x : cos * ex - sin * ey + mx), (float) (last ? y : sin * ex + cos * ey + my));
        }
    }
}
