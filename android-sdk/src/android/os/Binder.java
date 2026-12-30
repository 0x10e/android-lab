package android.os;

public class Binder implements IBinder {
    private IInterface owner;
    private String descriptor;

    public Binder() { }
    public Binder(String descriptor) { this.descriptor = descriptor; }
    public void attachInterface(IInterface owner, String descriptor) { this.owner = owner; this.descriptor = descriptor; }
    @Override public String getInterfaceDescriptor() { return descriptor; }
    @Override public IInterface queryLocalInterface(String d) { return descriptor != null && descriptor.equals(d) ? owner : null; }
    protected boolean onTransact(int code, Parcel data, Parcel reply, int flags) throws RemoteException { return false; }

    @Override
    public final boolean transact(int code, Parcel data, Parcel reply, int flags) throws RemoteException {
        data.setDataPosition(0);
        boolean known = onTransact(code, data, reply, flags);
        if (reply != null) reply.setDataPosition(0);
        return known;
    }

    public static int getCallingPid() { return Process.myPid(); }
    public static int getCallingUid() { return Process.myUid(); }
    public static long clearCallingIdentity() { return 0; }
    public static void restoreCallingIdentity(long token) { }
}
