package android.graphics;

import android.content.res.Resources;
import com.lab.LabFormat;
import com.lab.LabImages;
import com.lab.LabJson;
import com.lab.LabResources;
import com.lab.LabRuntime;

import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.util.Map;

public class BitmapFactory {
    public static class Options {
        public boolean inJustDecodeBounds;
        public int inSampleSize;
        public boolean inMutable;
        public boolean inScaled = true;
        public boolean inPurgeable;
        public boolean inPreferQualityOverSpeed;
        public Bitmap.Config inPreferredConfig = Bitmap.Config.ARGB_8888;
        public Bitmap inBitmap;
        public int inDensity;
        public int inTargetDensity;
        public int outWidth;
        public int outHeight;
        public String outMimeType;
    }

    private static Bitmap decode(byte[] file, Options o, float scale, String ref) {
        int[] size = file == null ? null : LabImages.size(file);
        if (size == null) {
            if (o != null) o.outWidth = o.outHeight = -1;
            return null;
        }
        float k = o != null && !o.inScaled ? 1 : scale;
        int sample = o == null || o.inSampleSize < 2 ? 1 : Integer.highestOneBit(o.inSampleSize);
        int w = Math.max(1, Math.round(size[0] / sample * k)), h = Math.max(1, Math.round(size[1] / sample * k));
        if (o != null) {
            o.outWidth = o.inJustDecodeBounds ? size[0] : w;
            o.outHeight = o.inJustDecodeBounds ? size[1] : h;
            o.outMimeType = LabImages.mime(file);
            if (o.inJustDecodeBounds) return null;
        }
        return Bitmap.labFile(file, w, h, ref, o != null && o.inMutable);
    }

    public static Bitmap decodeResource(Resources res, int id) { return decodeResource(res, id, null); }

    public static Bitmap decodeResource(Resources res, int id, Options opts) {
        LabResources.Entry e = LabRuntime.res.byId(id);
        Map<String, Object> m = e == null ? null : LabJson.map(e.value);
        // Like on a device: a vector or shape file is no picture, the answer is null.
        if (m == null || !"bitmap".equals(m.get("kind"))) return null;
        try {
            int density = LabJson.integer(m.get("density"), 160);
            byte[] file = Files.readAllBytes(new File(LabJson.str(m.get("file"))).toPath());
            return decode(file, opts, density <= 0 ? 1 : LabFormat.DENSITY * 160 / density, LabRuntime.res.ref(id));
        } catch (IOException x) {
            return null;
        }
    }

    public static Bitmap decodeFile(String pathName) { return decodeFile(pathName, null); }

    public static Bitmap decodeFile(String pathName, Options opts) {
        try {
            return decode(Files.readAllBytes(new File(pathName).toPath()), opts, 1, null);
        } catch (IOException e) {
            return decode(null, opts, 1, null);
        }
    }

    public static Bitmap decodeStream(InputStream is) { return decodeStream(is, null, null); }

    public static Bitmap decodeStream(InputStream is, Rect outPadding, Options opts) {
        if (is == null) return null;
        try {
            return decode(is.readAllBytes(), opts, 1, null);
        } catch (IOException e) {
            return null;
        }
    }

    public static Bitmap decodeByteArray(byte[] data, int offset, int length) { return decodeByteArray(data, offset, length, null); }
    public static Bitmap decodeByteArray(byte[] data, int offset, int length, Options opts) { return decode(java.util.Arrays.copyOfRange(data, offset, offset + length), opts, 1, null); }
}
