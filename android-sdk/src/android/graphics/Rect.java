package android.graphics;

public final class Rect {
    public int left;
    public int top;
    public int right;
    public int bottom;

    public Rect() { }
    public Rect(int left, int top, int right, int bottom) { set(left, top, right, bottom); }
    public Rect(Rect r) { if (r != null) set(r); }
    public void set(int left, int top, int right, int bottom) { this.left = left; this.top = top; this.right = right; this.bottom = bottom; }
    public void set(Rect r) { set(r.left, r.top, r.right, r.bottom); }
    public void setEmpty() { set(0, 0, 0, 0); }
    public boolean isEmpty() { return left >= right || top >= bottom; }
    public int width() { return right - left; }
    public int height() { return bottom - top; }
    public int centerX() { return (left + right) >> 1; }
    public int centerY() { return (top + bottom) >> 1; }
    public float exactCenterX() { return (left + right) * 0.5f; }
    public float exactCenterY() { return (top + bottom) * 0.5f; }
    public void offset(int dx, int dy) { set(left + dx, top + dy, right + dx, bottom + dy); }
    public void offsetTo(int newLeft, int newTop) { set(newLeft, newTop, newLeft + width(), newTop + height()); }
    public void inset(int dx, int dy) { set(left + dx, top + dy, right - dx, bottom - dy); }
    public boolean contains(int x, int y) { return !isEmpty() && x >= left && x < right && y >= top && y < bottom; }
    public boolean contains(int l, int t, int r, int b) { return !isEmpty() && left <= l && top <= t && right >= r && bottom >= b; }
    public boolean contains(Rect r) { return contains(r.left, r.top, r.right, r.bottom); }
    public boolean intersects(int l, int t, int r, int b) { return left < r && l < right && top < b && t < bottom; }
    public static boolean intersects(Rect a, Rect b) { return a.intersects(b.left, b.top, b.right, b.bottom); }

    public boolean intersect(int l, int t, int r, int b) {
        if (!intersects(l, t, r, b)) return false;
        set(Math.max(left, l), Math.max(top, t), Math.min(right, r), Math.min(bottom, b));
        return true;
    }

    public boolean intersect(Rect r) { return intersect(r.left, r.top, r.right, r.bottom); }
    public boolean setIntersect(Rect a, Rect b) { if (!intersects(a, b)) return false; set(a); return intersect(b); }

    public void union(int l, int t, int r, int b) {
        if (l >= r || t >= b) return;
        if (isEmpty()) set(l, t, r, b);
        else set(Math.min(left, l), Math.min(top, t), Math.max(right, r), Math.max(bottom, b));
    }

    public void union(Rect r) { union(r.left, r.top, r.right, r.bottom); }
    public void union(int x, int y) { set(Math.min(left, x), Math.min(top, y), Math.max(right, x), Math.max(bottom, y)); }
    public void sort() { set(Math.min(left, right), Math.min(top, bottom), Math.max(left, right), Math.max(top, bottom)); }
    @Override public boolean equals(Object o) { return o instanceof Rect && ((Rect) o).left == left && ((Rect) o).top == top && ((Rect) o).right == right && ((Rect) o).bottom == bottom; }
    @Override public int hashCode() { return ((left * 31 + top) * 31 + right) * 31 + bottom; }
    @Override public String toString() { return "Rect(" + left + ", " + top + " - " + right + ", " + bottom + ")"; }
    public String toShortString() { return "[" + left + "," + top + "][" + right + "," + bottom + "]"; }
}
