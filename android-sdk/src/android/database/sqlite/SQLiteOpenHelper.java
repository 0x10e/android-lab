package android.database.sqlite;

import android.content.Context;
import android.database.DatabaseErrorHandler;

import java.io.File;

public abstract class SQLiteOpenHelper implements AutoCloseable {
    private final Context context;
    private final String name;
    private final int newVersion;
    private final SQLiteDatabase.CursorFactory factory;
    private SQLiteDatabase db;
    private boolean opening;

    public SQLiteOpenHelper(Context context, String name, SQLiteDatabase.CursorFactory factory, int version) {
        if (version < 1) throw new IllegalArgumentException("Version must be >= 1, was " + version);
        this.context = context;
        this.name = name;
        this.newVersion = version;
        this.factory = factory;
    }

    public SQLiteOpenHelper(Context context, String name, SQLiteDatabase.CursorFactory factory, int version, DatabaseErrorHandler errorHandler) { this(context, name, factory, version); }

    public String getDatabaseName() { return name; }
    public void setWriteAheadLoggingEnabled(boolean enabled) { }

    /** Android tries to open the database for writing here too; it only falls back to reading when the disk is full. */
    public SQLiteDatabase getReadableDatabase() { return getWritableDatabase(); }

    public SQLiteDatabase getWritableDatabase() {
        synchronized (this) {
            if (db != null && db.isOpen()) return db;
            if (opening) throw new IllegalStateException("getDatabase called recursively (onCreate / onUpgrade içinde getWritableDatabase() çağırma, gelen db parametresini kullan)");
            if (context == null && name != null) throw new NullPointerException("Attempt to invoke virtual method 'java.io.File android.content.Context.getDatabasePath(java.lang.String)' on a null object reference");
            opening = true;
            SQLiteDatabase d = null;
            try {
                if (name == null) {
                    d = SQLiteDatabase.create(factory);
                } else {
                    File f = context.getDatabasePath(name);
                    d = SQLiteDatabase.openOrCreateDatabase(f, factory);
                }
                onConfigure(d);
                int version = d.getVersion();
                if (version != newVersion) {
                    d.beginTransaction();
                    try {
                        if (version == 0) onCreate(d);
                        else if (version > newVersion) onDowngrade(d, version, newVersion);
                        else onUpgrade(d, version, newVersion);
                        d.setVersion(newVersion);
                        d.setTransactionSuccessful();
                    } finally {
                        d.endTransaction();
                    }
                }
                onOpen(d);
                db = d;
                return d;
            } finally {
                opening = false;
                if (d != null && d != db) d.close();
            }
        }
    }

    @Override
    public synchronized void close() {
        if (opening) throw new IllegalStateException("Closed during initialization");
        if (db != null && db.isOpen()) db.close();
        db = null;
    }

    public void onConfigure(SQLiteDatabase db) { }
    public abstract void onCreate(SQLiteDatabase db);
    public abstract void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion);
    public void onDowngrade(SQLiteDatabase db, int oldVersion, int newVersion) { throw new SQLiteException("Can't downgrade database from version " + oldVersion + " to " + newVersion); }
    public void onOpen(SQLiteDatabase db) { }
}
