package com.lab;

import android.graphics.Bitmap;

import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.zip.CRC32;
import java.util.zip.Deflater;
import java.util.zip.DeflaterOutputStream;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;

/** Reads picture files and hands changed bitmaps to the browser. */
public final class LabImages {
    /** More pixels than this are sent in a smaller size; a phone screen in the browser does not show more. */
    private static final int MAX_PIXELS = 1_100_000;

    private static Map<String, String> pending = new LinkedHashMap<>();

    private LabImages() {}

    static synchronized boolean waiting() { return !pending.isEmpty(); }

    static synchronized Map<String, String> take() {
        Map<String, String> out = pending;
        if (!out.isEmpty()) pending = new LinkedHashMap<>();
        return out;
    }

    public static synchronized void send(String ref, BufferedImage image) { pending.put(ref, "data:image/png;base64," + Base64.getEncoder().encodeToString(png(image, true))); }
    public static synchronized void send(String ref, byte[] file) { pending.put(ref, "data:" + mime(file) + ";base64," + Base64.getEncoder().encodeToString(file)); }

    private static boolean starts(byte[] b, int at, String text) { return b.length >= at + text.length() && new String(b, at, text.length(), StandardCharsets.ISO_8859_1).equals(text); }
    public static String mime(byte[] b) { return starts(b, 1, "PNG") ? "image/png" : starts(b, 0, "GIF8") ? "image/gif" : starts(b, 0, "BM") ? "image/bmp" : starts(b, 8, "WEBP") ? "image/webp" : "image/jpeg"; }

