'use strict';
// Views, attributes and content providers that a project writes itself.
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { Kit, FULL, WRAP, size } = require('./phoneKit');

const kit = new Kit();
const open = [];
const start = async (spec) => { const a = await kit.start(spec); open.push(a); return a.ok(); };
before(() => kit.open());
after(async () => { for (const a of open) await a.stop(); kit.close(); });

describe('own views and providers', { concurrency: 2 }, () => {
    test('attributes of a view, styles and state while the phone is turned', async () => {
        const app = await start({
            java: {
                Meter: `import android.content.res.*; import android.graphics.*;
public class Meter extends View {
    int max, color, kind, count; float bar; String label; boolean big;
    public Meter(Context c, AttributeSet a) {
        super(c, a);
        TypedArray t = c.obtainStyledAttributes(a, R.styleable.Meter);
        max = t.getInt(R.styleable.Meter_max, 100);
        color = t.getColor(R.styleable.Meter_barColor, Color.BLACK);
        bar = t.getDimension(R.styleable.Meter_barHeight, 0);
        label = t.getString(R.styleable.Meter_label);
        kind = t.getInt(R.styleable.Meter_kind, -1);
        big = t.getBoolean(R.styleable.Meter_big, false);
        t.recycle();
    }
    @Override protected Parcelable onSaveInstanceState() { State s = new State(super.onSaveInstanceState()); s.count = count; return s; }
    @Override protected void onRestoreInstanceState(Parcelable p) { State s = (State) p; super.onRestoreInstanceState(s.getSuperState()); count = s.count; }
    static class State extends BaseSavedState {
        int count;
        State(Parcelable p) { super(p); }
        State(Parcel in) { super(in); count = in.readInt(); }
        @Override public void writeToParcel(Parcel out, int flags) { super.writeToParcel(out, flags); out.writeInt(count); }
        public static final Parcelable.Creator<State> CREATOR = new Parcelable.Creator<State>() {
            public State createFromParcel(Parcel in) { return new State(in); }
            public State[] newArray(int n) { return new State[n]; }
        };
    }
}`,
                MainActivity: `public class MainActivity extends AppCompatActivity {
    Meter a, b;
    @Override protected void onCreate(Bundle s) {
        super.onCreate(s); setContentView(R.layout.activity_main); a = findViewById(R.id.a); b = findViewById(R.id.b);
        if (s == null) for (Meter m : new Meter[]{a, b}) Log.d("K", m.max + " " + Integer.toHexString(m.color) + " " + m.bar + " " + m.label + " " + m.kind + " " + m.big);
    }
    @Override protected void onRestoreInstanceState(Bundle s) { super.onRestoreInstanceState(s); Log.d("K", "count " + a.count + " " + b.count); }
    public void turn(View v) { a.count = 7; recreate(); }
}`
            },
            res: {
                'values/attrs': '<resources><declare-styleable name="Meter"><attr name="max" format="integer"/><attr name="barColor" format="color|reference"/><attr name="barHeight" format="dimension"/><attr name="label" format="string"/><attr name="kind"><enum name="round" value="3"/><enum name="flat" value="4"/></attr><attr name="big" format="boolean"/></declare-styleable><color name="mine">#112233</color><style name="MeterStyle"><item name="max">55</item><item name="kind">round</item></style></resources>',
                'layout/activity_main': `<LinearLayout ${FULL} android:orientation="vertical">
<${'com.ornek.kit'}.Meter android:id="@+id/a" ${size('100dp', '20dp')} app:max="20" app:barColor="@color/mine" app:barHeight="2dp" app:label="@string/app_name" app:kind="flat" app:big="true"/>
<${'com.ornek.kit'}.Meter android:id="@+id/b" ${size('100dp', '20dp')} style="@style/MeterStyle"/><Button android:id="@+id/turn" ${WRAP} android:onClick="turn"/></LinearLayout>`
            }
        });
        const [a, b] = app.marks();
        assert.match(a, /^20 ff112233 5\.25 \S+ 4 true$/);
        assert.equal(b, '55 ff000000 0.0 null 3 false');
        await app.tap('turn');
        assert.deepEqual(app.marks(), ['count 7 0']);
    });

    test('a content provider with its database, observers and types', async () => {
        const app = await start({
            components: '<provider android:name=".Notes" android:authorities="com.ornek.kit.notes" android:exported="false"/>',
            java: {
                Notes: `import android.database.*; import android.database.sqlite.*; import android.net.Uri;
public class Notes extends ContentProvider {
    static final Uri ALL = Uri.parse("content://com.ornek.kit.notes/note");
    static final UriMatcher M = new UriMatcher(UriMatcher.NO_MATCH);
    static { M.addURI("com.ornek.kit.notes", "note", 1); M.addURI("com.ornek.kit.notes", "note/#", 2); }
    SQLiteOpenHelper h;
    @Override public boolean onCreate() {
        Log.d("K", "provider");
        h = new SQLiteOpenHelper(getContext(), "n.db", null, 1) {
            @Override public void onCreate(SQLiteDatabase d) { d.execSQL("CREATE TABLE note (_id INTEGER PRIMARY KEY, title TEXT)"); }
            @Override public void onUpgrade(SQLiteDatabase d, int o, int n) { }
        };
        return true;
    }
    String where(Uri u) { switch (M.match(u)) { case 1: return null; case 2: return "_id=" + ContentUris.parseId(u); default: throw new IllegalArgumentException("Unknown " + u); } }
    @Override public Cursor query(Uri u, String[] p, String s, String[] a, String o) { Cursor c = h.getReadableDatabase().query("note", p, where(u), null, null, null, o); c.setNotificationUri(getContext().getContentResolver(), u); return c; }
    @Override public String getType(Uri u) { return M.match(u) == 1 ? "vnd.android.cursor.dir/note" : "vnd.android.cursor.item/note"; }
    @Override public Uri insert(Uri u, ContentValues v) { Uri n = ContentUris.withAppendedId(ALL, h.getWritableDatabase().insert("note", null, v)); getContext().getContentResolver().notifyChange(n, null); return n; }
    @Override public int delete(Uri u, String s, String[] a) { return h.getWritableDatabase().delete("note", where(u), null); }
    @Override public int update(Uri u, ContentValues v, String s, String[] a) { return h.getWritableDatabase().update("note", v, where(u), null); }
}`,
                MainActivity: `import android.database.*; import android.net.Uri;
public class MainActivity extends AppCompatActivity {
    void k(String s) { Log.d("K", s); }
    @Override protected void onCreate(Bundle s) {
        super.onCreate(s); setContentView(R.layout.activity_main); k("activity");
        getContentResolver().registerContentObserver(Notes.ALL, true, new ContentObserver(new Handler(Looper.getMainLooper())) { @Override public void onChange(boolean self, Uri u) { k("changed " + u); } });
    }
    public void go(View v) {
        ContentValues c = new ContentValues(); c.put("title", "Süt");
        Uri u = getContentResolver().insert(Notes.ALL, c);
        c.put("title", "Çay"); k(getContentResolver().update(u, c, null, null) + " " + getContentResolver().getType(u));
        try (Cursor q = getContentResolver().query(u, null, null, null, null)) { q.moveToFirst(); k(q.getString(q.getColumnIndexOrThrow("title"))); }
        k(getContentResolver().delete(Notes.ALL, null, null) + "");
        Uri web = new Uri.Builder().scheme("https").authority("a.b").appendPath("x y").appendQueryParameter("q", "ş&1").build(); k(web + " " + web.getQueryParameter("q") + " " + web.getPathSegments());
    }
    public void bad(View v) { getContentResolver().insert(Uri.parse("content://nobody/x"), new ContentValues()); }
}`
            },
            res: { 'layout/activity_main': `<LinearLayout ${FULL}><Button android:id="@+id/go" ${WRAP} android:onClick="go"/><Button android:id="@+id/bad" ${WRAP} android:onClick="bad"/></LinearLayout>` }
        });
        assert.deepEqual(app.marks(), ['provider', 'activity']);
        await app.tap('go');
        await app.until(a => a.logs.some(l => /^changed/.test(l.message)), 'the observer');
        assert.deepEqual(app.marks(), ['1 vnd.android.cursor.item/note', 'Çay', '1', 'https://a.b/x%20y?q=%C5%9F%261 ş&1 [x y]', 'changed content://com.ornek.kit.notes/note/1']);
        await app.send({ type: 'click', key: app.view('bad').key }, { crash: true });
        assert.match(app.screen.crashed.message, /IllegalArgumentException: Unknown URL content:\/\/nobody\/x/);
    });
});
