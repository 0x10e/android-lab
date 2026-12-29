package android.media;

public class AudioManager {
    public static final int STREAM_RING = 2;
    public static final int STREAM_MUSIC = 3;
    public static final int STREAM_ALARM = 4;
    public static final int STREAM_NOTIFICATION = 5;

    private int volume = 7;

    public int getStreamVolume(int streamType) { return volume; }
    public int getStreamMaxVolume(int streamType) { return 15; }
    public void setStreamVolume(int streamType, int index, int flags) { volume = index; }
}
