package android.widget;

public class Button extends TextView {
    private String onClickMethod = "";

    public Button() {
        super();
    }

    public String getOnClickMethod() {
        return onClickMethod;
    }

    public void setOnClickMethod(String method) {
        this.onClickMethod = method == null ? "" : method;
    }
}
