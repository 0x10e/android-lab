package android.text;

public class Editable implements CharSequence {
    private final StringBuilder sb;

    public Editable(String text) {
        this.sb = new StringBuilder(text == null ? "" : text);
    }

    public void clear() {
        sb.setLength(0);
    }

    public Editable append(CharSequence text) {
        sb.append(text);
        return this;
    }

    @Override
    public int length() {
        return sb.length();
    }

    @Override
    public char charAt(int index) {
        return sb.charAt(index);
    }

    @Override
    public CharSequence subSequence(int start, int end) {
        return sb.subSequence(start, end);
    }

    @Override
    public String toString() {
        return sb.toString();
    }
}
