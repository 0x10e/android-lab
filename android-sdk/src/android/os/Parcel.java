package android.os;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;

/** Values are read back in the order they were written. */
public final class Parcel {
    private final List<Object> values = new ArrayList<>();
    private int position;

    public static Parcel obtain() { return new Parcel(); }
    public void recycle() { }
    public void setDataPosition(int pos) { position = pos; }
    private Object next() { return position < values.size() ? values.get(position++) : null; }
    private Number number() { Object v = next(); return v instanceof Number ? (Number) v : 0; }

    public void writeString(String v) { values.add(v); }
    public void writeInt(int v) { values.add(v); }
    public void writeLong(long v) { values.add(v); }
    public void writeFloat(float v) { values.add(v); }
    public void writeDouble(double v) { values.add(v); }
    public void writeByte(byte v) { values.add(v); }
    public void writeBoolean(boolean v) { values.add(v ? 1 : 0); }
    public void writeSerializable(Serializable v) { values.add(v); }
    public void writeParcelable(Parcelable v, int flags) { values.add(v); }
    public void writeBundle(Bundle v) { values.add(v); }
    public void writeIntArray(int[] v) { values.add(v == null ? null : v.clone()); }
    public int[] createIntArray() { return (int[]) next(); }
    public void writeStringList(List<String> v) { values.add(v == null ? null : new ArrayList<>(v)); }
    public void writeList(List<?> v) { values.add(v == null ? null : new ArrayList<>(v)); }

    public void writeStringArray(String[] v) { values.add(v == null ? null : v.clone()); }
    public String[] createStringArray() { return (String[]) next(); }
    public <T extends Parcelable> void writeTypedList(List<T> v) { values.add(v == null ? null : new ArrayList<>(v)); }
    @SuppressWarnings("unchecked")
    public <T> ArrayList<T> createTypedArrayList(Parcelable.Creator<T> c) { return (ArrayList<T>) next(); }
    public void writeStrongBinder(IBinder v) { values.add(v); }
    public IBinder readStrongBinder() { return (IBinder) next(); }
    public void writeInterfaceToken(String name) { values.add(name); }
    public void enforceInterface(String name) { next(); }
    public void writeNoException() { }
    public void readException() { }
    public int dataPosition() { return position; }
    public int dataSize() { return values.size(); }

    public String readString() { return (String) next(); }
    public int readInt() { return number().intValue(); }
    public long readLong() { return number().longValue(); }
    public float readFloat() { return number().floatValue(); }
    public double readDouble() { return number().doubleValue(); }
    public byte readByte() { return number().byteValue(); }
    public boolean readBoolean() { return number().intValue() != 0; }
    public Serializable readSerializable() { return (Serializable) next(); }
    @SuppressWarnings("unchecked")
    public <T extends Parcelable> T readParcelable(ClassLoader loader) { return (T) next(); }
    public Bundle readBundle() { return (Bundle) next(); }
    public Bundle readBundle(ClassLoader loader) { return (Bundle) next(); }
    @SuppressWarnings("unchecked")
    public ArrayList<String> createStringArrayList() { return (ArrayList<String>) next(); }
}
