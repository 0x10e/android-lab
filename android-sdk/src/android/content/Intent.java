package android.content;

import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Parcel;
import android.os.Parcelable;
import com.lab.LabRuntime;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.ObjectInputStream;
import java.io.ObjectOutputStream;
import java.io.Serializable;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;

public class Intent implements Parcelable, Cloneable {
    public static final String ACTION_MAIN = "android.intent.action.MAIN";
    public static final String ACTION_VIEW = "android.intent.action.VIEW";
    public static final String ACTION_EDIT = "android.intent.action.EDIT";
    public static final String ACTION_PICK = "android.intent.action.PICK";
    public static final String ACTION_DIAL = "android.intent.action.DIAL";
    public static final String ACTION_CALL = "android.intent.action.CALL";
    public static final String ACTION_SEND = "android.intent.action.SEND";
    public static final String ACTION_SENDTO = "android.intent.action.SENDTO";
    public static final String ACTION_SEARCH = "android.intent.action.SEARCH";
    public static final String ACTION_WEB_SEARCH = "android.intent.action.WEB_SEARCH";
    public static final String ACTION_GET_CONTENT = "android.intent.action.GET_CONTENT";
    public static final String ACTION_OPEN_DOCUMENT = "android.intent.action.OPEN_DOCUMENT";
    public static final String ACTION_CHOOSER = "android.intent.action.CHOOSER";
    public static final String CATEGORY_DEFAULT = "android.intent.category.DEFAULT";
    public static final String CATEGORY_LAUNCHER = "android.intent.category.LAUNCHER";
    public static final String CATEGORY_HOME = "android.intent.category.HOME";
    public static final String CATEGORY_BROWSABLE = "android.intent.category.BROWSABLE";
    public static final String CATEGORY_OPENABLE = "android.intent.category.OPENABLE";
    public static final String EXTRA_TEXT = "android.intent.extra.TEXT";
    public static final String EXTRA_SUBJECT = "android.intent.extra.SUBJECT";
    public static final String EXTRA_EMAIL = "android.intent.extra.EMAIL";
    public static final String EXTRA_CC = "android.intent.extra.CC";
    public static final String EXTRA_TITLE = "android.intent.extra.TITLE";
    public static final String EXTRA_STREAM = "android.intent.extra.STREAM";
    public static final String EXTRA_INTENT = "android.intent.extra.INTENT";
    public static final int FLAG_GRANT_READ_URI_PERMISSION = 1;
    public static final int FLAG_ACTIVITY_CLEAR_TASK = 32768;
    public static final int FLAG_ACTIVITY_REORDER_TO_FRONT = 131072;
    public static final int FLAG_ACTIVITY_CLEAR_TOP = 67108864;
    public static final int FLAG_ACTIVITY_NEW_TASK = 268435456;
    public static final int FLAG_ACTIVITY_SINGLE_TOP = 536870912;
    public static final int FLAG_ACTIVITY_NO_HISTORY = 1073741824;

    private String action;
    private Uri data;
    private String type;
    private String targetPackage;
    private Class<?> targetClass;
    private String targetClassName = "";
    private int flags;
    private final Set<String> categories = new LinkedHashSet<>();
    private Bundle extras = new Bundle();

    public Intent() {
    }

    public Intent(Intent o) {
        action = o.action;
        data = o.data;
        type = o.type;
        targetPackage = o.targetPackage;
        targetClass = o.targetClass;
        targetClassName = o.targetClassName;
        flags = o.flags;
        categories.addAll(o.categories);
        extras = new Bundle(o.extras);
    }

    public Intent(String action) {
        this.action = action;
    }

    public Intent(String action, Uri uri) {
        this.action = action;
        this.data = uri;
    }

    public Intent(Context packageContext, Class<?> cls) {
        setClass(packageContext, cls);
    }

    public static Intent createChooser(Intent target, CharSequence title) {
        Intent i = new Intent(ACTION_CHOOSER);
        i.extras.putParcelable(EXTRA_INTENT, target);
        if (title != null) i.putExtra(EXTRA_TITLE, title);
        return i;
    }

