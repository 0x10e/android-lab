package android.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.drawable.Icon;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Bundle;
import android.os.Parcel;
import android.os.Parcelable;

import java.util.ArrayList;
import java.util.List;

public class Notification implements Parcelable {
    public static final int DEFAULT_ALL = -1;
    public static final int DEFAULT_SOUND = 1;
    public static final int DEFAULT_VIBRATE = 2;
    public static final int DEFAULT_LIGHTS = 4;
    public static final int FLAG_SHOW_LIGHTS = 1;
    public static final int FLAG_ONGOING_EVENT = 2;
    public static final int FLAG_INSISTENT = 4;
    public static final int FLAG_ONLY_ALERT_ONCE = 8;
    public static final int FLAG_AUTO_CANCEL = 16;
    public static final int FLAG_NO_CLEAR = 32;
    public static final int FLAG_FOREGROUND_SERVICE = 64;
    public static final int FLAG_GROUP_SUMMARY = 512;
    public static final int PRIORITY_DEFAULT = 0;
    public static final int PRIORITY_LOW = -1;
    public static final int PRIORITY_MIN = -2;
    public static final int PRIORITY_HIGH = 1;
    public static final int PRIORITY_MAX = 2;
    public static final int VISIBILITY_PUBLIC = 1;
    public static final int VISIBILITY_PRIVATE = 0;
    public static final int VISIBILITY_SECRET = -1;
    public static final int COLOR_DEFAULT = 0;
    public static final String CATEGORY_ALARM = "alarm";
    public static final String CATEGORY_CALL = "call";
    public static final String CATEGORY_EVENT = "event";
    public static final String CATEGORY_MESSAGE = "msg";
    public static final String CATEGORY_PROGRESS = "progress";
    public static final String CATEGORY_REMINDER = "reminder";
    public static final String CATEGORY_SERVICE = "service";
    public static final String CATEGORY_STATUS = "status";
    public static final String EXTRA_TITLE = "android.title";
    public static final String EXTRA_TEXT = "android.text";
    public static final String EXTRA_SUB_TEXT = "android.subText";
    public static final String EXTRA_BIG_TEXT = "android.bigText";
    public static final String EXTRA_PROGRESS = "android.progress";
    public static final String EXTRA_PROGRESS_MAX = "android.progressMax";

    public long when = System.currentTimeMillis();
    public int icon;
    public int number;
    public int flags;
    public int defaults;
    public int priority;
    public int color;
    public int visibility;
    public int ledARGB, ledOnMS, ledOffMS;
    public String category;
    public PendingIntent contentIntent;
    public PendingIntent deleteIntent;
    public PendingIntent fullScreenIntent;
    public CharSequence tickerText;
    public Bitmap largeIcon;
    public Uri sound;
    public long[] vibrate;
    public Bundle extras = new Bundle();
    public Action[] actions;

    /** What the shade shows in the open state. */
    public String labChannel;
    public Icon labIcon, labLarge;
    public boolean labShowWhen = true, labChronometer, labEndless;
    public int labMax, labProgress;
    public long labTimeout;
    public String labGroup;
    public CharSequence labBigTitle, labSummary, labBig;
    public Bitmap labPicture;
    public List<CharSequence> labLines;

    public Notification() { }

    public String getChannelId() { return labChannel; }
    public String getGroup() { return labGroup; }
    public Icon getSmallIcon() { return labIcon; }
    public Icon getLargeIcon() { return labLarge; }
    public long getTimeoutAfter() { return labTimeout; }
    @Override public int describeContents() { return 0; }
    @Override public void writeToParcel(Parcel dest, int f) { dest.writeParcelable(this, f); }

    @Override
    public String toString() {
        return "Notification(channel=" + labChannel + " shortcut=null contentView=null vibrate=null sound=null defaults=0x" + Integer.toHexString(defaults) + " flags=0x" + Integer.toHexString(flags) + " color=0x" + String.format("%08x", color) + " vis=PRIVATE)";
    }

    public static class Action {
        public final int icon;
        public final CharSequence title;
        public final PendingIntent actionIntent;
        private final RemoteInput[] inputs;

        @Deprecated public Action(int icon, CharSequence title, PendingIntent intent) { this(icon, title, intent, null); }
        public Action(int icon, CharSequence title, PendingIntent intent, RemoteInput[] inputs) { this.icon = icon; this.title = title; actionIntent = intent; this.inputs = inputs; }
        public RemoteInput[] getRemoteInputs() { return inputs; }
        public Icon getIcon() { return icon == 0 ? null : Icon.createWithResource("", icon); }

