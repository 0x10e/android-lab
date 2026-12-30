package androidx.annotation;

import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;

@Retention(RetentionPolicy.SOURCE)
public @interface LongDef {
    long[] value() default {};
    boolean flag() default false;
    boolean open() default false;
}
