package android.content;

public class ClipData {
    private final CharSequence text;

    private ClipData(CharSequence text) {
        this.text = text;
    }

    public static ClipData newPlainText(CharSequence label, CharSequence text) { return new ClipData(text); }
    public int getItemCount() { return 1; }
    public Item getItemAt(int index) { return new Item(text); }

    public static class Item {
        private final CharSequence text;

        public Item(CharSequence text) {
            this.text = text;
        }

        public CharSequence getText() { return text; }
        public CharSequence coerceToText(Context context) { return text == null ? "" : text; }
    }
}
