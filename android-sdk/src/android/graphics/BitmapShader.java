package android.graphics;

public class BitmapShader extends Shader {
    public final Bitmap labBitmap;
    public final TileMode labX;
    public final TileMode labY;

    public BitmapShader(Bitmap bitmap, TileMode tileX, TileMode tileY) {
        labBitmap = bitmap;
        labX = tileX;
        labY = tileY;
    }
}