        public static final class Builder {
            private final int icon;
            private final CharSequence title;
            private final PendingIntent intent;
            private final List<RemoteInput> inputs = new ArrayList<>();
            @Deprecated public Builder(int icon, CharSequence title, PendingIntent intent) { this.icon = icon; this.title = title; this.intent = intent; }
            public Builder(Icon icon, CharSequence title, PendingIntent intent) { this(icon == null ? 0 : icon.getResId(), title, intent); }
            public Builder addRemoteInput(RemoteInput remoteInput) { inputs.add(remoteInput); return this; }
            public Builder setAllowGeneratedReplies(boolean allow) { return this; }
            public Action build() { return new Action(icon, title, intent, inputs.isEmpty() ? null : inputs.toArray(new RemoteInput[0])); }
        }
    }

    public abstract static class Style {
        protected Builder mBuilder;
        CharSequence bigTitle, summary;
        public void setBuilder(Builder builder) { mBuilder = builder; if (builder != null) builder.setStyle(this); }
        public Notification build() { return mBuilder.build(); }
        abstract void apply(Notification n);
    }

    public static class BigTextStyle extends Style {
        private CharSequence text;
        public BigTextStyle() { }
        @Deprecated public BigTextStyle(Builder builder) { setBuilder(builder); }
        public BigTextStyle setBigContentTitle(CharSequence title) { bigTitle = title; return this; }
        public BigTextStyle setSummaryText(CharSequence cs) { summary = cs; return this; }
        public BigTextStyle bigText(CharSequence cs) { text = cs; return this; }
        @Override void apply(Notification n) { n.labBig = text; n.extras.putCharSequence(EXTRA_BIG_TEXT, text); }
    }

    public static class BigPictureStyle extends Style {
        private Bitmap picture;
        public BigPictureStyle() { }
        @Deprecated public BigPictureStyle(Builder builder) { setBuilder(builder); }
        public BigPictureStyle setBigContentTitle(CharSequence title) { bigTitle = title; return this; }
        public BigPictureStyle setSummaryText(CharSequence cs) { summary = cs; return this; }
        public BigPictureStyle bigPicture(Bitmap b) { picture = b; return this; }
        public BigPictureStyle bigLargeIcon(Bitmap b) { return this; }
        @Override void apply(Notification n) { n.labPicture = picture; }
    }

    public static class InboxStyle extends Style {
        private final List<CharSequence> lines = new ArrayList<>();
        public InboxStyle() { }
        @Deprecated public InboxStyle(Builder builder) { setBuilder(builder); }
        public InboxStyle setBigContentTitle(CharSequence title) { bigTitle = title; return this; }
        public InboxStyle setSummaryText(CharSequence cs) { summary = cs; return this; }
        public InboxStyle addLine(CharSequence cs) { lines.add(cs); return this; }
        @Override void apply(Notification n) { n.labLines = new ArrayList<>(lines); }
    }

    public static class MediaStyle extends Style {
        public MediaStyle setShowActionsInCompactView(int... actions) { return this; }
        @Override void apply(Notification n) { }
    }

    public static class Builder {
        private final Notification n = new Notification();
        private final List<Action> actions = new ArrayList<>();
        private Style style;

        public Builder(Context context, String channelId) {
            if (context == null) throw new NullPointerException("Attempt to invoke virtual method 'android.content.pm.ApplicationInfo android.content.Context.getApplicationInfo()' on a null object reference");
            n.labChannel = channelId;
        }

        @Deprecated public Builder(Context context) { this(context, null); }

