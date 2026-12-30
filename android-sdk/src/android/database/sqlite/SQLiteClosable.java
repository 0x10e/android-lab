package android.database.sqlite;

import java.io.Closeable;

public abstract class SQLiteClosable implements Closeable {
    protected void onAllReferencesReleased() { }
    @Override public void close() { onAllReferencesReleased(); }
}
