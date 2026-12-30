package androidx.annotation;

import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;

@Retention(RetentionPolicy.CLASS)
public @interface OptIn {
    Class<? extends java.lang.annotation.Annotation>[] markerClass();
}
