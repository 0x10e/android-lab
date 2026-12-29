package android.webkit;

public abstract class WebSettings {
    public static WebSettings labCreate() {
        return new WebSettings() {
            private boolean js;
            @Override public void setJavaScriptEnabled(boolean flag) { js = flag; }
            @Override public boolean getJavaScriptEnabled() { return js; }
        };
    }

    public abstract void setJavaScriptEnabled(boolean flag);
    public abstract boolean getJavaScriptEnabled();
    public void setBuiltInZoomControls(boolean enabled) { }
    public void setDisplayZoomControls(boolean enabled) { }
    public void setSupportZoom(boolean support) { }
    public void setDomStorageEnabled(boolean flag) { }
    public void setLoadWithOverviewMode(boolean overview) { }
    public void setUseWideViewPort(boolean use) { }
}
