package android.util;

import java.util.ArrayList;
import java.util.List;
import java.util.TreeMap;

/** Integers mapped to objects, ordered by key. */
public class SparseArray<E> implements Cloneable {
    private final TreeMap<Integer, E> map = new TreeMap<>();

    public SparseArray() { }
    public SparseArray(int initialCapacity) { }

    @Override
    public SparseArray<E> clone() {
        SparseArray<E> c = new SparseArray<>();
        c.map.putAll(map);
        return c;
    }

    private Integer key(int index) {
        if (index < 0 || index >= map.size()) throw new ArrayIndexOutOfBoundsException(index);
        List<Integer> keys = new ArrayList<>(map.keySet());
        return keys.get(index);
    }

    public boolean contains(int key) { return map.containsKey(key); }
    public E get(int key) { return map.get(key); }
    public E get(int key, E valueIfKeyNotFound) { return map.getOrDefault(key, valueIfKeyNotFound); }
    public void put(int key, E value) { map.put(key, value); }
    public void set(int key, E value) { map.put(key, value); }
    public void append(int key, E value) { map.put(key, value); }
    public void delete(int key) { map.remove(key); }
    public void remove(int key) { map.remove(key); }
    public void removeAt(int index) { map.remove(key(index)); }
    public int size() { return map.size(); }
    public int keyAt(int index) { return key(index); }
    public E valueAt(int index) { return map.get(key(index)); }
    public void setValueAt(int index, E value) { map.put(key(index), value); }
    public int indexOfKey(int key) { return map.containsKey(key) ? map.headMap(key).size() : ~map.headMap(key).size(); }
    public int indexOfValue(E value) { int i = 0; for (E e : map.values()) { if (e == value) return i; i++; } return -1; }
    public void clear() { map.clear(); }
    @Override public String toString() { return map.toString(); }
}
