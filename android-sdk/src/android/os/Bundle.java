package android.os;

import java.util.HashMap;
import java.util.Map;

public class Bundle {
    private final Map<String, Object> data = new HashMap<>();

    public void putString(String key, String value) {
        data.put(key, value);
    }

    public String getString(String key) {
        Object v = data.get(key);
        return v == null ? null : String.valueOf(v);
    }

    public void putInt(String key, int value) {
        data.put(key, value);
    }

    public int getInt(String key, int def) {
        Object v = data.get(key);
        return (v instanceof Integer) ? (Integer) v : def;
    }
}
