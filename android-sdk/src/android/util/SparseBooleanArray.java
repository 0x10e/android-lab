package android.util;

import java.util.ArrayList;
import java.util.TreeMap;

public class SparseBooleanArray {
    private final TreeMap<Integer, Boolean> map = new TreeMap<>();

    public boolean get(int key) { return get(key, false); }
    public boolean get(int key, boolean def) { return map.getOrDefault(key, def); }
    public void put(int key, boolean value) { map.put(key, value); }
    public void append(int key, boolean value) { map.put(key, value); }
    public void delete(int key) { map.remove(key); }
    public int size() { return map.size(); }
    public int keyAt(int index) { return new ArrayList<>(map.keySet()).get(index); }
    public boolean valueAt(int index) { return new ArrayList<>(map.values()).get(index); }
    public void clear() { map.clear(); }
}
