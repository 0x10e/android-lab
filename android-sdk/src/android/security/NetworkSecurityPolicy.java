package android.security;

import com.lab.LabNetwork;

public class NetworkSecurityPolicy {
    private static final NetworkSecurityPolicy ONE = new NetworkSecurityPolicy();
    public static NetworkSecurityPolicy getInstance() { return ONE; }
    public boolean isCleartextTrafficPermitted() { return LabNetwork.plain(null); }
    public boolean isCleartextTrafficPermitted(String hostname) { return LabNetwork.plain(hostname); }
}
