package android.net;

@Deprecated
public class NetworkInfo {
    public enum State { CONNECTING, CONNECTED, SUSPENDED, DISCONNECTING, DISCONNECTED, UNKNOWN }

    NetworkInfo() { }
    public boolean isConnected() { return true; }
    public boolean isConnectedOrConnecting() { return true; }
    public boolean isAvailable() { return true; }
    public boolean isRoaming() { return false; }
    public int getType() { return ConnectivityManager.TYPE_WIFI; }
    public int getSubtype() { return 0; }
    public String getSubtypeName() { return ""; }
    public String getTypeName() { return "WIFI"; }
    public State getState() { return State.CONNECTED; }
}
