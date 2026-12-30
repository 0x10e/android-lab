package com.lab;

import android.os.NetworkOnMainThreadException;
import android.os.StrictMode;

import java.io.IOException;
import java.net.Proxy;
import java.net.ProxySelector;
import java.net.SocketAddress;
import java.net.URI;
import java.util.List;
import java.util.Map;

/** The rules Android has for network connections, checked at the moment a connection is opened. */
public final class LabNetwork extends ProxySelector {
    private static final String INTERNET = "android.permission.INTERNET";
    private static ProxySelector direct;
    private static boolean plainText = true;
    private static List<Object> plainHosts;

    private LabNetwork() {}

    static void init(Map<String, Object> spec) {
        System.setProperty("http.agent", "Dalvik/2.1.0 (Linux; U; Android " + android.os.Build.VERSION.RELEASE + "; Android Lab)");
        plainText = !Boolean.FALSE.equals(spec.get("cleartext"));
        plainHosts = LabJson.list(spec.get("cleartextHosts"));
        direct = ProxySelector.getDefault();
        ProxySelector.setDefault(new LabNetwork());
    }

    @Override
    public List<Proxy> select(URI uri) {
        String host = uri.getHost();
        if (Thread.currentThread() == LabRuntime.uiThread && !StrictMode.labAllowsNetwork()) throw new NetworkOnMainThreadException();
        if (!LabPermissions.granted(INTERNET)) throw new SecurityException("Permission denied (missing INTERNET permission?)");
        if ("http".equals(uri.getScheme()) && !plainText && host != null && !allowed(host)) throw LabRuntime.<RuntimeException>sneaky(new IOException("Cleartext HTTP traffic to " + host + " not permitted"));
        if ("10.0.2.2".equals(host)) LabRuntime.warn("10.0.2.2 is this computer only inside the Android emulator; on the virtual phone use localhost / 10.0.2.2 yalnızca Android emülatöründe bu bilgisayardır; sanal telefonda localhost kullan");
        return direct == null ? List.of(Proxy.NO_PROXY) : direct.select(uri);
    }

    /** May this host be reached without https? */
    public static boolean plain(String host) { return plainText || host != null && allowed(host); }

    private static boolean allowed(String host) {
        for (Object h : plainHosts) if (host.equalsIgnoreCase(LabJson.str(h)) || host.toLowerCase().endsWith("." + LabJson.str(h).toLowerCase())) return true;
        return false;
    }

    @Override public void connectFailed(URI uri, SocketAddress address, IOException e) { if (direct != null) direct.connectFailed(uri, address, e); }
}
