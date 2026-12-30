'use strict';
// Real libraries on the virtual phone. Needs the internet the first time; everything they load comes from a server on this computer.
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { Kit, FULL, WRAP, size } = require('./phoneKit');
const { CATALOG } = require('../../vscode-extension/lib/libraryCatalog');

const kit = new Kit();
const open = [];
const start = async (spec) => { const a = await kit.start(spec); open.push(a); return a.ok(); };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGP8z8Dwn4GBgYGJAQoAHxcCAk+Uzr4AAAAASUVORK5CYII=', 'base64');
let server;
let url;
const seen = [];
before(async () => {
    await kit.open();
    server = http.createServer((q, r) => {
        let body = '';
        q.on('data', d => { body += d; });
        q.on('end', () => {
            seen.push(`${q.method} ${q.url} ${body}`);
            if (q.url.startsWith('/pic.png')) { r.setHeader('content-type', 'image/png'); return r.end(PNG); }
            r.setHeader('content-type', 'application/json; charset=utf-8');
            if (q.url === '/missing') { r.statusCode = 404; return r.end('{}'); }
            r.end(JSON.stringify(q.method === 'POST' ? { id: 7, name: JSON.parse(body).name } : [{ id: 1, name: 'Işıl' }, { id: 2, name: 'Çağrı' }]));
        });
    });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    url = `http://127.0.0.1:${server.address().port}/`;
});
after(async () => { for (const a of open) await a.stop(); server.close(); kit.close(); });

const NET = { manifest: '<uses-permission android:name="android.permission.INTERNET"/>', application: 'android:usesCleartextTraffic="true"' };
const page = (names, more = '') => ({ 'layout/activity_main': `<LinearLayout ${FULL} android:orientation="vertical"><TextView android:id="@+id/out" ${WRAP}/>${more}${names.map(n => `<Button android:id="@+id/${n}" ${WRAP} android:onClick="${n}"/>`).join('')}</LinearLayout>` });
const activity = (imports, body, create = '') => `${imports}
public class MainActivity extends AppCompatActivity {
    void k(String s) { Log.d("K", s); }
    void out(String s) { ((TextView) findViewById(R.id.out)).setText(s); }
    boolean ui() { return Looper.myLooper() == Looper.getMainLooper(); }
    @Override protected void onCreate(Bundle b) { super.onCreate(b); setContentView(R.layout.activity_main); ${create} }
    ${body}
}`;
const said = async (app, n) => { await app.until(a => a.logs.filter(l => l.tag === 'K').length >= n, n + ' entries', 15000); return app.marks(); };

