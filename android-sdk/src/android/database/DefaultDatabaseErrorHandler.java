package android.database;

import android.database.sqlite.SQLiteDatabase;

public final class DefaultDatabaseErrorHandler implements DatabaseErrorHandler {
    @Override public void onCorruption(SQLiteDatabase dbObj) { dbObj.close(); }
}
