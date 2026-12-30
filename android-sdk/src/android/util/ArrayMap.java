package android.util;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Map;

public class ArrayMap<K, V> extends LinkedHashMap<K, V> {
    public ArrayMap() { }
    public ArrayMap(int capacity) { }
    public ArrayMap(ArrayMap<K, V> map) { putAll(map); }
    public K keyAt(int index) { return new ArrayList<>(keySet()).get(index); }
    public V valueAt(int index) { return new ArrayList<>(values()).get(index); }
    public int indexOfKey(Object key) { return new ArrayList<>(keySet()).indexOf(key); }
    public V removeAt(int index) { return remove(keyAt(index)); }

    public V setValueAt(int index, V value) {
        for (Map.Entry<K, V> e : entrySet()) if (index-- == 0) return e.setValue(value);
        throw new ArrayIndexOutOfBoundsException();
    }
}
