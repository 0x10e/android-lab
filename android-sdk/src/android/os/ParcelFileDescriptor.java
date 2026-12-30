package android.os;

import java.io.Closeable;
import java.io.File;
import java.io.FileDescriptor;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.RandomAccessFile;

public class ParcelFileDescriptor implements Closeable {
    public static final int MODE_READ_ONLY = 0x10000000;
    public static final int MODE_WRITE_ONLY = 0x20000000;
    public static final int MODE_READ_WRITE = 0x30000000;
    public static final int MODE_CREATE = 0x08000000;
    public static final int MODE_TRUNCATE = 0x04000000;
    public static final int MODE_APPEND = 0x02000000;

    private final File file;
    private final RandomAccessFile open;

    private ParcelFileDescriptor(File file, RandomAccessFile open) {
        this.file = file;
        this.open = open;
    }

    public static ParcelFileDescriptor open(File file, int mode) throws FileNotFoundException {
        if (!file.exists() && (mode & MODE_CREATE) == 0) throw new FileNotFoundException(file + ": open failed: ENOENT (No such file or directory)");
        RandomAccessFile f = new RandomAccessFile(file, (mode & MODE_WRITE_ONLY) == 0 ? "r" : "rw");
        try { if ((mode & MODE_TRUNCATE) != 0) f.setLength(0); } catch (IOException e) { throw new FileNotFoundException(e.getMessage()); }
        return new ParcelFileDescriptor(file, f);
    }

    public static int parseMode(String mode) {
        switch (mode) {
            case "r": return MODE_READ_ONLY;
            case "w": case "wt": return MODE_WRITE_ONLY | MODE_CREATE | MODE_TRUNCATE;
            case "wa": return MODE_WRITE_ONLY | MODE_CREATE | MODE_APPEND;
            case "rw": return MODE_READ_WRITE | MODE_CREATE;
            case "rwt": return MODE_READ_WRITE | MODE_CREATE | MODE_TRUNCATE;
            default: throw new IllegalArgumentException("Bad mode '" + mode + "'");
        }
    }

    public File labFile() { return file; }
    public FileDescriptor getFileDescriptor() { try { return open.getFD(); } catch (IOException e) { return null; } }
    public long getStatSize() { return file.length(); }
    public int getFd() { return 42; }
    @Override public void close() throws IOException { open.close(); }

    public static class AutoCloseInputStream extends FileInputStream {
        public AutoCloseInputStream(ParcelFileDescriptor pfd) { super(pfd.getFileDescriptor()); }
    }

    public static class AutoCloseOutputStream extends FileOutputStream {
        public AutoCloseOutputStream(ParcelFileDescriptor pfd) { super(pfd.getFileDescriptor()); }
    }
}
