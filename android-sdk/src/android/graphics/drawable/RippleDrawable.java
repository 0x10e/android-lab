package android.graphics.drawable;

import android.content.res.ColorStateList;

import java.util.Map;

public class RippleDrawable extends LayerDrawable {
    private final Drawable content;

    RippleDrawable(String ref, Map<String, Object> m) { super(ref, m); content = null; }

    public RippleDrawable(ColorStateList color, Drawable content, Drawable mask) {
        super(new Drawable[]{content == null ? new ColorDrawable(0) : content});
        this.content = content;
    }

    public void setColor(ColorStateList color) { }
    @Override public String labXml() { return content != null ? content.labXml() : super.labXml(); }
}
