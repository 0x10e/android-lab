package android.graphics;

import android.os.Parcel;
import android.os.Parcelable;
import android.util.DisplayMetrics;
import com.lab.LabImages;

import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.AffineTransform;
import java.awt.geom.Rectangle2D;
import java.awt.image.BufferedImage;
import java.awt.image.DataBufferInt;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Arrays;
import java.util.concurrent.atomic.AtomicInteger;

public final class Bitmap implements Parcelable {
    public enum Config { ALPHA_8, RGB_565, ARGB_4444, ARGB_8888, RGBA_F16, HARDWARE }
    public enum CompressFormat { JPEG, PNG, WEBP, WEBP_LOSSY, WEBP_LOSSLESS }

    private static final AtomicInteger IDS = new AtomicInteger();

    private final int id = IDS.incrementAndGet();
    private int width;
    private int height;
    private Config config;
    private boolean mutable;
    private boolean recycled;
    private boolean alpha = true;
    /** The resource this is a copy of, while nobody changed it. */
    private String ref;
    /** The file it came from, while nobody changed it. */
    private byte[] file;
    private BufferedImage pixels;
    private int generation = 1;
    private int sent;

    private Bitmap(int width, int height, Config config, boolean mutable) {
        if (width <= 0 || height <= 0) throw new IllegalArgumentException("width and height must be > 0");
        if ((long) width * height * 4 > 200L * 1024 * 1024) throw new OutOfMemoryError("Failed to allocate a " + (long) width * height * 4 + " byte allocation (Bitmap " + width + "x" + height + ")");
        this.width = width;
        this.height = height;
        this.config = config == null ? Config.ARGB_8888 : config;
        this.mutable = mutable;
    }

    /* ---------- virtual phone side ---------- */

    public static Bitmap labFile(byte[] file, int width, int height, String ref, boolean mutable) {
        Bitmap b = new Bitmap(width, height, Config.ARGB_8888, mutable);
        b.file = file;
        b.ref = ref;
        b.alpha = !LabImages.mime(file).equals("image/jpeg");
        return b;
    }

    private static Bitmap of(BufferedImage image, Config config, boolean mutable) {
        Bitmap b = new Bitmap(image.getWidth(), image.getHeight(), config, mutable);
        b.pixels = image;
        return b;
    }

    public void labAlive(String what) { if (recycled) throw new RuntimeException(what + " " + this); }

    public BufferedImage labPixels() {
        if (pixels == null) pixels = file != null ? LabImages.read(file, width, height) : new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
        return pixels;
    }

    public void labChanged() {
        ref = null;
        file = null;
        generation++;
    }

    /** What the browser shows: a drawable of the project, or a picture that is sent along once. */
    public String labRef() {
        if (ref != null) return ref;
        String name = "@bitmap/" + id + "." + generation;
        if (sent != generation) {
            sent = generation;
            if (file != null) LabImages.send(name, file);
            else LabImages.send(name, labPixels());
        }
        return name;
    }

    /* ---------- making bitmaps ---------- */

    public static Bitmap createBitmap(int width, int height, Config config) { return new Bitmap(width, height, config, true); }
    public static Bitmap createBitmap(DisplayMetrics display, int width, int height, Config config) { return createBitmap(width, height, config); }

    public static Bitmap createBitmap(int[] colors, int width, int height, Config config) {
        Bitmap b = new Bitmap(width, height, config, false);
        b.labPixels().setRGB(0, 0, width, height, colors, 0, width);
        return b;
    }

    public static Bitmap createBitmap(Bitmap src) { return src; }
    public static Bitmap createBitmap(Bitmap source, int x, int y, int width, int height) { return createBitmap(source, x, y, width, height, null, false); }

    public static Bitmap createBitmap(Bitmap source, int x, int y, int width, int height, Matrix m, boolean filter) {
        source.labAlive("Can't use a recycled bitmap");
        if (x < 0 || y < 0) throw new IllegalArgumentException(x < 0 ? "x must be >= 0" : "y must be >= 0");
        if (width <= 0 || height <= 0) throw new IllegalArgumentException("width and height must be > 0");
        if (x + width > source.width) throw new IllegalArgumentException("x + width must be <= bitmap.width()");
        if (y + height > source.height) throw new IllegalArgumentException("y + height must be <= bitmap.height()");
        boolean plain = m == null || m.isIdentity();
        if (plain && x == 0 && y == 0 && width == source.width && height == source.height && !source.mutable) return source;
        AffineTransform t = plain ? new AffineTransform() : new AffineTransform(m.labTransform());
        Rectangle2D box = t.createTransformedShape(new Rectangle2D.Float(0, 0, width, height)).getBounds2D();
        BufferedImage out = new BufferedImage(Math.max(1, (int) Math.round(box.getWidth())), Math.max(1, (int) Math.round(box.getHeight())), BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = out.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, filter ? RenderingHints.VALUE_INTERPOLATION_BILINEAR : RenderingHints.VALUE_INTERPOLATION_NEAREST_NEIGHBOR);
        g.translate(-box.getX(), -box.getY());
        g.transform(t);
        g.drawImage(source.labPixels().getSubimage(x, y, width, height), 0, 0, null);
        g.dispose();
        return of(out, source.config, !plain || source.mutable);
    }

