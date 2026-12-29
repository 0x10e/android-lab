package androidx.core.view;

import androidx.core.graphics.Insets;

public class WindowInsetsCompat {
    public static final WindowInsetsCompat CONSUMED = new WindowInsetsCompat();

    public static final class Type {
        public static int statusBars() { return 1; }
        public static int navigationBars() { return 2; }
        public static int ime() { return 8; }
        public static int systemBars() { return 7; }
        public static int displayCutout() { return 128; }
    }

    public Insets getInsets(int typeMask) {
        return Insets.NONE;
    }
}
