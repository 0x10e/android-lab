package android.webkit;

import android.content.Context;
import android.util.AttributeSet;
import android.view.ViewGroup;

import java.util.ArrayList;
import java.util.List;

/** Shows no page itself: the address is kept as android:url, inline content as android:html. */
public class WebView extends ViewGroup {
    private final WebSettings settings = WebSettings.labCreate();
    private final List<String> history = new ArrayList<>();
    private WebViewClient client;

    public WebView() { super(); }
    public WebView(Context context) { super(context); }
    public WebView(Context context, AttributeSet attrs) { super(context, attrs); }

    public WebSettings getSettings() { return settings; }
    public void setWebViewClient(WebViewClient client) { this.client = client; }

    public void loadUrl(String url) {
        history.add(url);
        show(url);
    }

    private void show(String url) {
        labAttr("android:html", null);
        labAttr("android:url", url);
        if (client != null) post(() -> client.onPageFinished(this, url));
    }

    public void loadData(String data, String mimeType, String encoding) {
        labAttr("android:url", null);
        labAttr("android:html", data);
    }

    public void loadDataWithBaseURL(String baseUrl, String data, String mimeType, String encoding, String historyUrl) {
        loadData(data, mimeType, encoding);
    }

    public String getUrl() { return history.isEmpty() ? null : history.get(history.size() - 1); }
    public boolean canGoBack() { return history.size() > 1; }

    public void goBack() {
        if (!canGoBack()) return;
        history.remove(history.size() - 1);
        show(getUrl());
    }

    public boolean canGoForward() { return false; }
    public void goForward() { }
    public void reload() { }
}
