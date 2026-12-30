package android.provider;

import android.content.ContentResolver;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;

public final class MediaStore {
    public static final String AUTHORITY = "media";
    public static final Uri AUTHORITY_URI = Uri.parse("content://media");
    public static final String ACTION_IMAGE_CAPTURE = "android.media.action.IMAGE_CAPTURE";
    public static final String ACTION_VIDEO_CAPTURE = "android.media.action.VIDEO_CAPTURE";
    public static final String ACTION_PICK_IMAGES = "android.provider.action.PICK_IMAGES";
    public static final String EXTRA_OUTPUT = "output";
    public static final String EXTRA_DURATION_LIMIT = "android.intent.extra.durationLimit";

    public interface MediaColumns {
        String _ID = "_id";
        String DATA = "_data";
        String SIZE = "_size";
        String DISPLAY_NAME = "_display_name";
        String TITLE = "title";
        String DATE_ADDED = "date_added";
        String DATE_MODIFIED = "date_modified";
        String MIME_TYPE = "mime_type";
        String RELATIVE_PATH = "relative_path";
        String IS_PENDING = "is_pending";
        String WIDTH = "width";
        String HEIGHT = "height";
    }

    public static Uri setRequireOriginal(Uri uri) { return uri; }

    public static final class Images {
        public interface ImageColumns extends MediaColumns {
            String DATE_TAKEN = "datetaken";
            String ORIENTATION = "orientation";
            String DESCRIPTION = "description";
        }

        public static final class Media implements ImageColumns {
            public static final Uri EXTERNAL_CONTENT_URI = Uri.parse("content://media/external/images/media");
            public static final Uri INTERNAL_CONTENT_URI = Uri.parse("content://media/internal/images/media");
            public static Uri getContentUri(String volumeName) { return Uri.parse("content://media/" + volumeName + "/images/media"); }
            @Deprecated public static Bitmap getBitmap(ContentResolver cr, Uri url) throws java.io.IOException { return BitmapFactory.decodeStream(cr.openInputStream(url)); }
        }

        public static class Thumbnails {
            public static final int MINI_KIND = 1;
            public static final int MICRO_KIND = 3;
            public static final Uri EXTERNAL_CONTENT_URI = Uri.parse("content://media/external/images/thumbnails");
            public static final Uri INTERNAL_CONTENT_URI = Uri.parse("content://media/internal/images/thumbnails");
            public static Bitmap getThumbnail(ContentResolver cr, long imageId, int kind, BitmapFactory.Options options) { return null; }
        }
    }

    public static final class Video {
        public static final class Media {
            public static final Uri EXTERNAL_CONTENT_URI = Uri.parse("content://media/external/video/media");
        }

        public static class Thumbnails {
            public static final int MINI_KIND = 1;
            public static final Uri EXTERNAL_CONTENT_URI = Uri.parse("content://media/external/video/thumbnails");
            public static Bitmap getThumbnail(ContentResolver cr, long videoId, int kind, BitmapFactory.Options options) { return null; }
        }
    }

    public static final class Audio {
        public static final class Media {
            public static final Uri EXTERNAL_CONTENT_URI = Uri.parse("content://media/external/audio/media");
        }
    }
}
