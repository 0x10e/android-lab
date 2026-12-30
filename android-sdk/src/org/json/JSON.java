package org.json;

/** Conversions shared by JSONObject and JSONArray; the messages are the ones Android shows. */
final class JSON {
    private JSON() {}

    static double checkDouble(double d) throws JSONException {
        if (Double.isInfinite(d) || Double.isNaN(d)) throw new JSONException("Forbidden numeric value: " + d);
        return d;
    }

    static Boolean toBoolean(Object value) {
        if (value instanceof Boolean) return (Boolean) value;
        if (value instanceof String) {
            if ("true".equalsIgnoreCase((String) value)) return true;
            if ("false".equalsIgnoreCase((String) value)) return false;
        }
        return null;
    }

    static Double toDouble(Object value) {
        if (value instanceof Number) return ((Number) value).doubleValue();
        if (value instanceof String) try { return Double.valueOf((String) value); } catch (NumberFormatException ignored) { }
        return null;
    }

    static Integer toInteger(Object value) {
        if (value instanceof Number) return ((Number) value).intValue();
        if (value instanceof String) try { return (int) Double.parseDouble((String) value); } catch (NumberFormatException ignored) { }
        return null;
    }

    static Long toLong(Object value) {
        if (value instanceof Number) return ((Number) value).longValue();
        if (value instanceof String) try { return (long) Double.parseDouble((String) value); } catch (NumberFormatException ignored) { }
        return null;
    }

    static String toString(Object value) { return value == null ? null : String.valueOf(value); }

    static JSONException mismatch(Object at, Object actual, String wanted) {
        if (actual == null) return new JSONException("Value at " + at + " is null.");
        return new JSONException("Value " + actual + " at " + at + " of type " + actual.getClass().getName() + " cannot be converted to " + wanted);
    }

    static JSONException mismatch(Object actual, String wanted) {
        if (actual == null) return new JSONException("Value is null.");
        return new JSONException("Value " + actual + " of type " + actual.getClass().getName() + " cannot be converted to " + wanted);
    }
}
