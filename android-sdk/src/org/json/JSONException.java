package org.json;

/** Thrown when text is not JSON or a value has another type than asked for. */
public class JSONException extends Exception {
    public JSONException(String s) { super(s); }
    public JSONException(String message, Throwable cause) { super(message, cause); }
    public JSONException(Throwable cause) { super(cause); }
}
