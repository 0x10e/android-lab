package android.graphics.drawable;

import com.lab.LabFormat;

public class ColorDrawable extends Drawable {
    private int color;

    public ColorDrawable() {
    }

    public ColorDrawable(int color) {
        this.color = color;
    }

    public int getColor() { return color; }
    public void setColor(int color) { this.color = color; }
    @Override public String labXml() { return LabFormat.color(color); }
}
