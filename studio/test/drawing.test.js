'use strict';
// Canvas, Bitmap, touch, sizes and animation on the virtual phone.
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('zlib');
const { Kit, FULL, WRAP, size } = require('./phoneKit');

const kit = new Kit();
const open = [];
const IMPORTS = 'import android.graphics.*; import android.graphics.drawable.*; import android.animation.*; import android.view.animation.*; import android.content.res.*; import java.io.*;\n';
const start = async (spec) => {
    const a = await kit.start({ ...spec, glass: true, java: Object.fromEntries(Object.entries(spec.java).map(([k, v]) => [k, IMPORTS + v])) });
    open.push(a);
    return a.ok();
};
before(() => kit.open());
after(async () => { for (const a of open) await a.stop(); kit.close(); });

const MAIN = (body, more = '') => `public class MainActivity extends AppCompatActivity {
    static void k(Object o) { Log.d("K", String.valueOf(o)); }
    @Override protected void onCreate(Bundle state) { super.onCreate(state); setContentView(R.layout.activity_main); ${body} }
    ${more}
}`;
const ROOT = (inner) => `<LinearLayout android:id="@+id/root" android:orientation="vertical" ${FULL}>${inner}</LinearLayout>`;

/** A real PNG file with one colour. */
function png(w, h, [r, g, b]) {
    const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
    const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = table[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
    const chunk = (type, data) => { const body = Buffer.concat([Buffer.from(type), data]); const out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4); return out; };
    const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
    const row = Buffer.concat([Buffer.from([0]), Buffer.concat(Array.from({ length: w }, () => Buffer.from([r, g, b])))]);
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(Buffer.concat(Array.from({ length: h }, () => row)))), chunk('IEND', Buffer.alloc(0))]);
}

