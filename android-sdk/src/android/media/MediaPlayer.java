package android.media;

import android.content.Context;
import android.net.Uri;
import com.lab.LabRuntime;

import java.io.IOException;

/** Silent: keeps the playing state and nothing else. */
public class MediaPlayer {
    private boolean playing;
    private boolean looping;
    private int position;

    public interface OnCompletionListener {
        void onCompletion(MediaPlayer mp);
    }

    public interface OnPreparedListener {
        void onPrepared(MediaPlayer mp);
    }

    public interface OnErrorListener {
        boolean onError(MediaPlayer mp, int what, int extra);
    }

    public static MediaPlayer create(Context context, int resid) { return new MediaPlayer(); }
    public static MediaPlayer create(Context context, Uri uri) { return new MediaPlayer(); }
    public void setDataSource(String path) throws IOException { }
    public void setDataSource(Context context, Uri uri) throws IOException { }
    public void setDataSource(java.io.FileDescriptor fd) throws IOException { }
    public void setDataSource(java.io.FileDescriptor fd, long offset, long length) throws IOException { }
    public void setDataSource(android.content.res.AssetFileDescriptor afd) throws IOException { }
    public void setAudioStreamType(int streamtype) { }
    public void setAudioAttributes(AudioAttributes attributes) { }
    public void prepare() throws IOException { }
    public void prepareAsync() { }
    public void start() { playing = true; }
    public void pause() { playing = false; }
    public void stop() { playing = false; position = 0; }
    public void reset() { stop(); }
    public void release() { stop(); }
    public boolean isPlaying() { return playing; }
    public boolean isLooping() { return looping; }
    public void setLooping(boolean looping) { this.looping = looping; }
    public void setVolume(float leftVolume, float rightVolume) { }
    public void seekTo(int msec) { position = msec; }
    public int getCurrentPosition() { return position; }
    public int getDuration() { return 1000; }
    public void setOnCompletionListener(OnCompletionListener listener) { }
    public void setOnErrorListener(OnErrorListener listener) { }

    public void setOnPreparedListener(OnPreparedListener listener) {
        if (listener != null) LabRuntime.handler().post(() -> listener.onPrepared(this));
    }
}
