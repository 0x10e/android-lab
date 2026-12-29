package android.text.method;

public class HideReturnsTransformationMethod implements TransformationMethod {
    private static final HideReturnsTransformationMethod INSTANCE = new HideReturnsTransformationMethod();

    public static HideReturnsTransformationMethod getInstance() {
        return INSTANCE;
    }
}