describe('libraries on the virtual phone', { concurrency: 3 }, () => {
    test('Gson and Volley', async () => {
        const app = await start({
            ...NET,
            java: { MainActivity: activity('import com.google.gson.*; import com.google.gson.reflect.*; import com.android.volley.*; import com.android.volley.toolbox.*; import org.json.*;', `
                static class Person { int id; String name; transient int secret = 3; Person(int id, String name) { this.id = id; this.name = name; } }
                RequestQueue queue;
                public void json(View v) {
                    Gson g = new GsonBuilder().setPrettyPrinting().create();
                    List<Person> l = new Gson().fromJson("[{\\"id\\":4,\\"name\\":\\"Şule\\"}]", new TypeToken<List<Person>>(){}.getType());
                    k(l.get(0).name + new Gson().toJson(new Person(1, "a")) + g.toJson(new Person(1, "a")).split("\\n").length);
                }
                public void list(View v) { queue.add(new JsonArrayRequest("${url}list", a -> k(ui() + " " + a.length() + " " + a.optJSONObject(1).optString("name")), e -> k("error " + e))); }
                public void send(View v) throws JSONException { queue.add(new JsonObjectRequest(Request.Method.POST, "${url}add", new JSONObject().put("name", "Umut"), o -> k(o.optInt("id") + o.optString("name")), e -> k("error " + e))); }
                public void fail(View v) { queue.add(new StringRequest("${url}missing", s -> k(s), e -> k(e.getClass().getSimpleName() + " " + e.networkResponse.statusCode))); }`,
            'queue = Volley.newRequestQueue(this);') },
            res: page(['json', 'list', 'send', 'fail'])
        });
        await app.tap('json');
        assert.deepEqual(await said(app, 1), ['Şule{"id":1,"name":"a"}4']);
        await app.tap('list');
        assert.deepEqual(await said(app, 1), ['true 2 Çağrı']);
        await app.tap('send');
        assert.deepEqual(await said(app, 1), ['7Umut']);
        await app.tap('fail');
        assert.deepEqual(await said(app, 1), ['ClientError 404']);
    });

    test('Retrofit answers on the main thread', async () => {
        const app = await start({
            ...NET,
            java: {
                Person: 'public class Person { public int id; public String name; }',
                Api: 'import retrofit2.*; import retrofit2.http.*; public interface Api { @GET("list") Call<List<Person>> list(); @POST("add") Call<Person> add(@Body Person p); }',
                MainActivity: activity('import retrofit2.*; import retrofit2.converter.gson.*;', `
                    Api api;
                    public void list(View v) { api.list().enqueue(new Callback<List<Person>>() {
                        @Override public void onResponse(Call<List<Person>> c, Response<List<Person>> r) { k(ui() + " " + r.code() + " " + r.body().get(0).name); out(r.body().get(1).name); }
                        @Override public void onFailure(Call<List<Person>> c, Throwable t) { k("" + t); } }); }
                    public void add(View v) { Person p = new Person(); p.name = "Ece"; api.add(p).enqueue(new Callback<Person>() {
                        @Override public void onResponse(Call<Person> c, Response<Person> r) { k(r.body().id + r.body().name); }
                        @Override public void onFailure(Call<Person> c, Throwable t) { k("" + t); } }); }`,
                `api = new Retrofit.Builder().baseUrl("${url}").addConverterFactory(GsonConverterFactory.create()).build().create(Api.class);`)
            },
            res: page(['list', 'add'])
        });
        await app.tap('list');
        assert.deepEqual(await said(app, 1), ['true 200 Işıl']);
        assert.equal(app.text('out'), 'Çağrı');
        await app.tap('add');
        assert.deepEqual(await said(app, 1), ['7Ece']);
    });

    test('Room: entity, dao, LiveData, transaction, migration, main thread rule', async () => {
        const app = await start({
            java: {
                Note: 'import androidx.room.*; @Entity(tableName = "notes") public class Note { @PrimaryKey(autoGenerate = true) public int id; @NonNull public String title = ""; @ColumnInfo(name = "done_at") public Date done; }',
                Dates: 'import androidx.room.*; public class Dates { @TypeConverter public static Date from(Long v) { return v == null ? null : new Date(v); } @TypeConverter public static Long to(Date d) { return d == null ? null : d.getTime(); } }',
                NoteDao: `import androidx.room.*; import androidx.lifecycle.LiveData; @Dao public interface NoteDao {
                    @Insert(onConflict = OnConflictStrategy.REPLACE) long add(Note n);
                    @Update int change(Note n);
                    @Delete void remove(Note n);
                    @Query("SELECT * FROM notes ORDER BY title COLLATE NOCASE") LiveData<List<Note>> all();
                    @Query("SELECT * FROM notes WHERE title LIKE '%' || :text || '%'") List<Note> find(String text);
                    @Query("SELECT COUNT(*) FROM notes") int count();
                }`,
                AppDb: 'import androidx.room.*; @Database(entities = {Note.class}, version = 1, exportSchema = false) @TypeConverters(Dates.class) public abstract class AppDb extends RoomDatabase { public abstract NoteDao notes(); }',
                MainActivity: activity('import androidx.room.*; import java.util.concurrent.*;', `
                    AppDb db; ExecutorService io = Executors.newSingleThreadExecutor();
                    void put(String t) { Note n = new Note(); n.title = t; n.done = new Date(5); k("id " + db.notes().add(n)); }
                    public void add(View v) { io.execute(() -> db.runInTransaction(() -> { put("Süt"); put("ekmek"); })); }
                    public void find(View v) { io.execute(() -> { Note n = db.notes().find("kme").get(0); n.title = "Ekmek!"; k("changed " + db.notes().change(n) + " " + n.done.getTime() + " " + db.notes().count()); }); }
                    public void fail(View v) { io.execute(() -> { try { db.runInTransaction(() -> { put("x"); throw new IllegalStateException("stop"); }); } catch (IllegalStateException e) { k(e.getMessage() + " " + db.notes().count()); } }); }
                    public void main(View v) { try { db.notes().count(); } catch (IllegalStateException e) { k(e.getMessage().substring(0, 41)); } }`,
                'db = Room.databaseBuilder(getApplicationContext(), AppDb.class, "notes.db").build(); db.notes().all().observe(this, l -> { StringBuilder s = new StringBuilder(); for (Note n : l) s.append(n.title).append(";"); out(s.toString()); });')
            },
            res: page(['add', 'find', 'fail', 'main'])
        });
        await app.tap('add');
        assert.deepEqual(await said(app, 2), ['id 1', 'id 2']);
        await app.until(a => a.text('out') === 'ekmek;Süt;', 'live data', 15000);
        await app.tap('find');
        assert.deepEqual(await said(app, 1), ['changed 1 5 2']);
        await app.until(a => a.text('out') === 'Ekmek!;Süt;', 'live data after the change', 15000);
        await app.tap('fail');
        assert.deepEqual(await said(app, 2), ['id 3', 'stop 2']);
        await app.tap('main');
        assert.deepEqual(await said(app, 1), ['Cannot access database on the main thread']);
        await app.stop();
        await app.run();
        await app.until(a => a.text('out') === 'Ekmek!;Süt;', 'the data is still there', 15000);
    });

    test('Room explains a wrong query at the right line', async () => {
        const p = await kit.project({
            java: {
                Note: 'import androidx.room.*; @Entity public class Note { @PrimaryKey public int id; }',
                NoteDao: 'import androidx.room.*; @Dao public interface NoteDao {\n@Query("SELECT * FROM nots") List<Note> all(); }',
                AppDb: 'import androidx.room.*; @Database(entities = {Note.class}, version = 1, exportSchema = false) public abstract class AppDb extends RoomDatabase { public abstract NoteDao notes(); }',
                MainActivity: activity('', '')
            }, res: page([])
        });
        const r = await kit.api.actions.run({ id: p.id });
        assert.equal(r.ok, false);
        const d = r.diagnostics.find(x => x.severity === 'error');
        assert.match(d.message, /no such table: nots/);
        assert.match(d.path, /NoteDao\.java$/);
        assert.match(fs.readFileSync(path.join(p.project.dir, d.path), 'utf8').split('\n')[d.line - 1], /FROM nots/);
    });

    test('Glide and Picasso show pictures from the internet', async () => {
        const app = await start({
            ...NET, glass: true,
            java: { MainActivity: activity('import com.bumptech.glide.*; import com.squareup.picasso.*;', `
                int left = 60;
                public void many(View v) { ImageView one = findViewById(R.id.one); Glide.with(this).load("${url}pic.png?" + left).into(new com.bumptech.glide.request.target.CustomTarget<android.graphics.drawable.Drawable>(20, 20) {
                    @Override public void onResourceReady(android.graphics.drawable.Drawable d, com.bumptech.glide.request.transition.Transition<? super android.graphics.drawable.Drawable> t) { one.setImageDrawable(d); if (--left > 0) one.post(() -> many(null)); else k("many " + d.getIntrinsicWidth()); }
                    @Override public void onLoadFailed(android.graphics.drawable.Drawable d) { k("failed at " + left); }
                    @Override public void onLoadCleared(android.graphics.drawable.Drawable d) { } }); }`,
                `Glide.with(this).load("${url}pic.png").into((ImageView) findViewById(R.id.one)); Picasso.get().load("${url}pic.png").into((ImageView) findViewById(R.id.two), new Callback() { @Override public void onSuccess() { k("picasso"); } @Override public void onError(Exception e) { k("" + e); } });`) },
            res: page(['many'], `<ImageView android:id="@+id/one" ${size('100dp', '100dp')}/><ImageView android:id="@+id/two" ${size('100dp', '100dp')}/>`)
        });
        await app.place({ one: [0, 0, 262, 262], two: [0, 262, 262, 262] });
        await app.until(a => /@bitmap/.test(JSON.stringify(a.view('one').attrs)) && /@bitmap/.test(JSON.stringify(a.view('two').attrs)), 'both pictures', 15000);
        assert.deepEqual(await said(app, 1), ['picasso']);
        await app.tap('many');
        assert.match((await said(app, 1))[0], /^many \d+$/);
    });

    test('views from libraries: charts, round pictures, own attributes', async () => {
        const app = await start({
            glass: true,
            java: { MainActivity: activity('import com.github.mikephil.charting.charts.*; import com.github.mikephil.charting.data.*; import de.hdodenhof.circleimageview.*;', '',
                'BarChart c = findViewById(R.id.chart); BarDataSet s = new BarDataSet(Arrays.asList(new BarEntry(1, 5), new BarEntry(2, 8)), "Not"); c.setData(new BarData(s)); c.invalidate(); k("" + ((CircleImageView) findViewById(R.id.face)).getBorderWidth());') },
            res: { ...page([], `<com.github.mikephil.charting.charts.BarChart android:id="@+id/chart" ${size('300dp', '200dp')}/><de.hdodenhof.circleimageview.CircleImageView android:id="@+id/face" ${size('80dp', '80dp')} android:src="@drawable/dot" app:civ_border_width="2dp" app:civ_border_color="#FF0000"/>`), 'drawable/dot': '<shape><solid android:color="#0000FF"/></shape>' }
        });
        assert.deepEqual(await said(app, 1), ['5']);
        await app.place({ chart: [0, 0, 788, 525], face: [0, 525, 210, 210] });
        await app.until(a => JSON.stringify(a.view('chart')).includes('Not'), 'the chart is drawn', 8000);
    });

    test('Lottie plays an animation of the project', async () => {
        const box = { ty: 'gr', it: [{ ty: 'rc', d: 1, s: { a: 0, k: [50, 50] }, p: { a: 0, k: [0, 0] }, r: { a: 0, k: 0 } }, { ty: 'fl', c: { a: 0, k: [1, 0, 0, 1] }, o: { a: 0, k: 100 } }, { ty: 'tr', p: { a: 0, k: [0, 0] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 } }] };
        const json = { v: '5.5.7', fr: 30, ip: 0, op: 6, w: 100, h: 100, nm: 'a', ddd: 0, assets: [], layers: [{ ddd: 0, ind: 1, ty: 4, nm: 'l', sr: 1, ks: { o: { a: 0, k: 100 }, r: { a: 1, k: [{ i: { x: [0.8], y: [0.8] }, o: { x: [0.2], y: [0.2] }, t: 0, s: [0] }, { t: 6, s: [90] }] }, p: { a: 0, k: [50, 50, 0] }, a: { a: 0, k: [0, 0, 0] }, s: { a: 0, k: [100, 100, 100] } }, ao: 0, shapes: [box], ip: 0, op: 6, st: 0, bm: 0 }] };
        const app = await start({
            glass: true,
            java: { MainActivity: activity('import com.airbnb.lottie.*; import android.animation.*;', '',
                'LottieAnimationView l = findViewById(R.id.anim); l.addAnimatorListener(new AnimatorListenerAdapter() { @Override public void onAnimationEnd(Animator a) { k("end " + l.getProgress()); } }); l.setAnimation("box.json"); l.playAnimation();') },
            res: page([], `<com.airbnb.lottie.LottieAnimationView android:id="@+id/anim" ${size('100dp', '100dp')}/>`),
            files: { 'assets/box.json': JSON.stringify(json) }
        });
        await app.place({ anim: [0, 0, 262, 262] });
        assert.deepEqual(await said(app, 1), ['end 1.0']);
    });

    test('the other libraries of the "Libraries" window run together in one app', async () => {
        const used = ['Toasty', 'FlexboxLayout', 'SDP', 'SSP', 'Shimmer', 'ZXing', 'Moshi', 'Jackson', 'jsoup', 'OkHttp', 'EventBus', 'RxJava', 'Dagger', 'Timber', 'Dexter', 'Joda-Time', 'Commons Lang', 'Guava'].map(n => CATALOG.find(c => c.name === n));
        const app = await start({
            glass: true,
            manifest: '<uses-permission android:name="android.permission.INTERNET"/>',
            files: { 'android-project.json': JSON.stringify({ dependencies: used.flatMap(c => c.libs), annotationProcessors: used.flatMap(c => c.processors) }) },
            java: {
                Tool: 'public class Tool { @javax.inject.Inject public Tool() { } String name() { return "tool"; } }',
                Maker: '@dagger.Component public interface Maker { void into(MainActivity a); }',
                MainActivity: activity('import com.karumi.dexter.*; import com.karumi.dexter.listener.*; import com.karumi.dexter.listener.single.*; import org.greenrobot.eventbus.*; import org.json.JSONObject;',
                    '@javax.inject.Inject Tool tool; @Subscribe public void on(String s) { k("bus " + s); }',
                    `es.dmoral.toasty.Toasty.success(this, "Saved").show();
                    android.graphics.Rect r = new android.graphics.Rect(); android.graphics.drawable.Drawable frame = getDrawable(es.dmoral.toasty.R.drawable.toast_frame);
                    k(frame.getPadding(r) + " " + (r.left > 0 && r.left * 2 < frame.getIntrinsicWidth())); findViewById(R.id.box).setBackground(frame);
                    k(getResources().getDimension(com.intuit.sdp.R.dimen._16sdp) + " " + getResources().getDimension(com.intuit.ssp.R.dimen._16ssp));
                    com.facebook.shimmer.ShimmerFrameLayout wait = findViewById(R.id.wait); wait.startShimmer(); k("" + wait.isShimmerStarted());
                    k(new com.squareup.moshi.Moshi.Builder().build().adapter(Object.class).toJson(Arrays.asList(1.5, "a")));
                    try { k(new com.fasterxml.jackson.databind.ObjectMapper().writeValueAsString(Collections.singletonMap("a", 1)) + new com.google.zxing.qrcode.QRCodeWriter().encode("hello", com.google.zxing.BarcodeFormat.QR_CODE, 100, 100).getWidth()); } catch (Exception e) { k("" + e); }
                    k(org.jsoup.Jsoup.parse("<p>Hi <b>you</b></p>").select("b").text() + okhttp3.HttpUrl.parse("https://a.b/c?d=e").queryParameter("d"));
                    EventBus.getDefault().register(this); EventBus.getDefault().post("hey");
                    DaggerMaker.create().into(this); k(tool.name());
                    timber.log.Timber.plant(new timber.log.Timber.DebugTree()); timber.log.Timber.tag("K").d("timber %d", 5);
                    k(org.joda.time.Days.daysBetween(new org.joda.time.LocalDate(2026, 1, 1), new org.joda.time.LocalDate(2026, 12, 30)).getDays() + org.apache.commons.lang3.StringUtils.capitalize("abc") + com.google.common.collect.ImmutableList.of(3, 1).reverse());
                    io.reactivex.rxjava3.core.Observable.just(1, 2).map(x -> x * 2).subscribeOn(io.reactivex.rxjava3.schedulers.Schedulers.io()).observeOn(io.reactivex.rxjava3.android.schedulers.AndroidSchedulers.mainThread()).toList().subscribe(l -> { k("rx " + l + (Looper.myLooper() == Looper.getMainLooper()));
                        Dexter.withContext(this).withPermission("android.permission.INTERNET").withListener(new BasePermissionListener() { @Override public void onPermissionGranted(PermissionGrantedResponse p) { k("granted"); } @Override public void onPermissionDenied(PermissionDeniedResponse p) { k("denied"); } }).check(); });`)
            },
            res: page([], `<com.google.android.flexbox.FlexboxLayout android:layout_width="match_parent" android:layout_height="wrap_content" app:flexWrap="wrap"><Button android:layout_width="wrap_content" android:layout_height="wrap_content" android:text="a"/></com.google.android.flexbox.FlexboxLayout><com.facebook.shimmer.ShimmerFrameLayout android:id="@+id/wait" ${size('100dp', '20dp')}/><TextView android:id="@+id/box" android:layout_width="@dimen/_100sdp" android:layout_height="@dimen/_60sdp"/>`)
        });
        assert.deepEqual(await said(app, 12), ['true true', '42.0 42.0', 'true', '[1.5,"a"]', '{"a":1}100', 'youe', 'bus hey', 'tool', 'timber 5', '363Abc[1, 3]', 'rx [2, 4]true', 'granted']);
        assert.deepEqual(app.toasts, ['Saved']);
        await app.place({ box: [0, 0, 262, 158], wait: [0, 158, 262, 52] });
        await app.until(a => ((a.view('box').back || {}).ops || []).length >= 9, 'the frame around the text is drawn in nine pieces');
    });
});
