package android.widget;

import android.view.View;

public class ImageView extends View {
    private int imageResource = 0;
    private String contentDescription = "";

    public void setImageResource(int resId) {
        this.imageResource = resId;
    }

    public int getImageResource() {
        return imageResource;
    }

    public void setContentDescription(CharSequence desc) {
        this.contentDescription = desc == null ? "" : desc.toString();
    }

    public CharSequence getContentDescription() {
        return contentDescription;
    }
}
