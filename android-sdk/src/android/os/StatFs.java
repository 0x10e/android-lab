package android.os;

import java.io.File;

public class StatFs {
    private final File file;
    public StatFs(String path) { file = new File(path); }
    public long getBlockSizeLong() { return 4096; }
    public long getBlockCountLong() { return file.getTotalSpace() / 4096; }
    public long getAvailableBlocksLong() { return file.getUsableSpace() / 4096; }
    public long getFreeBlocksLong() { return file.getFreeSpace() / 4096; }
    public long getAvailableBytes() { return file.getUsableSpace(); }
    public long getFreeBytes() { return file.getFreeSpace(); }
    public long getTotalBytes() { return file.getTotalSpace(); }
    @Deprecated public int getBlockSize() { return 4096; }
    @Deprecated public int getBlockCount() { return (int) Math.min(Integer.MAX_VALUE, getBlockCountLong()); }
    @Deprecated public int getAvailableBlocks() { return (int) Math.min(Integer.MAX_VALUE, getAvailableBlocksLong()); }
}
