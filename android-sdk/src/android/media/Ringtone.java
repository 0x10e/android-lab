package android.media;

import com.lab.LabRuntime;

public class Ringtone {
    private boolean playing;
    public void play() { playing = true; LabRuntime.log("I", "Ringtone", "play()"); }
    public void stop() { playing = false; }
    public boolean isPlaying() { return playing; }
    public void setLooping(boolean looping) { }
    public void setVolume(float volume) { }
    public void setAudioAttributes(AudioAttributes attributes) { }
    public String getTitle(android.content.Context context) { return "Default"; }
}