describe('drawing', { concurrency: 3 }, () => {
    test('a custom view draws, follows the finger and draws again', async () => {
        const app = await start({
            java: {
                MainActivity: MAIN('k("w" + findViewById(R.id.board).getWidth()); findViewById(R.id.board).post(() -> k("post " + findViewById(R.id.board).getWidth()));'),
                BoardView: `public class BoardView extends View {
                    private final Paint pen = new Paint(Paint.ANTI_ALIAS_FLAG);
                    private final Path path = new Path();
                    public BoardView(Context c, AttributeSet a) { super(c, a); pen.setColor(Color.RED); pen.setStyle(Paint.Style.STROKE); pen.setStrokeWidth(8f); }
                    @Override protected void onSizeChanged(int w, int h, int ow, int oh) { MainActivity.k("size " + w + "x" + h + " from " + ow + "x" + oh); }
                    @Override protected void onDraw(Canvas canvas) {
                        super.onDraw(canvas);
                        canvas.drawColor(Color.WHITE);
                        canvas.drawPath(path, pen);
                        canvas.drawCircle(getWidth() / 2f, getHeight() / 2f, 40, pen);
                    }
                    @Override public boolean onTouchEvent(MotionEvent e) {
                        MainActivity.k(e.getActionMasked() + " " + e.getX() + "," + e.getY() + " " + e.getRawY());
                        if (e.getAction() == MotionEvent.ACTION_DOWN) path.moveTo(e.getX(), e.getY());
                        else if (e.getAction() == MotionEvent.ACTION_MOVE) path.lineTo(e.getX(), e.getY());
                        invalidate();
                        return true;
                    }
                }`
            },
            res: { 'layout/activity_main': ROOT(`<com.ornek.kit.BoardView android:id="@+id/board" ${FULL} />`) }
        });
        await app.place({ root: [0, 0, 1080, 2000], board: [0, 0, 1080, 2000] });
        const first = app.marks();
        assert.ok(first.includes('w0'), 'there is no size in onCreate: ' + first);
        assert.ok(first.includes('size 1080x2000 from 0x0'), first.join());
        assert.ok(first.includes('post 1080'), first.join());
        const before = JSON.stringify(app.view('board').draw);
        assert.match(before, /500,960,580,1040/);
        assert.equal(app.view('board').touch, true);
        app.corner = [0, 210];
        await app.touch('board', 0, [100, 310, 0]);
        await app.touch('board', 2, [150, 360, 16], [200, 410, 32]);
        await app.touch('board', 1, [200, 410, 40]);
        assert.deepEqual(app.marks(), ['0 100.0,100.0 310.0', '2 150.0,150.0 360.0', '2 200.0,200.0 410.0', '1 200.0,200.0 410.0']);
        assert.notEqual(JSON.stringify(app.view('board').draw), before);
    });

    test('bitmaps: pixels, drawing into one, files, scaling and ImageView', async () => {
        const app = await start({
            java: {
                MainActivity: MAIN(`
                    Bitmap b = Bitmap.createBitmap(20, 10, Bitmap.Config.ARGB_8888);
                    k(b.getWidth() + "x" + b.getHeight() + " " + b.getPixel(0, 0) + " " + b.isMutable());
                    Canvas c = new Canvas(b);
                    c.drawColor(Color.BLUE);
                    Paint p = new Paint(); p.setColor(Color.GREEN);
                    c.drawRect(5, 2, 10, 8, p);
                    b.setPixel(0, 0, Color.RED);
                    k(Integer.toHexString(b.getPixel(0, 0)) + " " + Integer.toHexString(b.getPixel(7, 5)) + " " + Integer.toHexString(b.getPixel(15, 5)));
                    Bitmap half = Bitmap.createScaledBitmap(b, 10, 5, false);
                    k(half.getWidth() + "x" + half.getHeight() + " " + Integer.toHexString(half.getPixel(3, 2)));
                    Matrix m = new Matrix(); m.postRotate(90);
                    Bitmap turned = Bitmap.createBitmap(b, 0, 0, 20, 10, m, true);
                    k(turned.getWidth() + "x" + turned.getHeight());
                    File f = new File(getFilesDir(), "a.png");
                    try (FileOutputStream out = new FileOutputStream(f)) { k(b.compress(Bitmap.CompressFormat.PNG, 100, out)); } catch (IOException e) { k(e); }
                    Bitmap back = BitmapFactory.decodeFile(f.getPath());
                    k(back.getWidth() + " " + Integer.toHexString(back.getPixel(7, 5)) + " " + back.sameAs(b));
                    BitmapFactory.Options o = new BitmapFactory.Options(); o.inJustDecodeBounds = true;
                    k(BitmapFactory.decodeFile(f.getPath(), o) + " " + o.outWidth + "x" + o.outHeight + " " + o.outMimeType);
                    Bitmap photo = BitmapFactory.decodeResource(getResources(), R.drawable.photo);
                    k(Integer.toHexString(photo.getPixel(1, 1)) + " " + photo.getWidth());
                    try (InputStream in = getAssets().open("img/leaf.png")) { k("asset " + BitmapFactory.decodeStream(in).getWidth()); } catch (IOException e) { k(e); }
                    try { getAssets().open("none.txt"); } catch (IOException e) { k(e.getClass().getSimpleName()); }
                    ((ImageView) findViewById(R.id.pic)).setImageBitmap(b);
                    k(((BitmapDrawable) ((ImageView) findViewById(R.id.pic)).getDrawable()).getBitmap() == b);
                    try { photo.setPixel(0, 0, 1); } catch (IllegalStateException e) { k("immutable"); }`)
            },
            res: { 'layout/activity_main': ROOT(`<ImageView android:id="@+id/pic" ${size('200dp', '100dp')} /><ImageView android:id="@+id/res" android:src="@drawable/photo" ${WRAP} />`) },
            files: { 'res/drawable-xxhdpi/photo.png': png(48, 24, [255, 136, 0]), 'assets/img/leaf.png': png(7, 7, [0, 128, 0]) }
        });
        const log = app.marks();
        assert.deepEqual(log.slice(0, 7), ['20x10 0 true', 'ffff0000 ff00ff00 ff0000ff', '10x5 ff00ff00', '10x20', 'true', '20 ff00ff00 true', 'null 20x10 image/png']);
        assert.equal(log[7], 'ffff8800 42', 'an xxhdpi picture is scaled to the density of the phone');
        assert.deepEqual(log.slice(8), ['asset 7', 'FileNotFoundException', 'true', 'immutable']);
        const src = app.view('pic').src;
        assert.match(JSON.stringify(src), /@bitmap\//);
        const { data } = await kit.api.actions.bitmap({ id: app.id, ref: /@bitmap\/[\w.\/:-]+/.exec(JSON.stringify(src))[0] });
        assert.match(data, /^(data:image\/png;base64,)?iVBOR/);
    });

    test('ObjectAnimator, ValueAnimator, sets, ViewPropertyAnimator and xml animations', async () => {
        const app = await start({
            java: {
                MainActivity: MAIN(`
                    View box = findViewById(R.id.box);
                    ObjectAnimator a = ObjectAnimator.ofFloat(box, "translationX", 0f, 300f);
                    a.setDuration(200);
                    a.addListener(new AnimatorListenerAdapter() {
                        @Override public void onAnimationStart(Animator x) { k("start"); }
                        @Override public void onAnimationEnd(Animator x) { k("end " + box.getTranslationX()); second(box); }
                    });
                    a.start();
                    ObjectAnimator.ofInt(this, "level", 0, 10).setDuration(100).start();`,
                `private int max; public void setLevel(int v) { if (v < max) k("backwards"); max = v; if (v == 10) k("level 10"); }
                void second(View box) {
                    ValueAnimator v = ValueAnimator.ofInt(0, 100); v.setDuration(100); v.setRepeatCount(1); v.setRepeatMode(ValueAnimator.REVERSE);
                    v.setInterpolator(new LinearInterpolator());
                    int[] top = {0}; v.addUpdateListener(x -> top[0] = Math.max(top[0], (int) x.getAnimatedValue()));
                    v.addListener(new AnimatorListenerAdapter() {
                        @Override public void onAnimationRepeat(Animator x) { k("repeat"); }
                        @Override public void onAnimationEnd(Animator x) { k("v " + v.getAnimatedValue() + " " + (top[0] > 60)); third(box); }
                    });
                    v.start();
                }
                void third(View box) {
                    box.animate().alpha(0.5f).scaleX(2f).setDuration(100).withEndAction(() -> {
                        k("p " + box.getAlpha() + " " + box.getScaleX());
                        AnimatorSet s = new AnimatorSet();
                        s.playSequentially(ObjectAnimator.ofFloat(box, View.ALPHA, 1f).setDuration(60), ObjectAnimator.ofFloat(box, View.ROTATION, 90f).setDuration(60));
                        s.addListener(new AnimatorListenerAdapter() { @Override public void onAnimationEnd(Animator x) { k("set " + box.getAlpha() + " " + box.getRotation()); fourth(box); } });
                        s.start();
                    });
                }
                void fourth(View box) {
                    Animation f = AnimationUtils.loadAnimation(this, R.anim.fade);
                    k("anim " + f.getDuration());
                    f.setAnimationListener(new Animation.AnimationListener() {
                        public void onAnimationStart(Animation a) { k("xml start"); }
                        public void onAnimationRepeat(Animation a) {}
                        public void onAnimationEnd(Animation a) { k("xml end"); Animator x = AnimatorInflater.loadAnimator(MainActivity.this, R.animator.turn); x.setTarget(box); x.addListener(new AnimatorListenerAdapter() { @Override public void onAnimationEnd(Animator y) { k("turn " + box.getRotation()); } }); x.start(); }
                    });
                    box.startAnimation(f);
                }`)
            },
            res: {
                'layout/activity_main': ROOT(`<View android:id="@+id/box" android:background="#FF0000" ${size('50dp', '50dp')} />`),
                'anim/fade': '<set android:duration="120"><alpha android:fromAlpha="1" android:toAlpha="0" /><translate android:fromXDelta="0" android:toXDelta="50%p" /></set>',
                'animator/turn': '<objectAnimator android:propertyName="rotation" android:valueType="floatType" android:valueFrom="0" android:valueTo="45" android:duration="80" />'
            }
        });
        const all = [];
        await app.until((a) => { all.push(...a.marks()); return all.some(x => x.startsWith('turn')); }, 'all animations');
        assert.deepEqual(all, ['start', 'level 10', 'end 300.0', 'repeat', 'v 0 true', 'p 0.5 2.0', 'set 1.0 90.0', 'anim 120', 'xml start', 'xml end', 'turn 45.0']);
        assert.equal(app.view('box').anim, undefined, 'nothing is left of a finished animation');
    });

    test('onMeasure, setOnTouchListener, GestureDetector, click and row clicks', async () => {
        const app = await start({
            java: {
                MainActivity: MAIN(`
                    GestureDetector g = new GestureDetector(this, new GestureDetector.SimpleOnGestureListener() {
                        @Override public boolean onDown(MotionEvent e) { return true; }
                        @Override public boolean onFling(MotionEvent a, MotionEvent b, float vx, float vy) { k("fling " + (vx > 0 ? "right" : "left")); return true; }
                        @Override public boolean onSingleTapUp(MotionEvent e) { k("tap"); return true; }
                    });
                    findViewById(R.id.pad).setOnTouchListener((v, e) -> g.onTouchEvent(e));
                    findViewById(R.id.both).setOnTouchListener((v, e) -> { k("touch " + e.getAction()); return false; });
                    findViewById(R.id.both).setOnClickListener(v -> k("click"));
                    ListView list = findViewById(R.id.list);
                    list.setAdapter(new ArrayAdapter<String>(this, android.R.layout.simple_list_item_1, new String[]{"a", "b"}) {
                        @Override public View getView(int i, View v, ViewGroup p) { View row = super.getView(i, v, p); row.setOnTouchListener((x, e) -> false); return row; }
                    });
                    list.setOnItemClickListener((p, v, i, id) -> k("row " + i));`),
                SquareView: `public class SquareView extends View {
                    public SquareView(Context c, AttributeSet a) { super(c, a); }
                    @Override protected void onMeasure(int w, int h) { int s = Math.min(MeasureSpec.getSize(w), 262); setMeasuredDimension(s, s); }
                    @Override protected void onDraw(Canvas c) { c.drawColor(Color.BLACK); }
                }`
            },
            res: { 'layout/activity_main': ROOT(`<com.ornek.kit.SquareView android:id="@+id/sq" ${WRAP} /><View android:id="@+id/pad" ${size('match_parent', '200dp')} /><TextView android:id="@+id/both" android:text="x" ${WRAP} /><ListView android:id="@+id/list" ${size('match_parent', '200dp')} />`) }
        });
        await app.place({ root: [0, 0, 1080, 2000], sq: [0, 0, 262, 262], pad: [0, 262, 1080, 525], both: [0, 787, 1080, 50] });
        assert.match(app.view('sq').attrs['lab:measured'], /^99\.8\d*dp,99\.8/);
        await app.touch('pad', 0, [100, 300, 0]);
        await app.touch('pad', 2, [300, 300, 20], [600, 300, 40]);
        await app.touch('pad', 1, [700, 300, 50]);
        await app.touch('pad', 0, [100, 300, 1000]);
        await app.touch('pad', 1, [101, 300, 1040]);
        await app.touch('both', 0, [100, 800, 2000]);
        await app.touch('both', 1, [100, 800, 2050]);
        await app.until(a => a.logs.some(l => l.message === 'click'), 'click');
        const second = app.view('list').itemViews[1].key;
        await app.send({ type: 'touch', action: 0, key: second, points: [[50, 900, 3000]], origins: {} });
        await app.send({ type: 'touch', action: 1, key: second, points: [[52, 901, 3060]] });
        assert.deepEqual(app.marks(), ['fling right', 'tap', 'touch 0', 'touch 1', 'click', 'row 1']);
    });

    test('a SurfaceView game loop on its own thread', async () => {
        const app = await start({
            java: {
                MainActivity: MAIN('findViewById(R.id.stop).setOnClickListener(v -> findViewById(R.id.game).setVisibility(View.GONE));'),
                GameView: `public class GameView extends SurfaceView implements SurfaceHolder.Callback, Runnable {
                    private volatile boolean on; private Thread t; private int n;
                    public GameView(Context c, AttributeSet a) { super(c, a); getHolder().addCallback(this); }
                    @Override public void surfaceCreated(@NonNull SurfaceHolder h) { MainActivity.k("created"); on = true; t = new Thread(this); t.start(); }
                    @Override public void surfaceChanged(@NonNull SurfaceHolder h, int f, int w, int hh) { MainActivity.k("changed " + w + "x" + hh); }
                    @Override public void surfaceDestroyed(@NonNull SurfaceHolder h) { on = false; try { t.join(); } catch (InterruptedException e) { } MainActivity.k("destroyed"); }
                    @Override public void run() {
                        Paint p = new Paint();
                        while (on) {
                            Canvas c = getHolder().lockCanvas();
                            if (c != null) { try { c.drawColor(Color.BLACK); p.setColor(Color.WHITE); c.drawCircle(++n, 50, 20, p); } finally { getHolder().unlockCanvasAndPost(c); } }
                            if (n == 20) MainActivity.k("20 frames");
                            SystemClock.sleep(16);
                        }
                    }
                }`
            },
            res: { 'layout/activity_main': ROOT(`<Button android:id="@+id/stop" ${WRAP} /><com.ornek.kit.GameView android:id="@+id/game" ${FULL} />`) }
        });
        await app.place({ root: [0, 0, 1080, 2000], stop: [0, 0, 1080, 126], game: [0, 126, 1080, 1874] });
        await app.until(a => a.logs.some(l => l.message === '20 frames'), '20 frames');
        const one = JSON.stringify(app.view('game').draw);
        await app.until(a => JSON.stringify(a.view('game').draw) !== one, 'the picture moves');
        await app.tap('stop');
        await app.until(a => a.logs.some(l => l.message === 'destroyed'), 'destroyed');
        assert.deepEqual(app.marks(), ['created', 'changed 1080x1874', '20 frames', 'destroyed']);
    });

    test('a vector file drawn into a Bitmap: paths, arcs, groups, tint', async () => {
        const app = await start({
            java: { MainActivity: MAIN(`
                Bitmap b = Bitmap.createBitmap(48, 48, Bitmap.Config.ARGB_8888);
                Drawable d = getDrawable(R.drawable.mark);
                d.setBounds(0, 0, 48, 48);
                d.draw(new Canvas(b));
                k(hex(b, 8, 8) + " " + hex(b, 36, 12) + " " + hex(b, 25, 1) + " " + hex(b, 12, 36) + " " + hex(b, 36, 36));
                d.setTint(Color.BLUE);
                d.draw(new Canvas(b));
                k(hex(b, 8, 8));`, 'static String hex(Bitmap b, int x, int y) { return Integer.toHexString(b.getPixel(x, y)); }') },
            res: {
                'layout/activity_main': ROOT(''),
                'drawable/mark': `<vector android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
                    <path android:fillColor="#FF0000" android:pathData="M2,2h8v8H2z"/>
                    <path android:fillColor="#00FF00" android:pathData="M18,1a5,5 0 100,10a5 5 0 1 0 0-10z"/>
                    <group android:translateY="12" android:pivotX="6" android:pivotY="6" android:rotation="90" android:scaleX="0.5"><path android:fillColor="#FF00FF" android:pathData="M0,0h12v12h-12z"/></group>
                    <path android:fillColor="#FFFF00" android:fillType="evenOdd" android:pathData="M13,13h10v10h-10zM16,16h4v4h-4z"/>
                </vector>`
            }
        });
        assert.deepEqual(app.marks(), ['ffff0000 ff00ff00 0 ffff00ff 0', 'ff0000ff']);
        assert.deepEqual(app.warnings, []);
    });
});
