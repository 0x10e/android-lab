package androidx.core.app;

import android.app.Notification;
import android.app.PendingIntent;
import android.content.Context;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Bundle;

import java.util.ArrayList;
import java.util.List;

public class NotificationCompat {
    public static final int DEFAULT_ALL = -1;
    public static final int DEFAULT_SOUND = 1;
    public static final int DEFAULT_VIBRATE = 2;
    public static final int DEFAULT_LIGHTS = 4;
    public static final int PRIORITY_DEFAULT = 0;
    public static final int PRIORITY_LOW = -1;
    public static final int PRIORITY_MIN = -2;
    public static final int PRIORITY_HIGH = 1;
    public static final int PRIORITY_MAX = 2;
    public static final int VISIBILITY_PUBLIC = 1;
    public static final int VISIBILITY_PRIVATE = 0;
    public static final int VISIBILITY_SECRET = -1;
    public static final int COLOR_DEFAULT = 0;
    public static final int FOREGROUND_SERVICE_DEFAULT = 0;
    public static final int FOREGROUND_SERVICE_IMMEDIATE = 1;
    public static final int FOREGROUND_SERVICE_DEFERRED = 2;
    public static final int FLAG_ONGOING_EVENT = 2;
    public static final int FLAG_AUTO_CANCEL = 16;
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

    public abstract static class Style {
        Notification.Style real;
        protected Builder mBuilder;
        public void setBuilder(Builder builder) { mBuilder = builder; if (builder != null) builder.setStyle(this); }
        public Notification build() { return mBuilder.build(); }
        void prepare() { }
    }

    public static class BigTextStyle extends Style {
        private final Notification.BigTextStyle s = new Notification.BigTextStyle();
        public BigTextStyle() { real = s; }
        public BigTextStyle(Builder builder) { this(); setBuilder(builder); }
        public BigTextStyle setBigContentTitle(CharSequence title) { s.setBigContentTitle(title); return this; }
        public BigTextStyle setSummaryText(CharSequence cs) { s.setSummaryText(cs); return this; }
        public BigTextStyle bigText(CharSequence cs) { s.bigText(cs); return this; }
    }

    public static class BigPictureStyle extends Style {
        private final Notification.BigPictureStyle s = new Notification.BigPictureStyle();
        public BigPictureStyle() { real = s; }
        public BigPictureStyle(Builder builder) { this(); setBuilder(builder); }
        public BigPictureStyle setBigContentTitle(CharSequence title) { s.setBigContentTitle(title); return this; }
        public BigPictureStyle setSummaryText(CharSequence cs) { s.setSummaryText(cs); return this; }
        public BigPictureStyle bigPicture(Bitmap b) { s.bigPicture(b); return this; }
        public BigPictureStyle bigLargeIcon(Bitmap b) { return this; }
    }

    public static class InboxStyle extends Style {
        private final Notification.InboxStyle s = new Notification.InboxStyle();
        public InboxStyle() { real = s; }
        public InboxStyle(Builder builder) { this(); setBuilder(builder); }
        public InboxStyle setBigContentTitle(CharSequence title) { s.setBigContentTitle(title); return this; }
        public InboxStyle setSummaryText(CharSequence cs) { s.setSummaryText(cs); return this; }
        public InboxStyle addLine(CharSequence cs) { s.addLine(cs); return this; }
    }

    /** A conversation; shown as "name: text" lines. */
    public static class MessagingStyle extends Style {
        public static final class Message {
            final CharSequence text;
            final CharSequence sender;
            public Message(CharSequence text, long timestamp, CharSequence sender) { this.text = text; this.sender = sender; }
            public Message(CharSequence text, long timestamp, Person person) { this(text, timestamp, person == null ? null : person.getName()); }
        }

        private final CharSequence me;
        private CharSequence title;
        private final List<Message> messages = new ArrayList<>();
        @Deprecated public MessagingStyle(CharSequence userDisplayName) { me = userDisplayName; }
        public MessagingStyle(Person user) { me = user.getName(); }
        public MessagingStyle setConversationTitle(CharSequence conversationTitle) { title = conversationTitle; return this; }
        public MessagingStyle setGroupConversation(boolean isGroupConversation) { return this; }
        public MessagingStyle addMessage(CharSequence text, long timestamp, CharSequence sender) { return addMessage(new Message(text, timestamp, sender)); }
        public MessagingStyle addMessage(CharSequence text, long timestamp, Person person) { return addMessage(new Message(text, timestamp, person)); }
        public MessagingStyle addMessage(Message message) { messages.add(message); return this; }

        @Override
        void prepare() {
            Notification.InboxStyle s = new Notification.InboxStyle();
            s.setBigContentTitle(title);
            for (Message m : messages) s.addLine((m.sender == null ? me : m.sender) + ": " + m.text);
            real = s;
        }
    }

    public static class Action {
        final Notification.Action real;
        public final CharSequence title;
        public final PendingIntent actionIntent;
        public final int icon;

        public Action(int icon, CharSequence title, PendingIntent intent) { this(new Notification.Action(icon, title, intent)); }
        Action(Notification.Action real) { this.real = real; title = real.title; actionIntent = real.actionIntent; icon = real.icon; }