        public Notification labNotification() { return n; }
        public Builder setChannelId(String channelId) { n.labChannel = channelId; return this; }
        public Builder setContentTitle(CharSequence title) { n.extras.putCharSequence(EXTRA_TITLE, title); return this; }
        public Builder setContentText(CharSequence text) { n.extras.putCharSequence(EXTRA_TEXT, text); return this; }
        public Builder setSubText(CharSequence text) { n.extras.putCharSequence(EXTRA_SUB_TEXT, text); return this; }
        public Builder setContentInfo(CharSequence info) { return setSubText(info); }
        public Builder setSmallIcon(int icon) { n.icon = icon; n.labIcon = icon == 0 ? null : Icon.createWithResource("", icon); return this; }
        public Builder setSmallIcon(Icon icon) { n.labIcon = icon; n.icon = icon == null ? 0 : icon.getResId(); return this; }
        public Builder setLargeIcon(Bitmap b) { n.largeIcon = b; n.labLarge = b == null ? null : Icon.createWithBitmap(b); return this; }
        public Builder setLargeIcon(Icon icon) { n.labLarge = icon; return this; }
        public Builder setContentIntent(PendingIntent intent) { n.contentIntent = intent; return this; }
        public Builder setDeleteIntent(PendingIntent intent) { n.deleteIntent = intent; return this; }
        public Builder setFullScreenIntent(PendingIntent intent, boolean highPriority) { n.fullScreenIntent = intent; return this; }
        public Builder setTicker(CharSequence tickerText) { n.tickerText = tickerText; return this; }
        public Builder setWhen(long when) { n.when = when; return this; }
        public Builder setShowWhen(boolean show) { n.labShowWhen = show; return this; }
        public Builder setUsesChronometer(boolean b) { n.labChronometer = b; return this; }
        public Builder setNumber(int number) { n.number = number; return this; }
        public Builder setPriority(int pri) { n.priority = pri; return this; }
        public Builder setDefaults(int defaults) { n.defaults = defaults; return this; }
        public Builder setSound(Uri sound) { n.sound = sound; return this; }
        public Builder setSound(Uri sound, AudioAttributes audioAttributes) { return setSound(sound); }
        public Builder setVibrate(long[] pattern) { n.vibrate = pattern; return this; }
        public Builder setLights(int argb, int onMs, int offMs) { n.ledARGB = argb; n.ledOnMS = onMs; n.ledOffMS = offMs; return this; }
        public Builder setColor(int argb) { n.color = argb; return this; }
        public Builder setColorized(boolean colorize) { return this; }
        public Builder setCategory(String category) { n.category = category; return this; }
        public Builder setVisibility(int visibility) { n.visibility = visibility; return this; }
        public Builder setGroup(String groupKey) { n.labGroup = groupKey; return this; }
        public Builder setGroupSummary(boolean isGroupSummary) { return flag(FLAG_GROUP_SUMMARY, isGroupSummary); }
        public Builder setSortKey(String sortKey) { return this; }
        public Builder setTimeoutAfter(long durationMs) { n.labTimeout = durationMs; return this; }
        public Builder setForegroundServiceBehavior(int behavior) { return this; }
        public Builder setProgress(int max, int progress, boolean indeterminate) { n.labMax = max; n.labProgress = progress; n.labEndless = indeterminate; n.extras.putInt(EXTRA_PROGRESS, progress); n.extras.putInt(EXTRA_PROGRESS_MAX, max); return this; }
        public Builder setAutoCancel(boolean autoCancel) { return flag(FLAG_AUTO_CANCEL, autoCancel); }
        public Builder setOngoing(boolean ongoing) { return flag(FLAG_ONGOING_EVENT, ongoing); }
        public Builder setOnlyAlertOnce(boolean onlyAlertOnce) { return flag(FLAG_ONLY_ALERT_ONCE, onlyAlertOnce); }
        private Builder flag(int f, boolean on) { n.flags = on ? n.flags | f : n.flags & ~f; return this; }
        public Builder addExtras(Bundle extras) { if (extras != null) n.extras.putAll(extras); return this; }
        public Builder setExtras(Bundle extras) { return addExtras(extras); }
        public Bundle getExtras() { return n.extras; }
        @Deprecated public Builder addAction(int icon, CharSequence title, PendingIntent intent) { return addAction(new Action(icon, title, intent)); }
        public Builder addAction(Action action) { if (action != null) actions.add(action); return this; }
        public Builder setActions(Action... list) { actions.clear(); for (Action a : list) addAction(a); return this; }

        public Builder setStyle(Style style) {
            if (this.style == style) return this;
            this.style = style;
            if (style != null) style.setBuilder(this);
            return this;
        }

        /** Every call makes a new object, so a builder can be used again for an update. */
        public Notification build() {
            Notification x = new Notification();
            x.when = n.when; x.icon = n.icon; x.number = n.number; x.flags = n.flags; x.defaults = n.defaults; x.priority = n.priority; x.color = n.color; x.visibility = n.visibility;
            x.category = n.category; x.contentIntent = n.contentIntent; x.deleteIntent = n.deleteIntent; x.fullScreenIntent = n.fullScreenIntent; x.tickerText = n.tickerText;
            x.largeIcon = n.largeIcon; x.sound = n.sound; x.vibrate = n.vibrate; x.extras = new Bundle(n.extras);
            x.labChannel = n.labChannel; x.labIcon = n.labIcon; x.labLarge = n.labLarge; x.labShowWhen = n.labShowWhen; x.labChronometer = n.labChronometer; x.labEndless = n.labEndless;
            x.labMax = n.labMax; x.labProgress = n.labProgress; x.labTimeout = n.labTimeout; x.labGroup = n.labGroup;
            x.actions = actions.isEmpty() ? null : actions.toArray(new Action[0]);
            if (style != null) {
                x.labBigTitle = style.bigTitle;
                x.labSummary = style.summary;
                style.apply(x);
            }
            return x;
        }

        @Deprecated public Notification getNotification() { return build(); }
    }
}
