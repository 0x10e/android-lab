package android.os;

import com.lab.LabRuntime;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

public final class Bundle implements Parcelable, Cloneable {
    private final Map<String, Object> data = new LinkedHashMap<>();

    public Bundle() {
    }

    public Bundle(Bundle b) {
        if (b != null) data.putAll(b.data);
    }

    public Map<String, Object> labMap() {
        return data;
    }

    /** A wrong type gives the default value and a log line, exactly like Android. */
    private <T> T typed(String key, Class<T> type, T def) {
        Object v = data.get(key);
        if (v == null) return def;
        if (type.isInstance(v)) return type.cast(v);
        if (!LabRuntime.active) return lenient(v, type, def);
        android.util.Log.w("Bundle", "Key " + key + " expected " + type.getSimpleName() + " but value was a " + v.getClass().getName() + ".  The default value " + def + " was returned.");
        return def;
    }

    /** LabRunner hands every extra over as text. */
    private static <T> T lenient(Object v, Class<T> type, T def) {
        try {
            Object o = null;
            String s = String.valueOf(v);
            if (type == String.class) o = s;
            else if (type == Integer.class) o = v instanceof Number ? ((Number) v).intValue() : Integer.parseInt(s);
            else if (type == Long.class) o = v instanceof Number ? ((Number) v).longValue() : Long.parseLong(s);
            else if (type == Double.class) o = v instanceof Number ? ((Number) v).doubleValue() : Double.parseDouble(s);
            else if (type == Float.class) o = v instanceof Number ? ((Number) v).floatValue() : Float.parseFloat(s);
            else if (type == Boolean.class) o = Boolean.parseBoolean(s);
            return o == null ? def : type.cast(o);
        } catch (NumberFormatException e) {
            return def;
        }
    }

    public int size() { return data.size(); }
    public boolean isEmpty() { return data.isEmpty(); }
    public void clear() { data.clear(); }
    public boolean containsKey(String key) { return data.containsKey(key); }
    public Object get(String key) { return data.get(key); }
    public void remove(String key) { data.remove(key); }
    public void putAll(Bundle b) { data.putAll(b.data); }
    public Set<String> keySet() { return data.keySet(); }
    @Override public Object clone() { return new Bundle(this); }

    public void putString(String key, String value) { data.put(key, value); }
    public void putCharSequence(String key, CharSequence value) { data.put(key, value); }
    public void putInt(String key, int value) { data.put(key, value); }
    public void putLong(String key, long value) { data.put(key, value); }
    public void putShort(String key, short value) { data.put(key, value); }
    public void putByte(String key, byte value) { data.put(key, value); }
    public void putChar(String key, char value) { data.put(key, value); }
    public void putFloat(String key, float value) { data.put(key, value); }
    public void putDouble(String key, double value) { data.put(key, value); }
    public void putBoolean(String key, boolean value) { data.put(key, value); }
    public void putStringArray(String key, String[] value) { data.put(key, value); }
    public void putIntArray(String key, int[] value) { data.put(key, value); }
    public void putLongArray(String key, long[] value) { data.put(key, value); }
    public void putDoubleArray(String key, double[] value) { data.put(key, value); }
    public void putFloatArray(String key, float[] value) { data.put(key, value); }
    public void putBooleanArray(String key, boolean[] value) { data.put(key, value); }
    public void putByteArray(String key, byte[] value) { data.put(key, value); }
    public void putStringArrayList(String key, ArrayList<String> value) { data.put(key, value); }
    public void putIntegerArrayList(String key, ArrayList<Integer> value) { data.put(key, value); }
    public void putParcelableArrayList(String key, ArrayList<? extends Parcelable> value) { data.put(key, value); }
    public void putSerializable(String key, Serializable value) { data.put(key, value); }
    public void putParcelable(String key, Parcelable value) { data.put(key, value); }
    public void putBundle(String key, Bundle value) { data.put(key, value); }

    public String getString(String key) { return typed(key, String.class, null); }
    public String getString(String key, String def) { String s = getString(key); return s == null ? def : s; }
    public CharSequence getCharSequence(String key) { return typed(key, CharSequence.class, null); }
    public int getInt(String key) { return getInt(key, 0); }
    public int getInt(String key, int def) { return typed(key, Integer.class, def); }
    public long getLong(String key) { return getLong(key, 0L); }
    public long getLong(String key, long def) { return typed(key, Long.class, def); }
    public short getShort(String key, short def) { return typed(key, Short.class, def); }
    public byte getByte(String key) { return typed(key, Byte.class, (byte) 0); }
    public char getChar(String key) { return getChar(key, (char) 0); }
    public char getChar(String key, char def) { return typed(key, Character.class, def); }
    public float getFloat(String key) { return getFloat(key, 0f); }
    public float getFloat(String key, float def) { return typed(key, Float.class, def); }
    public double getDouble(String key) { return getDouble(key, 0.0); }
    public double getDouble(String key, double def) { return typed(key, Double.class, def); }
    public boolean getBoolean(String key) { return getBoolean(key, false); }
    public boolean getBoolean(String key, boolean def) { return typed(key, Boolean.class, def); }
    public String[] getStringArray(String key) { return typed(key, String[].class, null); }
    public int[] getIntArray(String key) { return typed(key, int[].class, null); }
    public long[] getLongArray(String key) { return typed(key, long[].class, null); }
    public double[] getDoubleArray(String key) { return typed(key, double[].class, null); }
    public float[] getFloatArray(String key) { return typed(key, float[].class, null); }
    public boolean[] getBooleanArray(String key) { return typed(key, boolean[].class, null); }
    public byte[] getByteArray(String key) { return typed(key, byte[].class, null); }
    @SuppressWarnings("unchecked")
    public ArrayList<String> getStringArrayList(String key) { return (ArrayList<String>) typed(key, ArrayList.class, null); }
    @SuppressWarnings("unchecked")
    public ArrayList<Integer> getIntegerArrayList(String key) { return (ArrayList<Integer>) typed(key, ArrayList.class, null); }
    @SuppressWarnings("unchecked")
    public <T extends Parcelable> ArrayList<T> getParcelableArrayList(String key) { return (ArrayList<T>) typed(key, ArrayList.class, null); }
    public Serializable getSerializable(String key) { return typed(key, Serializable.class, null); }
    public <T extends Serializable> T getSerializable(String key, Class<T> clazz) { return typed(key, clazz, null); }
    @SuppressWarnings("unchecked")
    public <T extends Parcelable> T getParcelable(String key) { return (T) data.get(key); }
    public <T> T getParcelable(String key, Class<T> clazz) { return typed(key, clazz, null); }
    public Bundle getBundle(String key) { return typed(key, Bundle.class, null); }

    @Override public int describeContents() { return 0; }
    @Override public void writeToParcel(Parcel dest, int flags) { dest.writeBundle(this); }
    @Override public String toString() { return "Bundle[" + data + "]"; }
}
