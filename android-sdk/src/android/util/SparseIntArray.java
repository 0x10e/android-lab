package android.util;

import java.util.ArrayList;
import java.util.TreeMap;

/** Integers mapped to integers, ordered by key. */
public class SparseIntArray implements Cloneable {
    private final TreeMap<Integer, Integer> map = new TreeMap<>();

    public SparseIntArray() { }
    public SparseIntArray(int initialCapacity) { }

    @Override
    public SparseIntArray clone() {
        SparseIntArray c = new SparseIntArray();
        c.map.putAll(map);
        return c;
    }

    public int get(int key) { return get(key, 0); }
    public int get(int key, int valueIfKeyNotFound) { return map.getOrDefault(key, valueIfKeyNotFound); }
    public void put(int key, int value) { map.put(key, value); }
    public void append(int key, int value) { map.put(key, value); }
    public void delete(int key) { map.remove(key); }
    public int size() { return map.size(); }
    public int keyAt(int index) { return new ArrayList<>(map.keySet()).get(index); }
    public int valueAt(int index) { return new ArrayList<>(map.values()).get(index); }
    public int indexOfKey(int key) { return map.containsKey(key) ? map.headMap(key).size() : ~map.headMap(key).size(); }
    public int indexOfValue(int value) { return new ArrayList<>(map.values()).indexOf(value); }
    public void clear() { map.clear(); }
    @Override public String toString() { return map.toString(); }
}