    /** Width and height from the header, or null when this is not a picture. */
    public static int[] size(byte[] b) {
        if (starts(b, 0, "RIFF") && starts(b, 8, "WEBP") && b.length > 30) {
            if (starts(b, 12, "VP8X")) return new int[]{1 + (b[24] & 255 | (b[25] & 255) << 8 | (b[26] & 255) << 16), 1 + (b[27] & 255 | (b[28] & 255) << 8 | (b[29] & 255) << 16)};
            if (starts(b, 12, "VP8L")) {
                int n = b[21] & 255 | (b[22] & 255) << 8 | (b[23] & 255) << 16 | (b[24] & 255) << 24;
                return new int[]{1 + (n & 0x3FFF), 1 + (n >> 14 & 0x3FFF)};
            }
            return new int[]{(b[26] & 255 | (b[27] & 255) << 8) & 0x3FFF, (b[28] & 255 | (b[29] & 255) << 8) & 0x3FFF};
        }
        try (ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(b))) {
            Iterator<ImageReader> readers = ImageIO.getImageReaders(in);
            if (!readers.hasNext()) return null;
            ImageReader r = readers.next();
            r.setInput(in);
            int[] size = {r.getWidth(0), r.getHeight(0)};
            r.dispose();
            return size;
        } catch (IOException | RuntimeException e) {
            return null;
        }
    }

    /** The pixels in the wanted size; transparent when Java cannot read the format. */
    public static BufferedImage read(byte[] b, int w, int h) {
        BufferedImage img = null;
        try {
            ImageIO.setUseCache(false);
            img = ImageIO.read(new ByteArrayInputStream(b));
        } catch (IOException | RuntimeException e) {
            // Handled below.
        }
        if (img == null) LabRuntime.warn("The pixels of this picture format (" + mime(b) + ") cannot be read on the virtual phone, use PNG or JPG / Bu biçimin pikselleri sanal telefonda okunamıyor, PNG veya JPG kullan.");
        return scale(img, w, h, true);
    }

    public static BufferedImage scale(BufferedImage img, int w, int h, boolean smooth) {
        if (img != null && img.getType() == BufferedImage.TYPE_INT_ARGB && img.getWidth() == w && img.getHeight() == h) return img;
        BufferedImage from = img;
        // Halving first keeps small versions of large photos smooth.
        while (smooth && from != null && from.getWidth() > w * 2 && from.getHeight() > h * 2) from = draw(from, from.getWidth() / 2, from.getHeight() / 2, true);
        return draw(from, w, h, smooth);
    }

    private static BufferedImage draw(BufferedImage img, int w, int h, boolean smooth) {
        BufferedImage out = new BufferedImage(w, h, BufferedImage.TYPE_INT_ARGB);
        if (img == null) return out;
        Graphics2D g = out.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, smooth ? RenderingHints.VALUE_INTERPOLATION_BILINEAR : RenderingHints.VALUE_INTERPOLATION_NEAREST_NEIGHBOR);
        g.drawImage(img, 0, 0, w, h, null);
        g.dispose();
        return out;
    }

    /** A small PNG writer: ImageIO takes many times longer, and this runs while a finger draws. */
    public static byte[] png(BufferedImage source, boolean shrink) {
        BufferedImage image = source;
        long pixels = (long) image.getWidth() * image.getHeight();
        if (shrink && pixels > MAX_PIXELS) {
            double k = Math.sqrt((double) MAX_PIXELS / pixels);
            image = draw(image, Math.max(1, (int) (image.getWidth() * k)), Math.max(1, (int) (image.getHeight() * k)), true);
        }
        int w = image.getWidth(), h = image.getHeight();
        ByteArrayOutputStream out = new ByteArrayOutputStream(1 << 16);
        out.writeBytes(new byte[]{(byte) 137, 80, 78, 71, 13, 10, 26, 10});
        byte[] head = new byte[13];
        put(head, 0, w);
        put(head, 4, h);
        head[8] = 8;
        head[9] = 6;
        chunk(out, "IHDR", head);
        ByteArrayOutputStream packed = new ByteArrayOutputStream(1 << 16);
        Deflater deflater = new Deflater(Deflater.BEST_SPEED);
        try (DeflaterOutputStream z = new DeflaterOutputStream(packed, deflater, 1 << 16)) {
            int[] row = new int[w];
            byte[] line = new byte[1 + w * 4];
            for (int y = 0; y < h; y++) {
                image.getRaster().getDataElements(0, y, w, 1, row);
                for (int x = 0, i = 1; x < w; x++) {
                    int p = row[x];
                    line[i++] = (byte) (p >> 16);
                    line[i++] = (byte) (p >> 8);
                    line[i++] = (byte) p;
                    line[i++] = (byte) (p >>> 24);
                }
                z.write(line);
            }
        } catch (IOException e) {
            throw new IllegalStateException(e);
        } finally {
            deflater.end();
        }
        chunk(out, "IDAT", packed.toByteArray());
        chunk(out, "IEND", new byte[0]);
        return out.toByteArray();
    }

    private static void put(byte[] b, int at, int v) {
        for (int i = 0; i < 4; i++) b[at + i] = (byte) (v >> 24 - 8 * i);
    }

    private static void chunk(ByteArrayOutputStream out, String type, byte[] data) {
        byte[] n = new byte[4];
        put(n, 0, data.length);
        out.writeBytes(n);
        byte[] name = type.getBytes(StandardCharsets.US_ASCII);
        out.writeBytes(name);
        out.writeBytes(data);
        CRC32 crc = new CRC32();
        crc.update(name);
        crc.update(data);
        put(n, 0, (int) crc.getValue());
        out.writeBytes(n);
    }

    public static byte[] jpeg(Bitmap b, int quality) throws IOException {
        BufferedImage rgb = new BufferedImage(b.getWidth(), b.getHeight(), BufferedImage.TYPE_INT_RGB);
        Graphics2D g = rgb.createGraphics();
        g.drawImage(b.labPixels(), 0, 0, null);
        g.dispose();
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        javax.imageio.ImageWriter w = ImageIO.getImageWritersByFormatName("jpeg").next();
        javax.imageio.ImageWriteParam p = w.getDefaultWriteParam();
        p.setCompressionMode(javax.imageio.ImageWriteParam.MODE_EXPLICIT);
        p.setCompressionQuality(quality / 100f);
        try (javax.imageio.stream.ImageOutputStream to = ImageIO.createImageOutputStream(out)) {
            w.setOutput(to);
            w.write(null, new javax.imageio.IIOImage(rgb, null, null), p);
        } finally {
            w.dispose();
        }
        return out.toByteArray();
    }
}
