package androidx.core.app;

import android.content.Intent;
import android.os.Bundle;

public final class RemoteInput {
    final android.app.RemoteInput real;
    private RemoteInput(android.app.RemoteInput real) { this.real = real; }
    public String getResultKey() { return real.getResultKey(); }
    public CharSequence getLabel() { return real.getLabel(); }
    public static Bundle getResultsFromIntent(Intent intent) { return android.app.RemoteInput.getResultsFromIntent(intent); }

    public static final class Builder {
        private final android.app.RemoteInput.Builder real;
        public Builder(String resultKey) { real = new android.app.RemoteInput.Builder(resultKey); }
        public Builder setLabel(CharSequence label) { real.setLabel(label); return this; }
        public Builder setChoices(CharSequence[] choices) { real.setChoices(choices); return this; }
        public Builder setAllowFreeFormInput(boolean allow) { return this; }
        public RemoteInput build() { return new RemoteInput(real.build()); }
    }
}
