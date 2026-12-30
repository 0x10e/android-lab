package com.lab;

import android.content.ContentProvider;
import android.content.pm.ProviderInfo;
import android.net.Uri;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Content providers of the manifest. They start before the Application object. */
public final class LabProviders {
    private static final Map<String, ContentProvider> BY_AUTHORITY = new HashMap<>();

    private static List<Object> declared = List.of();

    private LabProviders() {}

    static void init(Map<String, Object> spec) { declared = LabJson.list(spec.get("providers")); }

    static void start() {
        for (Object o : declared) {
            Map<String, Object> m = LabJson.map(o);
            String name = LabJson.str(m.get("name"));
            try {
                Class.forName(name, false, LabProviders.class.getClassLoader());
            } catch (ClassNotFoundException e) {
                // AndroidX ones, for example: the virtual phone starts those parts itself.
                if (name.startsWith("androidx.")) continue;
            }
            ContentProvider p = LabBackground.create(name, ContentProvider.class, "provider");
            ProviderInfo info = new ProviderInfo();
            info.name = name;
            info.packageName = LabRuntime.packageName;
            info.authority = LabJson.str(m.get("authorities"));
            for (String a : info.authority.split(";")) BY_AUTHORITY.put(a, p);
            p.attachInfo(LabRuntime.application(), info);
        }
    }

    public static ContentProvider of(Uri uri) { return uri.getAuthority() == null ? null : BY_AUTHORITY.get(uri.getAuthority()); }
}