        public static final class Builder {
            private final Notification.Action.Builder real;
            public Builder(int icon, CharSequence title, PendingIntent intent) { real = new Notification.Action.Builder(icon, title, intent); }
            public Builder addRemoteInput(RemoteInput remoteInput) { real.addRemoteInput(remoteInput.real); return this; }
            public Builder setAllowGeneratedReplies(boolean allow) { return this; }
            public Builder setSemanticAction(int action) { return this; }
            public Builder setShowsUserInterface(boolean shows) { return this; }
            public Action build() { return new Action(real.build()); }
        }
    }

    public static class Builder {
        private final Notification.Builder real;
        private Style style;
        public ArrayList<Action> mActions = new ArrayList<>();

        public Builder(Context context, String channelId) { real = new Notification.Builder(context, channelId); }
        @Deprecated public Builder(Context context) { this(context, null); }

        public Builder setChannelId(String channelId) { real.setChannelId(channelId); return this; }
        public Builder setContentTitle(CharSequence title) { real.setContentTitle(title); return this; }
        public Builder setContentText(CharSequence text) { real.setContentText(text); return this; }
        public Builder setContentInfo(CharSequence info) { real.setContentInfo(info); return this; }
        public Builder setSubText(CharSequence text) { real.setSubText(text); return this; }
        public Builder setSmallIcon(int icon) { real.setSmallIcon(icon); return this; }
        public Builder setSmallIcon(androidx.core.graphics.drawable.IconCompat icon) { real.setSmallIcon(icon.toIcon(null)); return this; }
        public Builder setLargeIcon(Bitmap icon) { real.setLargeIcon(icon); return this; }
        public Builder setLargeIcon(android.graphics.drawable.Icon icon) { real.setLargeIcon(icon); return this; }
        public Builder setContentIntent(PendingIntent intent) { real.setContentIntent(intent); return this; }
        public Builder setDeleteIntent(PendingIntent intent) { real.setDeleteIntent(intent); return this; }
        public Builder setFullScreenIntent(PendingIntent intent, boolean highPriority) { real.setFullScreenIntent(intent, highPriority); return this; }
        public Builder setTicker(CharSequence tickerText) { real.setTicker(tickerText); return this; }
        public Builder setWhen(long when) { real.setWhen(when); return this; }
        public Builder setShowWhen(boolean show) { real.setShowWhen(show); return this; }
        public Builder setUsesChronometer(boolean b) { real.setUsesChronometer(b); return this; }
        public Builder setNumber(int number) { real.setNumber(number); return this; }
        public Builder setPriority(int pri) { real.setPriority(pri); return this; }
        public Builder setDefaults(int defaults) { real.setDefaults(defaults); return this; }
        public Builder setSound(Uri sound) { real.setSound(sound); return this; }
        public Builder setSilent(boolean silent) { return this; }
        public Builder setVibrate(long[] pattern) { real.setVibrate(pattern); return this; }
        public Builder setLights(int argb, int onMs, int offMs) { real.setLights(argb, onMs, offMs); return this; }
        public Builder setColor(int argb) { real.setColor(argb); return this; }
        public Builder setColorized(boolean colorize) { return this; }
        public Builder setCategory(String category) { real.setCategory(category); return this; }
        public Builder setVisibility(int visibility) { real.setVisibility(visibility); return this; }
        public Builder setGroup(String groupKey) { real.setGroup(groupKey); return this; }
        public Builder setGroupSummary(boolean isGroupSummary) { real.setGroupSummary(isGroupSummary); return this; }
        public Builder setSortKey(String sortKey) { return this; }
        public Builder setTimeoutAfter(long durationMs) { real.setTimeoutAfter(durationMs); return this; }
        public Builder setForegroundServiceBehavior(int behavior) { return this; }
        public Builder setProgress(int max, int progress, boolean indeterminate) { real.setProgress(max, progress, indeterminate); return this; }
        public Builder setAutoCancel(boolean autoCancel) { real.setAutoCancel(autoCancel); return this; }
        public Builder setOngoing(boolean ongoing) { real.setOngoing(ongoing); return this; }
        public Builder setOnlyAlertOnce(boolean onlyAlertOnce) { real.setOnlyAlertOnce(onlyAlertOnce); return this; }
        public Builder addExtras(Bundle extras) { real.addExtras(extras); return this; }
        public Builder setExtras(Bundle extras) { real.setExtras(extras); return this; }
        public Bundle getExtras() { return real.getExtras(); }
        public Builder addAction(int icon, CharSequence title, PendingIntent intent) { return addAction(new Action(icon, title, intent)); }
        public Builder addAction(Action action) { if (action != null) mActions.add(action); return this; }
        public Builder clearActions() { mActions.clear(); return this; }

        public Builder setStyle(Style style) {
            if (this.style == style) return this;
            this.style = style;
            if (style != null) style.setBuilder(this);
            return this;
        }

        public Notification build() {
            real.setActions();
            for (Action a : mActions) real.addAction(a.real);
            if (style != null) style.prepare();
            real.setStyle(style == null ? null : style.real);
            return real.build();
        }
    }
}
