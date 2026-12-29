package androidx.appcompat.app;

public class ActionBar {
    private final android.app.ActionBar bar;

    ActionBar(android.app.ActionBar bar) {
        this.bar = bar;
    }

    public void setTitle(CharSequence title) {
        bar.setTitle(title);
    }

    public void setTitle(int resId) {
        bar.setTitle(resId);
    }

    public CharSequence getTitle() {
        return bar.getTitle();
    }

    public void setSubtitle(CharSequence subtitle) {
        bar.setSubtitle(subtitle);
    }

    public void setDisplayHomeAsUpEnabled(boolean show) {
        bar.setDisplayHomeAsUpEnabled(show);
    }

    public void show() {
        bar.show();
    }

    public void hide() {
        bar.hide();
    }
}
