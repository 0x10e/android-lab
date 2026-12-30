package android.content.res;

import android.os.ParcelFileDescriptor;
import com.lab.LabRuntime;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.util.Arrays;

/** The files in the assets folder of the project. */
public final class AssetManager implements AutoCloseable {
    public static final int ACCESS_UNKNOWN = 0;
    public static final int ACCESS_RANDOM = 1;
    public static final int ACCESS_STREAMING = 2;
    public static final int ACCESS_BUFFER = 3;

    private static final AssetManager ONE = new AssetManager();

    private AssetManager() { }

    static AssetManager get() { return ONE; }

    private static File file(String name) throws IOException {
        File root = LabRuntime.assets;
        if (root == null) throw new FileNotFoundException(name);
        File f = new File(root, name).getCanonicalFile();
        if (!f.toPath().startsWith(root.getCanonicalFile().toPath())) throw new FileNotFoundException(name);
        return f;
    }

    public InputStream open(String fileName) throws IOException {
        File f = file(fileName);
        // Names are case-sensitive on a phone, but not on Windows.
        if (!f.isFile() || !f.getName().equals(new File(fileName).getName())) throw new FileNotFoundException(fileName);
        return new FileInputStream(f);
    }

    public InputStream open(String fileName, int accessMode) throws IOException { return open(fileName); }

    public AssetFileDescriptor openFd(String fileName) throws IOException {
        open(fileName).close();
        return new AssetFileDescriptor(ParcelFileDescriptor.open(file(fileName), ParcelFileDescriptor.MODE_READ_ONLY), 0, file(fileName).length());
    }

    public String[] list(String path) throws IOException {
        String[] names = file(path).list();
        if (names == null) return new String[0];
        Arrays.sort(names);
        return names;
    }

    @Override public void close() { }
}
