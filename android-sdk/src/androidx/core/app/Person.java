package androidx.core.app;

public class Person {
    private final CharSequence name;
    private final String key;
    private Person(CharSequence name, String key) { this.name = name; this.key = key; }
    public CharSequence getName() { return name; }
    public String getKey() { return key; }

    public static class Builder {
        private CharSequence name;
        private String key;
        public Builder setName(CharSequence name) { this.name = name; return this; }
        public Builder setKey(String key) { this.key = key; return this; }
        public Builder setImportant(boolean important) { return this; }
        public Builder setBot(boolean bot) { return this; }
        public Person build() { return new Person(name, key); }
    }
}
