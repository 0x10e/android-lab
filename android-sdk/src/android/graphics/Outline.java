package android.graphics;

public final class Outline {
    private Rect rect;
    private float radius;
    private float alpha;

    public Outline() { }
    public Outline(Outline src) { set(src); }
    public void set(Outline src) { rect = src.rect == null ? null : new Rect(src.rect); radius = src.radius; alpha = src.alpha; }
    public void setEmpty() { rect = null; radius = 0; }
    public boolean isEmpty() { return rect == null; }
    public boolean canClip() { return true; }
    public void setAlpha(float alpha) { this.alpha = alpha; }
    public float getAlpha() { return alpha; }
    public void setRect(int left, int top, int right, int bottom) { setRoundRect(left, top, right, bottom, 0); }
    public void setRect(Rect r) { setRect(r.left, r.top, r.right, r.bottom); }
    public void setRoundRect(int left, int top, int right, int bottom, float radius) { rect = new Rect(left, top, right, bottom); this.radius = radius; }
    public void setRoundRect(Rect r, float radius) { setRoundRect(r.left, r.top, r.right, r.bottom, radius); }
    public void setOval(int left, int top, int right, int bottom) { setRoundRect(left, top, right, bottom, Math.min(right - left, bottom - top) / 2f); }
    public void setOval(Rect r) { setOval(r.left, r.top, r.right, r.bottom); }
    public boolean getRect(Rect out) { if (rect == null) return false; out.set(rect); return true; }
    public float getRadius() { return radius; }
}
