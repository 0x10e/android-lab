package org.json;

import java.lang.reflect.Array;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

/** A list of values. get...() throws when something is missing, opt...() returns a default. */
public class JSONArray {
    private final List<Object> values = new ArrayList<>();

    public JSONArray() { }

    public JSONArray(Collection copyFrom) {
        if (copyFrom != null) for (Object o : copyFrom) put(JSONObject.wrap(o));
    }

    public JSONArray(JSONTokener readFrom) throws JSONException {
        Object o = readFrom.nextValue();
        if (!(o instanceof JSONArray)) throw JSON.mismatch(o, "JSONArray");
        values.addAll(((JSONArray) o).values);
    }

    public JSONArray(String json) throws JSONException { this(new JSONTokener(json)); }

    public JSONArray(Object array) throws JSONException {
        if (!array.getClass().isArray()) throw new JSONException("Not a primitive array: " + array.getClass());
        for (int i = 0; i < Array.getLength(array); i++) put(JSONObject.wrap(Array.get(array, i)));
    }

    public int length() { return values.size(); }
    public JSONArray put(boolean value) { values.add(value); return this; }
    public JSONArray put(double value) throws JSONException { values.add(JSON.checkDouble(value)); return this; }
    public JSONArray put(int value) { values.add(value); return this; }
    public JSONArray put(long value) { values.add(value); return this; }
    public JSONArray put(Object value) { values.add(value); return this; }

    void checkedPut(Object value) throws JSONException {
        if (value instanceof Number) JSON.checkDouble(((Number) value).doubleValue());
        put(value);
    }

    public JSONArray put(int index, boolean value) throws JSONException { return put(index, (Boolean) value); }
    public JSONArray put(int index, double value) throws JSONException { return put(index, (Double) value); }
    public JSONArray put(int index, int value) throws JSONException { return put(index, (Integer) value); }
    public JSONArray put(int index, long value) throws JSONException { return put(index, (Long) value); }

    public JSONArray put(int index, Object value) throws JSONException {
        if (value instanceof Number) JSON.checkDouble(((Number) value).doubleValue());
        while (values.size() <= index) values.add(null);
        values.set(index, value);
        return this;
    }

    public boolean isNull(int index) { Object value = opt(index); return value == null || value == JSONObject.NULL; }

    public Object get(int index) throws JSONException {
        if (index < 0 || index >= values.size()) throw new JSONException("Index " + index + " out of range [0.." + values.size() + ")");
        Object value = values.get(index);
        if (value == null) throw new JSONException("Value at " + index + " is null.");
        return value;
    }

    public Object opt(int index) { return index < 0 || index >= values.size() ? null : values.get(index); }
    public Object remove(int index) { return index < 0 || index >= values.size() ? null : values.remove(index); }

    private static <T> T need(T result, int index, Object object, String type) throws JSONException {
        if (result == null) throw JSON.mismatch(index, object, type);
        return result;
    }

    public boolean getBoolean(int index) throws JSONException { Object o = get(index); return need(JSON.toBoolean(o), index, o, "boolean"); }
    public boolean optBoolean(int index) { return optBoolean(index, false); }
    public boolean optBoolean(int index, boolean fallback) { Boolean r = JSON.toBoolean(opt(index)); return r != null ? r : fallback; }
    public double getDouble(int index) throws JSONException { Object o = get(index); return need(JSON.toDouble(o), index, o, "double"); }
    public double optDouble(int index) { return optDouble(index, Double.NaN); }
    public double optDouble(int index, double fallback) { Double r = JSON.toDouble(opt(index)); return r != null ? r : fallback; }
    public int getInt(int index) throws JSONException { Object o = get(index); return need(JSON.toInteger(o), index, o, "int"); }
    public int optInt(int index) { return optInt(index, 0); }
    public int optInt(int index, int fallback) { Integer r = JSON.toInteger(opt(index)); return r != null ? r : fallback; }
    public long getLong(int index) throws JSONException { Object o = get(index); return need(JSON.toLong(o), index, o, "long"); }
    public long optLong(int index) { return optLong(index, 0L); }
    public long optLong(int index, long fallback) { Long r = JSON.toLong(opt(index)); return r != null ? r : fallback; }
    public String getString(int index) throws JSONException { Object o = get(index); return need(JSON.toString(o), index, o, "String"); }
    public String optString(int index) { return optString(index, ""); }
    public String optString(int index, String fallback) { String r = JSON.toString(opt(index)); return r != null ? r : fallback; }
    public JSONArray getJSONArray(int index) throws JSONException { Object o = get(index); return need(o instanceof JSONArray ? (JSONArray) o : null, index, o, "JSONArray"); }
    public JSONArray optJSONArray(int index) { Object o = opt(index); return o instanceof JSONArray ? (JSONArray) o : null; }
    public JSONObject getJSONObject(int index) throws JSONException { Object o = get(index); return need(o instanceof JSONObject ? (JSONObject) o : null, index, o, "JSONObject"); }
    public JSONObject optJSONObject(int index) { Object o = opt(index); return o instanceof JSONObject ? (JSONObject) o : null; }

    public JSONObject toJSONObject(JSONArray names) throws JSONException {
        JSONObject result = new JSONObject();
        int length = Math.min(names.length(), values.size());
        if (length == 0) return null;
        for (int i = 0; i < length; i++) result.put(JSON.toString(names.opt(i)), opt(i));
        return result;
    }

    public String join(String separator) throws JSONException {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < values.size(); i++) {
            Object v = values.get(i);
            if (i > 0) sb.append(separator);
            sb.append(v == null || v == JSONObject.NULL ? "null" : v instanceof Number ? JSONObject.numberToString((Number) v) : v instanceof String ? JSONObject.quote((String) v) : v);
        }
        return sb.toString();
    }

    @Override
    public String toString() {
        try {
            JSONStringer stringer = new JSONStringer();
            writeTo(stringer);
            return stringer.toString();
        } catch (JSONException e) {
            return null;
        }
    }

    public String toString(int indentSpaces) throws JSONException {
        JSONStringer stringer = new JSONStringer(indentSpaces);
        writeTo(stringer);
        return stringer.toString();
    }

    void writeTo(JSONStringer stringer) throws JSONException {
        stringer.array();
        for (Object value : values) stringer.value(value);
        stringer.endArray();
    }

    @Override public boolean equals(Object o) { return o instanceof JSONArray && ((JSONArray) o).values.equals(values); }
    @Override public int hashCode() { return values.hashCode(); }
}
