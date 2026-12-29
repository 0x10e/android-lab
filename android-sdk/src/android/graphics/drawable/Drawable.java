package android.graphics.drawable;

import com.lab.LabFormat;

/** Drawables are kept as XML notation: a colour or "@drawable/name". */
public abstract class Drawable {
    public abstract String labXml();

    public static final class Named extends Drawable {
        private final String ref;

        public Named(String ref) {
            this.ref = ref;
        }

        @Override public String labXml() { return ref; }
    }

    public static Drawable labParse(String xml) {
        if (xml == null || xml.isEmpty() || xml.equals("@null")) return null;
        Integer c = LabFormat.parseColor(xml);
        return c != null ? new ColorDrawable(c) : new Named(xml);
    }

    public void setTint(int tintColor) { }
    public void setAlpha(int alpha) { }
    public void setBounds(int left, int top, int right, int bottom) { }
    public int getIntrinsicWidth() { return 126; }
    public int getIntrinsicHeight() { return 126; }
}
