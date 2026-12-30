package android.app;

import android.content.Intent;
import android.os.Bundle;

/** Text the user types into a notification. */
public final class RemoteInput {
    public static final String RESULTS_CLIP_LABEL = "android.remoteinput.results";
    public static final String EXTRA_RESULTS_DATA = "android.remoteinput.resultsData";
    private final String key;
    private final CharSequence label;
    private final CharSequence[] choices;

    private RemoteInput(String key, CharSequence label, CharSequence[] choices) { this.key = key; this.label = label; this.choices = choices; }
    public String getResultKey() { return key; }
    public CharSequence getLabel() { return label; }
    public CharSequence[] getChoices() { return choices; }
    public static Bundle getResultsFromIntent(Intent intent) { return intent.getBundleExtra(EXTRA_RESULTS_DATA); }

    public static final class Builder {
        private final String key;
        private CharSequence label;
        private CharSequence[] choices;

        public Builder(String resultKey) {
            if (resultKey == null) throw new IllegalArgumentException("Result key can't be null");
            key = resultKey;
        }

        public Builder setLabel(CharSequence label) { this.label = label; return this; }
        public Builder setChoices(CharSequence[] choices) { this.choices = choices; return this; }
        public Builder setAllowFreeFormInput(boolean allow) { return this; }
        public RemoteInput build() { return new RemoteInput(key, label, choices); }
    }
}
