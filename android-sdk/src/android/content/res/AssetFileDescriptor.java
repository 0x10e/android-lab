package android.content.res;

import android.os.ParcelFileDescriptor;

import java.io.Closeable;
import java.io.FileDescriptor;
import java.io.FileInputStream;
import java.io.IOException;

public class AssetFileDescriptor implements Closeable {
    public static final long UNKNOWN_LENGTH = -1;
    private final ParcelFileDescriptor file;
    private final long start;
    private final long length;

    public AssetFileDescriptor(ParcelFileDescriptor fd, long startOffset, long length) {
        file = fd;
        start = startOffset;
        this.length = length;
    }

    public ParcelFileDescriptor getParcelFileDescriptor() { return file; }
    public FileDescriptor getFileDescriptor() { return file.getFileDescriptor(); }
    public long getStartOffset() { return start; }
    public long getDeclaredLength() { return length; }
    public long getLength() { return length >= 0 ? length : file.getStatSize(); }
    public FileInputStream createInputStream() throws IOException { return new FileInputStream(file.labFile()); }
    @Override public void close() throws IOException { file.close(); }
}
