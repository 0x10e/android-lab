package android.net;

import android.os.Handler;
import com.lab.LabPermissions;
import com.lab.LabRuntime;

import java.net.NetworkInterface;
import java.net.SocketException;
import java.util.Enumeration;

/** The network of this computer, shown to the app as Wi-Fi. */
public class ConnectivityManager {
    public static final int TYPE_MOBILE = 0;
    public static final int TYPE_WIFI = 1;
    public static final String CONNECTIVITY_ACTION = "android.net.conn.CONNECTIVITY_CHANGE";
    private static final Network NETWORK = new Network();

    public static class NetworkCallback {
        public void onAvailable(Network network) { }
        public void onLosing(Network network, int maxMsToLive) { }
        public void onLost(Network network) { }
        public void onUnavailable() { }
        public void onCapabilitiesChanged(Network network, NetworkCapabilities networkCapabilities) { }
    }

    private static boolean online() {
        try {
            for (Enumeration<NetworkInterface> e = NetworkInterface.getNetworkInterfaces(); e.hasMoreElements(); ) {
                NetworkInterface n = e.nextElement();
                if (n.isUp() && !n.isLoopback() && n.getInterfaceAddresses().stream().anyMatch(a -> !a.getAddress().isLinkLocalAddress())) return true;
            }
        } catch (SocketException e) { /* offline */ }
        return false;
    }

    private static boolean check() {
        LabPermissions.need(null, "android.permission.ACCESS_NETWORK_STATE", "ConnectivityService");
        return online();
    }

    public Network getActiveNetwork() { return check() ? NETWORK : null; }
    public NetworkCapabilities getNetworkCapabilities(Network network) { return check() && network != null ? new NetworkCapabilities() : null; }
    @Deprecated public NetworkInfo getActiveNetworkInfo() { return check() ? new NetworkInfo() : null; }
    @Deprecated public NetworkInfo getNetworkInfo(int networkType) { return check() && networkType == TYPE_WIFI ? new NetworkInfo() : null; }
    @Deprecated public Network[] getAllNetworks() { return check() ? new Network[]{NETWORK} : new Network[0]; }
    public boolean isActiveNetworkMetered() { check(); return false; }

    public void registerDefaultNetworkCallback(NetworkCallback callback) {
        if (!check()) return;
        LabRuntime.handler().post(() -> {
            callback.onAvailable(NETWORK);
            callback.onCapabilitiesChanged(NETWORK, new NetworkCapabilities());
        });
    }

    public void registerDefaultNetworkCallback(NetworkCallback callback, Handler handler) { registerDefaultNetworkCallback(callback); }
    public void registerNetworkCallback(NetworkRequest request, NetworkCallback callback) { registerDefaultNetworkCallback(callback); }
    public void registerNetworkCallback(NetworkRequest request, NetworkCallback callback, Handler handler) { registerDefaultNetworkCallback(callback); }
    public void unregisterNetworkCallback(NetworkCallback callback) { }
}
