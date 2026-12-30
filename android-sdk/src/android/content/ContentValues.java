package android.content;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

public final class ContentValues {
    private final Map<String, Object> values = new LinkedHashMap<>();

    public ContentValues() {
    }

    public ContentValues(int size) {
    }

    public ContentValues(ContentValues from) {
        values.putAll(from.values);
    }

    public void put(String key, String value) { values.put(key, value); }
    public void put(String key, Byte value) { values.put(key, value); }
    public void put(String key, Short value) { values.put(key, value); }
    public void put(String key, Integer value) { values.put(key, value); }
    public void put(String key, Long value) { values.put(key, value); }
    public void put(String key, Float value) { values.put(key, value); }
    public void put(String key, Double value) { values.put(key, value); }
    public void put(String key, Boolean value) { values.put(key, value); }
    public void put(String key, byte[] value) { values.put(key, value); }
    public void putAll(ContentValues other) { values.putAll(other.values); }
    public void putNull(String key) { values.put(key, null); }

    public int size() { return values.size(); }
    public boolean isEmpty() { return values.isEmpty(); }
    public void remove(String key) { values.remove(key); }
    public void clear() { values.clear(); }
    public boolean containsKey(String key) { return values.containsKey(key); }
    public Object get(String key) { return values.get(key); }
    public Set<Map.Entry<String, Object>> valueSet() { return values.entrySet(); }
    public Set<String> keySet() { return values.keySet(); }

    public String getAsString(String key) { Object v = values.get(key); return v == null ? null : v.toString(); }

    private Number number(String key) {
        Object v = values.get(key);
        if (v == null || v instanceof Number) return (Number) v;
        if (v instanceof Boolean) return (Boolean) v ? 1 : 0;
        try {
            return Double.valueOf(v.toString());
        } catch (NumberFormatException e) {
            return null;
        }
    }

    public Long getAsLong(String key) { Number n = number(key); return n == null ? null : n.longValue(); }
    public Integer getAsInteger(String key) { Number n = number(key); return n == null ? null : n.intValue(); }
    public Short getAsShort(String key) { Number n = number(key); return n == null ? null : n.shortValue(); }
    public Byte getAsByte(String key) { Number n = number(key); return n == null ? null : n.byteValue(); }
    public Double getAsDouble(String key) { Number n = number(key); return n == null ? null : n.doubleValue(); }
    public Float getAsFloat(String key) { Number n = number(key); return n == null ? null : n.floatValue(); }

    public Boolean getAsBoolean(String key) {
        Object v = values.get(key);
        return v == null ? null : v instanceof Boolean ? (Boolean) v : v instanceof Number ? ((Number) v).intValue() != 0 : v.toString().equalsIgnoreCase("true") || v.toString().equals("1");
    }

    public byte[] getAsByteArray(String key) { Object v = values.get(key); return v instanceof byte[] ? (byte[]) v : null; }

    @Override public boolean equals(Object o) { return o instanceof ContentValues && values.equals(((ContentValues) o).values); }
    @Override public int hashCode() { return values.hashCode(); }

    @Override
    public String toString() {
        StringBuilder sb = new StringBuilder();
        for (Map.Entry<String, Object> e : values.entrySet()) sb.append(sb.length() > 0 ? " " : "").append(e.getKey()).append('=').append(e.getValue());
        return sb.toString();
    }
}
