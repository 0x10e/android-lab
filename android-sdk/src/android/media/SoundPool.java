package android.media;

import android.content.Context;

/** Silent. */
public class SoundPool {
    private int next;

    public interface OnLoadCompleteListener {
        void onLoadComplete(SoundPool soundPool, int sampleId, int status);
    }

    public SoundPool(int maxStreams, int streamType, int srcQuality) {
    }

    public static class Builder {
        public Builder setMaxStreams(int maxStreams) { return this; }
        public Builder setAudioAttributes(AudioAttributes attributes) { return this; }
        public SoundPool build() { return new SoundPool(1, AudioManager.STREAM_MUSIC, 0); }
    }

    public int load(Context context, int resId, int priority) { return ++next; }
    public final int play(int soundID, float leftVolume, float rightVolume, int priority, int loop, float rate) { return soundID; }
    public final void pause(int streamID) { }
    public final void resume(int streamID) { }
    public final void stop(int streamID) { }
    public final void autoPause() { }
    public final void release() { }
    public void setOnLoadCompleteListener(OnLoadCompleteListener listener) { }
}