    public static Bitmap createScaledBitmap(Bitmap src, int dstWidth, int dstHeight, boolean filter) {
        src.labAlive("Can't use a recycled bitmap");
        if (dstWidth == src.width && dstHeight == src.height) return src;
        if (src.file != null) return labFile(src.file, dstWidth, dstHeight, src.ref, false);
        Bitmap b = new Bitmap(dstWidth, dstHeight, src.config, false);
        BufferedImage p = LabImages.scale(src.labPixels(), dstWidth, dstHeight, filter);
        b.pixels = p;
        return b;
    }

    public Bitmap copy(Config config, boolean isMutable) {
        labAlive("Can't copy a recycled bitmap");
        if (file != null) return labFile(file, width, height, ref, isMutable);
        BufferedImage p = new BufferedImage(width, height, BufferedImage.TYPE_INT_ARGB);
        labPixels().copyData(p.getRaster());
        return of(p, config, isMutable);
    }

    /* ---------- pixels ---------- */

    private void inside(int x, int y) {
        labAlive("Can't access pixels of a recycled bitmap");
        if (x < 0 || y < 0) throw new IllegalArgumentException(x < 0 ? "x must be >= 0" : "y must be >= 0");
        if (x >= width) throw new IllegalArgumentException("x must be < bitmap.width()");
        if (y >= height) throw new IllegalArgumentException("y must be < bitmap.height()");
    }

    private void writable() { if (!mutable) throw new IllegalStateException(); }

    public int getPixel(int x, int y) { inside(x, y); return labPixels().getRGB(x, y); }
    public void setPixel(int x, int y, int color) { inside(x, y); writable(); labPixels().setRGB(x, y, color); labChanged(); }

    public void getPixels(int[] pixels, int offset, int stride, int x, int y, int w, int h) {
        if (w == 0 || h == 0) return;
        inside(x, y);
        inside(x + w - 1, y + h - 1);
        labPixels().getRGB(x, y, w, h, pixels, offset, stride);
    }

    public void setPixels(int[] pixels, int offset, int stride, int x, int y, int w, int h) {
        if (w == 0 || h == 0) return;
        writable();
        inside(x, y);
        inside(x + w - 1, y + h - 1);
        labPixels().setRGB(x, y, w, h, pixels, offset, stride);
        labChanged();
    }

    public void eraseColor(int c) {
        labAlive("Can't erase a recycled bitmap");
        if (!mutable) throw new IllegalStateException("cannot erase immutable bitmaps");
        Arrays.fill(((DataBufferInt) labPixels().getRaster().getDataBuffer()).getData(), c);
        labChanged();
    }

    public boolean compress(CompressFormat format, int quality, OutputStream stream) {
        labAlive("Can't compress a recycled bitmap");
        if (stream == null) throw new NullPointerException();
        if (quality < 0 || quality > 100) throw new IllegalArgumentException("quality must be 0..100");
        try {
            stream.write(format == CompressFormat.JPEG ? LabImages.jpeg(this, quality) : LabImages.png(labPixels(), false));
            return true;
        } catch (IOException e) {
            return false;
        }
    }

    public int getWidth() { return width; }
    public int getHeight() { return height; }
    public int getScaledWidth(DisplayMetrics metrics) { return width; }
    public int getScaledHeight(DisplayMetrics metrics) { return height; }
    public Config getConfig() { return config; }
    public boolean isMutable() { return mutable; }
    public void setPremultiplied(boolean premultiplied) { }
    public boolean isPremultiplied() { return alpha; }
    public ColorSpace getColorSpace() { return ColorSpace.get(ColorSpace.Named.SRGB); }

    public void reconfigure(int width, int height, Config config) {
        labAlive("Can't call reconfigure() on a recycled bitmap");
        if (!mutable) throw new IllegalStateException("only mutable bitmaps may be reconfigured");
        this.width = width;
        this.height = height;
        this.config = config;
        pixels = null;
        labChanged();
    }

    public void setWidth(int width) { reconfigure(width, height, config); }
    public void setHeight(int height) { reconfigure(width, height, config); }
    public void setConfig(Config config) { this.config = config; }

    public boolean hasAlpha() { return alpha; }
    public void setHasAlpha(boolean hasAlpha) { alpha = hasAlpha; }
    public int getDensity() { return 420; }
    public void setDensity(int density) { }
    public int getRowBytes() { return width * (config == Config.ALPHA_8 ? 1 : config == Config.RGB_565 || config == Config.ARGB_4444 ? 2 : 4); }
    public int getByteCount() { return getRowBytes() * height; }
    public int getAllocationByteCount() { return getByteCount(); }
    public boolean isRecycled() { return recycled; }
    public void recycle() { recycled = true; pixels = null; file = null; ref = null; }
    public void prepareToDraw() { }

    public boolean sameAs(Bitmap other) {
        if (other == null || other.width != width || other.height != height) return false;
        return Arrays.equals(labPixels().getRGB(0, 0, width, height, null, 0, width), other.labPixels().getRGB(0, 0, width, height, null, 0, width));
    }

    @Override public int describeContents() { return 0; }

    @Override
    public void writeToParcel(Parcel dest, int flags) {
        dest.writeInt(width);
        dest.writeInt(height);
        dest.writeIntArray(labPixels().getRGB(0, 0, width, height, null, 0, width));
    }

    public static final Parcelable.Creator<Bitmap> CREATOR = new Parcelable.Creator<Bitmap>() {
        @Override
        public Bitmap createFromParcel(Parcel in) {
            int w = in.readInt(), h = in.readInt();
            return createBitmap(in.createIntArray(), w, h, Config.ARGB_8888);
        }

        @Override public Bitmap[] newArray(int size) { return new Bitmap[size]; }
    };
}
