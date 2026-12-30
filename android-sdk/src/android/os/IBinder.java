package android.os;

public interface IBinder {
    interface DeathRecipient { void binderDied(); }

    int FIRST_CALL_TRANSACTION = 1;
    int LAST_CALL_TRANSACTION = 0x00ffffff;
    int INTERFACE_TRANSACTION = 0x5f4e5446;
    int FLAG_ONEWAY = 1;

    default boolean transact(int code, Parcel data, Parcel reply, int flags) throws RemoteException { return false; }
    default String getInterfaceDescriptor() throws RemoteException { return null; }
    default boolean pingBinder() { return true; }
    default boolean isBinderAlive() { return true; }
    default IInterface queryLocalInterface(String descriptor) { return null; }
    default void linkToDeath(DeathRecipient recipient, int flags) throws RemoteException { }
    default boolean unlinkToDeath(DeathRecipient recipient, int flags) { return true; }
}
