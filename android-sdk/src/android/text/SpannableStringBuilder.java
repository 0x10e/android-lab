package android.text;

public class SpannableStringBuilder implements Editable {
    /** Called instead of the plain edit while the text belongs to a field. */
    public interface LabOwner {
        void labReplace(int start, int before, String text);
    }

    private final StringBuilder sb;
    private LabOwner owner;

    public SpannableStringBuilder() {
        this("");
    }

    public SpannableStringBuilder(CharSequence text) {
        sb = new StringBuilder(text == null ? "" : text);
    }

    public void labOwner(LabOwner o) {
        owner = o;
    }

    public void labRaw(int start, int end, String text) {
        sb.replace(start, end, text);
    }

    @Override
    public SpannableStringBuilder replace(int start, int end, CharSequence text) {
        if (start < 0 || end < start || end > sb.length()) throw new IndexOutOfBoundsException("replace (" + start + " ... " + end + ") has end before start or ends beyond length " + sb.length());
        if (owner != null) owner.labReplace(start, end - start, String.valueOf(text));
        else labRaw(start, end, String.valueOf(text));
        return this;
    }

    @Override public SpannableStringBuilder insert(int where, CharSequence text) { return replace(where, where, text); }
    @Override public SpannableStringBuilder delete(int start, int end) { return replace(start, end, ""); }
    @Override public SpannableStringBuilder append(CharSequence text) { return replace(length(), length(), text); }
    @Override public SpannableStringBuilder append(CharSequence text, int start, int end) { return append(text.subSequence(start, end)); }
    @Override public SpannableStringBuilder append(char text) { return append(String.valueOf(text)); }
    @Override public void clear() { replace(0, length(), ""); }
    @Override public int length() { return sb.length(); }
    @Override public char charAt(int index) { return sb.charAt(index); }
    @Override public CharSequence subSequence(int start, int end) { return new SpannableStringBuilder(sb.substring(start, end)); }
    @Override public String toString() { return sb.toString(); }
}