    /** Extras cross activities as copies, so later changes to the original object are not seen. */
    public void labCopyExtras() {
        for (Map.Entry<String, Object> e : extras.labMap().entrySet()) {
            Object v = e.getValue();
            if (v == null || v instanceof String || v instanceof Number || v instanceof Boolean || v instanceof Character || !(v instanceof Serializable)) continue;
            try {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                new ObjectOutputStream(out).writeObject(v);
                e.setValue(new ObjectInputStream(new ByteArrayInputStream(out.toByteArray())) {
                    @Override
                    protected Class<?> resolveClass(java.io.ObjectStreamClass d) throws IOException, ClassNotFoundException {
                        return Class.forName(d.getName(), false, Thread.currentThread().getContextClassLoader());
                    }
                }.readObject());
            } catch (IOException | ClassNotFoundException x) {
                throw new RuntimeException("Parcelable encountered IOException writing serializable object (name = " + v.getClass().getName() + ")", x);
            }
        }
    }

    /** LabRunner has always reported a missing action as an empty text. */
    public String getAction() { return action == null && !LabRuntime.active ? "" : action; }
    public Intent setAction(String action) { this.action = action; return this; }
    public Uri getData() { return data; }
    public String getDataString() { return data == null ? null : data.toString(); }
    public Intent setData(Uri data) { this.data = data; this.type = null; return this; }
    public String getType() { return type; }
    public Intent setType(String type) { this.type = type; this.data = null; return this; }
    public Intent setDataAndType(Uri data, String type) { this.data = data; this.type = type; return this; }
    public Intent addCategory(String category) { categories.add(category); return this; }
    public Set<String> getCategories() { return categories.isEmpty() ? null : categories; }
    public boolean hasCategory(String category) { return categories.contains(category); }
    public Intent setPackage(String packageName) { targetPackage = packageName; return this; }
    public String getPackage() { return targetPackage; }
    public int getFlags() { return flags; }
    public Intent setFlags(int flags) { this.flags = flags; return this; }
    public Intent addFlags(int flags) { this.flags |= flags; return this; }

    public Intent setClass(Context packageContext, Class<?> cls) {
        if (packageContext == null && LabRuntime.active) throw new NullPointerException("Attempt to invoke virtual method 'java.lang.String android.content.Context.getPackageName()' on a null object reference");
        targetClass = cls;
        targetClassName = cls != null ? cls.getName() : "";
        return this;
    }

    public Intent setClassName(String packageName, String className) { targetClassName = className; return this; }
    public Intent setClassName(Context packageContext, String className) { targetClassName = className; return this; }
    public Intent setComponent(ComponentName c) { targetClassName = c == null ? "" : c.getClassName(); return this; }
    public ComponentName getComponent() { return targetClassName.isEmpty() ? null : new ComponentName(LabRuntime.packageName, targetClassName); }

    public ComponentName resolveActivity(PackageManager pm) {
        return targetClassName.isEmpty() ? new ComponentName("com.android.intentresolver", "ResolverActivity") : getComponent();
    }

    public Class<?> getTargetClass() { return targetClass; }
    public String getTargetClassName() { return targetClassName; }
    public Map<String, Object> getExtrasMap() { return extras.labMap(); }

    public Bundle getExtras() { return extras.isEmpty() ? null : new Bundle(extras); }
    public boolean hasExtra(String name) { return extras.containsKey(name); }
    public void removeExtra(String name) { extras.remove(name); }
    public Intent putExtras(Bundle b) { extras.putAll(b); return this; }
    public Intent putExtras(Intent src) { extras.putAll(src.extras); return this; }
    public Intent replaceExtras(Bundle b) { extras = new Bundle(b); return this; }

