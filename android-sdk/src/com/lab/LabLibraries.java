package com.lab;

import java.lang.reflect.Field;

/** Some libraries look at the system in ways that need a little help on a computer. */
final class LabLibraries {
    private LabLibraries() {}

    static void prepare() {
        // Retrofit chooses the thread for its answers when it is loaded: the main thread only on Android.
        String vm = System.getProperty("java.vm.name");
        System.setProperty("java.vm.name", "Dalvik");
        try { Class.forName("retrofit2.Platform"); } catch (ClassNotFoundException | LinkageError e) { /* not used */ }
        System.setProperty("java.vm.name", vm);
        // Glide counts the open files in /proc after every 50 pictures; Windows has no such folder.
        try {
            Class<?> c = Class.forName("com.bumptech.glide.load.resource.bitmap.HardwareConfigState");
            Field f = c.getDeclaredField("decodesSinceLastFdCheck");
            f.setAccessible(true);
            f.setInt(c.getMethod("getInstance").invoke(null), Integer.MIN_VALUE);
        } catch (ReflectiveOperationException | LinkageError e) { /* not used, or another version */ }
    }
}
