package android.content;

import android.database.ContentObserver;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.os.ParcelFileDescriptor;
import com.lab.LabProviders;
import com.lab.LabRuntime;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;

/** Reaches the content providers of the app, its files and its resources. */
public abstract class ContentResolver {
    public static final String SCHEME_CONTENT = "content";
    public static final String SCHEME_FILE = "file";
    public static final String SCHEME_ANDROID_RESOURCE = "android.resource";
    public static final String CURSOR_ITEM_BASE_TYPE = "vnd.android.cursor.item";
    public static final String CURSOR_DIR_BASE_TYPE = "vnd.android.cursor.dir";
    public static final int NOTIFY_INSERT = 4;
    public static final int NOTIFY_UPDATE = 8;
    public static final int NOTIFY_DELETE = 16;

    private static final class Watch {
        Uri uri;
        boolean below;
        ContentObserver observer;
    }

    private static final List<Watch> WATCHES = new ArrayList<>();

    static final class Lab extends ContentResolver {
        static final Lab ONE = new Lab();
    }

    private static ContentProvider provider(Uri uri, boolean needed) {
        ContentProvider p = LabProviders.of(uri);
        if (p == null && needed) throw new IllegalArgumentException("Unknown URL " + uri);
        return p;
    }

    public final Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
        ContentProvider p = provider(uri, false);
        if (p == null) {
            LabRuntime.log("E", "ActivityThread", "Failed to find provider info for " + uri.getAuthority());
            LabRuntime.warn("The virtual phone has no contacts, pictures or other shared data of the system: query() returns null for " + uri + " / Sanal telefonda sistemin paylaşılan verileri yok");
            return null;
        }
        return p.query(uri, projection, selection, selectionArgs, sortOrder);
    }

    public final Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder, android.os.CancellationSignal signal) { return query(uri, projection, selection, selectionArgs, sortOrder); }
    public final Uri insert(Uri uri, ContentValues values) { return provider(uri, true).insert(uri, values); }
    public final int bulkInsert(Uri uri, ContentValues[] values) { return provider(uri, true).bulkInsert(uri, values); }
    public final int delete(Uri uri, String where, String[] selectionArgs) { return provider(uri, true).delete(uri, where, selectionArgs); }
    public final int update(Uri uri, ContentValues values, String where, String[] selectionArgs) { return provider(uri, true).update(uri, values, where, selectionArgs); }
    public final Bundle call(Uri uri, String method, String arg, Bundle extras) { return provider(uri, true).call(method, arg, extras); }

    public final String getType(Uri uri) {
        if (!SCHEME_CONTENT.equals(uri.getScheme())) return null;
        ContentProvider p = provider(uri, false);
        return p == null ? null : p.getType(uri);
    }

    public final InputStream openInputStream(Uri uri) throws FileNotFoundException {
        if (SCHEME_FILE.equals(uri.getScheme())) return new FileInputStream(new File(uri.getPath()));
        if (SCHEME_ANDROID_RESOURCE.equals(uri.getScheme())) {
            List<String> path = uri.getPathSegments();
            int id = path.size() == 1 ? Integer.parseInt(path.get(0)) : path.size() == 2 ? LabRuntime.res.idOf("@" + path.get(0) + "/" + path.get(1), 0) : 0;
            if (id == 0) throw new FileNotFoundException("No resource found for: " + uri);
            return android.content.res.Resources.getSystem().openRawResource(id);
        }
        return new FileInputStream(openFileDescriptor(uri, "r").labFile());
    }

    public final OutputStream openOutputStream(Uri uri) throws FileNotFoundException { return openOutputStream(uri, "w"); }

    public final OutputStream openOutputStream(Uri uri, String mode) throws FileNotFoundException {
        return new FileOutputStream(SCHEME_FILE.equals(uri.getScheme()) ? new File(uri.getPath()) : openFileDescriptor(uri, mode).labFile(), mode.contains("a"));
    }

    public final ParcelFileDescriptor openFileDescriptor(Uri uri, String mode) throws FileNotFoundException {
        if (SCHEME_FILE.equals(uri.getScheme())) return ParcelFileDescriptor.open(new File(uri.getPath()), ParcelFileDescriptor.parseMode(mode));
        ContentProvider p = provider(uri, false);
        ParcelFileDescriptor f = p == null ? null : p.openFile(uri, mode);
        if (f == null) throw new FileNotFoundException("No content provider: " + uri);
        return f;
    }

    public final android.content.res.AssetFileDescriptor openAssetFileDescriptor(Uri uri, String mode) throws FileNotFoundException {
        return new android.content.res.AssetFileDescriptor(openFileDescriptor(uri, mode), 0, android.content.res.AssetFileDescriptor.UNKNOWN_LENGTH);
    }

    public final void registerContentObserver(Uri uri, boolean notifyForDescendants, ContentObserver observer) {
        Watch w = new Watch();
        w.uri = uri;
        w.below = notifyForDescendants;
        w.observer = observer;
        synchronized (WATCHES) { WATCHES.add(w); }
    }

    public final void unregisterContentObserver(ContentObserver observer) { synchronized (WATCHES) { WATCHES.removeIf(w -> w.observer == observer); } }
    public void notifyChange(Uri uri, ContentObserver observer) { notifyChange(uri, observer, 0); }
    public void notifyChange(Uri uri, ContentObserver observer, boolean syncToNetwork) { notifyChange(uri, observer, 0); }

    public void notifyChange(Uri uri, ContentObserver observer, int flags) {
        List<Watch> now;
        synchronized (WATCHES) { now = new ArrayList<>(WATCHES); }
        String s = uri.toString();
        for (Watch w : now) {
            String mine = w.uri.toString();
            if (w.observer != observer && (s.equals(mine) || mine.startsWith(s + "/") || w.below && s.startsWith(mine + "/"))) w.observer.dispatchChange(false, uri);
        }
    }

    public void takePersistableUriPermission(Uri uri, int modeFlags) { }
}
