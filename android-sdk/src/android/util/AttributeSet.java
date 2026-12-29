package android.util;

public interface AttributeSet {
    int getAttributeCount();
    String getAttributeName(int index);
    String getAttributeValue(int index);
    String getAttributeValue(String namespace, String name);
    String getPositionDescription();
    int getAttributeIntValue(String namespace, String attribute, int defaultValue);
    boolean getAttributeBooleanValue(String namespace, String attribute, boolean defaultValue);
    float getAttributeFloatValue(String namespace, String attribute, float defaultValue);
    int getAttributeResourceValue(String namespace, String attribute, int defaultValue);
    String getIdAttribute();
    String getClassAttribute();
    int getStyleAttribute();
}