    public Intent putExtra(String name, String value) { extras.putString(name, value); return this; }
    public Intent putExtra(String name, CharSequence value) { extras.putCharSequence(name, value); return this; }
    public Intent putExtra(String name, int value) { extras.putInt(name, value); return this; }
    public Intent putExtra(String name, boolean value) { extras.putBoolean(name, value); return this; }
    public Intent putExtra(String name, double value) { extras.putDouble(name, value); return this; }
    public Intent putExtra(String name, float value) { extras.putFloat(name, value); return this; }
    public Intent putExtra(String name, long value) { extras.putLong(name, value); return this; }
    public Intent putExtra(String name, char value) { extras.putChar(name, value); return this; }
    public Intent putExtra(String name, byte value) { extras.putByte(name, value); return this; }
    public Intent putExtra(String name, short value) { extras.putShort(name, value); return this; }
    public Intent putExtra(String name, String[] value) { extras.putStringArray(name, value); return this; }
    public Intent putExtra(String name, int[] value) { extras.putIntArray(name, value); return this; }
    public Intent putExtra(String name, double[] value) { extras.putDoubleArray(name, value); return this; }
    public Intent putExtra(String name, float[] value) { extras.putFloatArray(name, value); return this; }
    public Intent putExtra(String name, long[] value) { extras.putLongArray(name, value); return this; }
    public Intent putExtra(String name, boolean[] value) { extras.putBooleanArray(name, value); return this; }
    public Intent putExtra(String name, byte[] value) { extras.putByteArray(name, value); return this; }
    public Intent putExtra(String name, Serializable value) { extras.putSerializable(name, value); return this; }
    public Intent putExtra(String name, Parcelable value) { extras.putParcelable(name, value); return this; }
    public Intent putExtra(String name, Bundle value) { extras.putBundle(name, value); return this; }
    public Intent putStringArrayListExtra(String name, ArrayList<String> value) { extras.putStringArrayList(name, value); return this; }
    public Intent putIntegerArrayListExtra(String name, ArrayList<Integer> value) { extras.putIntegerArrayList(name, value); return this; }
    public Intent putParcelableArrayListExtra(String name, ArrayList<? extends Parcelable> value) { extras.putParcelableArrayList(name, value); return this; }

    public String getStringExtra(String name) { return extras.getString(name); }
    public CharSequence getCharSequenceExtra(String name) { return extras.getCharSequence(name); }
    public int getIntExtra(String name, int defaultValue) { return extras.getInt(name, defaultValue); }
    public boolean getBooleanExtra(String name, boolean defaultValue) { return extras.getBoolean(name, defaultValue); }
    public double getDoubleExtra(String name, double defaultValue) { return extras.getDouble(name, defaultValue); }
    public float getFloatExtra(String name, float defaultValue) { return extras.getFloat(name, defaultValue); }
    public long getLongExtra(String name, long defaultValue) { return extras.getLong(name, defaultValue); }
    public char getCharExtra(String name, char defaultValue) { return extras.getChar(name, defaultValue); }
    public short getShortExtra(String name, short defaultValue) { return extras.getShort(name, defaultValue); }
    public String[] getStringArrayExtra(String name) { return extras.getStringArray(name); }
    public int[] getIntArrayExtra(String name) { return extras.getIntArray(name); }
    public double[] getDoubleArrayExtra(String name) { return extras.getDoubleArray(name); }
    public boolean[] getBooleanArrayExtra(String name) { return extras.getBooleanArray(name); }
    public Serializable getSerializableExtra(String name) { return extras.getSerializable(name); }
    public <T extends Serializable> T getSerializableExtra(String name, Class<T> clazz) { return extras.getSerializable(name, clazz); }
    public <T extends Parcelable> T getParcelableExtra(String name) { return extras.getParcelable(name); }
    public <T> T getParcelableExtra(String name, Class<T> clazz) { return extras.getParcelable(name, clazz); }
    public Bundle getBundleExtra(String name) { return extras.getBundle(name); }
    public ArrayList<String> getStringArrayListExtra(String name) { return extras.getStringArrayList(name); }
    public ArrayList<Integer> getIntegerArrayListExtra(String name) { return extras.getIntegerArrayList(name); }
    public <T extends Parcelable> ArrayList<T> getParcelableArrayListExtra(String name) { return extras.getParcelableArrayList(name); }

    @Override public Object clone() { return new Intent(this); }
    @Override public int describeContents() { return 0; }
    @Override public void writeToParcel(Parcel dest, int flags) { dest.writeParcelable(this, flags); }

    @Override
    public String toString() {
        return "Intent { " + (action == null ? "" : "act=" + action + " ") + (data == null ? "" : "dat=" + data + " ") + (type == null ? "" : "typ=" + type + " ")
            + (targetClassName.isEmpty() ? "" : "cmp=" + LabRuntime.packageName + "/" + targetClassName + " ") + (extras.isEmpty() ? "" : "(has extras) ") + "}";
    }
}
