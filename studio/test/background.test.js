'use strict';
// Permissions, notifications, services, broadcasts, alarms, JSON and the network rules on the virtual phone.
const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const { Kit, FULL, WRAP } = require('./phoneKit');

const kit = new Kit();
const open = [];
const start = async (spec) => { const a = await kit.start(spec); open.push(a); return a.ok(); };
before(() => kit.open());
after(async () => { for (const a of open) await a.stop(); kit.close(); });

const IMPORTS = 'import android.app.*; import android.content.pm.*; import android.graphics.*; import android.net.*; import androidx.core.app.*; import androidx.core.content.*; import androidx.activity.result.*; import androidx.activity.result.contract.*; import android.Manifest; import org.json.*; import java.io.*; import java.net.*; import android.app.AlertDialog; import android.app.Notification; import android.app.TaskStackBuilder; import android.app.RemoteInput;\n';
const java = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, IMPORTS + v]));
/** An activity with one button per method, and a text "out". */
const page = (names) => ({ 'layout/activity_main': `<LinearLayout ${FULL} android:orientation="vertical"><TextView android:id="@+id/out" ${WRAP}/>${names.map(n => `<Button android:id="@+id/${n}" ${WRAP} android:onClick="${n}"/>`).join('')}</LinearLayout>` });
const activity = (body, create = '') => `public class MainActivity extends AppCompatActivity {
    void k(String s) { Log.d("K", s); }
    void out(String s) { runOnUiThread(() -> ((TextView) findViewById(R.id.out)).setText(s)); }
    @Override protected void onCreate(Bundle b) { super.onCreate(b); setContentView(R.layout.activity_main); ${create} }
    ${body}
}`;
const uses = (...names) => names.map(n => `<uses-permission android:name="android.permission.${n}"/>`).join('');
const allow = async (app, yes = true) => {
    await app.until(a => a.screen.dialog, 'the permission question');
    return app.send({ type: 'dialog', button: yes ? 'positive' : 'negative' });
};
const notes = (app) => app.screen.notifications || [];
const shade = (app, op, title, more = {}) => {
    const n = notes(app).find(x => x.title === title);
    assert.ok(n, `${title} is not in the shade: ${JSON.stringify(app.screen.notifications)}`);
    return app.send({ type: 'notification', op, key: n.key, ...more });
};

describe('background', { concurrency: 3 }, () => {
    test('permissions: question, answer, reason, remembered', async () => {
        const app = await start({
            manifest: uses('CAMERA', 'RECORD_AUDIO', 'INTERNET'),
            java: java({ MainActivity: activity(`
                ActivityResultLauncher<String> one = registerForActivityResult(new ActivityResultContracts.RequestPermission(), ok -> k("one " + ok));
                public void ask(View v) { k("why " + ActivityCompat.shouldShowRequestPermissionRationale(this, Manifest.permission.CAMERA)); ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.CAMERA, Manifest.permission.READ_CONTACTS}, 7); }
                public void sound(View v) { one.launch(Manifest.permission.RECORD_AUDIO); }
                public void check(View v) { k("camera " + ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) + " internet " + ContextCompat.checkSelfPermission(this, Manifest.permission.INTERNET)); }
                @Override public void onRequestPermissionsResult(int code, String[] names, int[] grants) { super.onRequestPermissionsResult(code, names, grants); k(code + " " + names.length + " " + grants[0] + " " + grants[1]); }`) }),
            res: page(['ask', 'sound', 'check'])
        });
        await app.tap('check');
        await app.tap('ask');
        await allow(app, false);
        await app.tap('ask');
        await allow(app, true);
        await app.tap('check');
        await app.tap('sound');
        await allow(app, true);
        await app.tap('sound');
        await app.until(a => a.logs.filter(l => l.message === 'one true').length === 2, 'second answer');
        assert.deepEqual(app.marks(), ['camera -1 internet 0', 'why false', '7 2 -1 -1', 'why true', '7 2 0 -1', 'camera 0 internet 0', 'one true', 'one true']);
        assert.match(app.warnings.join('\n'), /READ_CONTACTS/);
        await app.stop();
        await app.run();
        await app.tap('check');
        assert.deepEqual(app.marks(), ['camera 0 internet 0']);
    });

    test('notifications: channel, permission, styles, actions, reply, dismiss', async () => {
        const app = await start({
            manifest: uses('POST_NOTIFICATIONS'),
            components: '<receiver android:name=".Actions" android:exported="false"/>',
            java: java({
                MainActivity: activity(`
                    NotificationManagerCompat nm;
                    public void perm(View v) { requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1); }
                    public void none(View v) { nm.notify(9, new NotificationCompat.Builder(this, "missing").setSmallIcon(R.drawable.bell).setContentTitle("x").build()); }
                    PendingIntent action(String name, int flags) { return PendingIntent.getBroadcast(this, name.hashCode(), new Intent(this, Actions.class).setAction(name), flags); }
                    public void show(View v) {
                        Intent i = new Intent(this, DetailActivity.class).putExtra("from", "shade");
                        PendingIntent open = PendingIntent.getActivity(this, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                        nm.notify(1, new NotificationCompat.Builder(this, "news").setSmallIcon(R.drawable.bell).setContentTitle("Merhaba").setContentText("Kısa")
                            .setStyle(new NotificationCompat.BigTextStyle().bigText("Uzun uzun")).setContentIntent(open).setAutoCancel(true).setColor(Color.RED)
                            .addAction(0, "Sil", action("sil", PendingIntent.FLAG_IMMUTABLE)).setDeleteIntent(action("gitti", PendingIntent.FLAG_IMMUTABLE)).build());
                        nm.notify(2, new NotificationCompat.Builder(this, "quiet").setSmallIcon(R.drawable.bell).setContentTitle("İndirme").setProgress(100, 40, false).setOngoing(true).build());
                        androidx.core.app.RemoteInput in = new androidx.core.app.RemoteInput.Builder("yanit").setLabel("Yaz").build();
                        nm.notify(3, new NotificationCompat.Builder(this, "news").setSmallIcon(R.drawable.bell).setContentTitle("Mesaj")
                            .addAction(new NotificationCompat.Action.Builder(0, "Yanıtla", action("yanitla", PendingIntent.FLAG_MUTABLE)).addRemoteInput(in).build()).setDeleteIntent(action("gitti", PendingIntent.FLAG_IMMUTABLE)).build());
                    }`, `nm = NotificationManagerCompat.from(this);
                    NotificationManager m = getSystemService(NotificationManager.class);
                    m.createNotificationChannel(new NotificationChannel("news", "Haber", NotificationManager.IMPORTANCE_HIGH));
                    m.createNotificationChannel(new NotificationChannel("quiet", "Sessiz", NotificationManager.IMPORTANCE_LOW));`),
                DetailActivity: 'public class DetailActivity extends Activity { @Override protected void onCreate(Bundle b) { super.onCreate(b); TextView t = new TextView(this); t.setId(R.id.out); t.setText(getIntent().getStringExtra("from")); setContentView(t); } }',
                Actions: `public class Actions extends BroadcastReceiver { @Override public void onReceive(Context c, Intent i) {
                    Bundle r = androidx.core.app.RemoteInput.getResultsFromIntent(i);
                    Log.d("K", i.getAction() + (r == null ? "" : " " + r.getCharSequence("yanit")));
                    if (i.getAction().equals("sil")) NotificationManagerCompat.from(c).cancel(1);
                } }`
            }),
            res: { ...page(['perm', 'none', 'show']), 'drawable/bell': '<vector android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24"><path android:pathData="M4,4h16v16h-16z" android:fillColor="#000"/></vector>' }
        });
        await app.tap('show');
        assert.equal(notes(app).length, 0, 'not allowed yet');
        assert.match(app.warnings.join('\n'), /POST_NOTIFICATIONS/);
        await app.tap('perm');
        await allow(app);
        await app.tap('none');
        assert.match(app.warnings.join('\n'), /createNotificationChannel/);
        await app.tap('show');
        const [message, progress, hello] = app.screen.notifications;
        assert.deepEqual([hello.title, hello.text, hello.big, hello.color, hello.opens, hello.icon], ['Merhaba', 'Kısa', 'Uzun uzun', '#FF0000', true, '@drawable/bell']);
        assert.ok(hello.alert && !progress.alert && progress.quiet && progress.fixed);
        assert.deepEqual([progress.max, progress.progress], [100, 40]);
        assert.equal(message.actions[0].reply, 'Yaz');
        await shade(app, 'action', 'Mesaj', { index: 0, text: 'Tamam 👍' });
        await shade(app, 'dismiss', 'Mesaj');
        await shade(app, 'dismiss', 'İndirme');
        assert.equal(notes(app).length, 2, 'an ongoing one stays');
        await shade(app, 'action', 'Merhaba', { index: 0 });
        assert.deepEqual(notes(app).map(n => n.title), ['İndirme']);
        assert.deepEqual(app.marks(), ['yanitla Tamam 👍', 'gitti', 'sil']);
        await app.tap('show');
        await shade(app, 'open', 'Merhaba');
        assert.equal(app.text('out'), 'shade');
        assert.ok(!notes(app).some(n => n.title === 'Merhaba'), 'auto cancel');
        await app.back();
        await app.send({ type: 'notification', op: 'clear' });
        assert.deepEqual(notes(app).map(n => n.title), ['İndirme']);
    });

    test('services: started, bound, foreground, IntentService', async () => {
        const app = await start({
            manifest: uses('POST_NOTIFICATIONS', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_DATA_SYNC'),
            components: '<service android:name=".Music" android:foregroundServiceType="dataSync"/><service android:name=".Counter"/><service android:name=".Work"/>',
            java: java({
                MainActivity: activity(`
                    Counter counter;
                    ServiceConnection c = new ServiceConnection() {
                        @Override public void onServiceConnected(ComponentName n, IBinder b) { counter = ((Counter.Local) b).get(); k("connected " + counter.next()); }
                        @Override public void onServiceDisconnected(ComponentName n) { k("lost"); }
                    };
                    public void music(View v) { ContextCompat.startForegroundService(this, new Intent(this, Music.class).putExtra("song", "Bir")); }
                    public void end(View v) { k("stopped " + stopService(new Intent(this, Music.class))); }
                    public void bind(View v) { k("bind " + bindService(new Intent(this, Counter.class), c, BIND_AUTO_CREATE)); }
                    public void use(View v) { k("next " + counter.next()); }
                    public void free(View v) { unbindService(c); }
                    public void work(View v) { startService(new Intent(this, Work.class).putExtra("n", 1)); startService(new Intent(this, Work.class).putExtra("n", 2)); }
                    public void lost(View v) { k("" + startService(new Intent(this, Missing.class))); }
                `),
                Music: `public class Music extends Service {
                    @Override public void onCreate() { Log.d("K", "music create"); getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel("m", "Müzik", NotificationManager.IMPORTANCE_LOW)); }
                    @Override public int onStartCommand(Intent i, int flags, int id) { Log.d("K", "music " + i.getStringExtra("song") + " " + id); startForeground(5, new NotificationCompat.Builder(this, "m").setSmallIcon(android.R.drawable.ic_media_play).setContentTitle("Çalıyor").build()); return START_STICKY; }
                    @Override public void onDestroy() { Log.d("K", "music destroy"); }
                    @Override public IBinder onBind(Intent i) { return null; }
                }`,
                Counter: `public class Counter extends Service {
                    int n; class Local extends Binder { Counter get() { return Counter.this; } }
                    int next() { return ++n; }
                    @Override public IBinder onBind(Intent i) { Log.d("K", "bind"); return new Local(); }
                    @Override public boolean onUnbind(Intent i) { Log.d("K", "unbind"); return false; }
                    @Override public void onDestroy() { Log.d("K", "counter destroy"); }
                }`,
                Work: `public class Work extends IntentService {
                    public Work() { super("work"); }
                    @Override protected void onHandleIntent(Intent i) { Log.d("K", "work " + i.getIntExtra("n", 0) + " " + (Looper.myLooper() == Looper.getMainLooper())); }
                    @Override public void onDestroy() { super.onDestroy(); Log.d("K", "work destroy"); }
                }`,
                Missing: 'public class Missing extends Service { @Override public IBinder onBind(Intent i) { return null; } }'
            }),
            res: page(['music', 'end', 'bind', 'use', 'free', 'work', 'lost'])
        });
        const said = (n) => app.until(a => a.logs.filter(l => l.tag === 'K').length >= n, n + ' entries').then(() => app.marks());
        await app.tap('music');
        assert.deepEqual(await said(2), ['music create', 'music Bir 1']);
        await app.tap('end');
        assert.deepEqual(await said(2), ['stopped true', 'music destroy']);
        await app.tap('bind');
        assert.deepEqual(await said(3), ['bind true', 'bind', 'connected 1']);
        await app.tap('use');
        await app.tap('free');
        assert.deepEqual(await said(3), ['next 2', 'unbind', 'counter destroy']);
        await app.tap('work');
        assert.deepEqual(await said(3), ['work 1 false', 'work 2 false', 'work destroy']);
        await app.tap('lost');
        assert.deepEqual(await said(1), ['null']);
        assert.match(app.warnings.join('\n'), /Missing/);
        await app.tap('music');
        await app.back();
        await app.until(a => a.screen.background, 'background');
        assert.ok(app.screen.alive, 'the service keeps the app alive');
    });

    test('broadcasts: registered, manifest, ordered, system events', async () => {
        const app = await start({
            manifest: uses('RECEIVE_BOOT_COMPLETED'),
            components: '<receiver android:name=".Boot" android:exported="false"><intent-filter><action android:name="android.intent.action.BOOT_COMPLETED"/></intent-filter></receiver>',
            java: java({
                MainActivity: activity(`
                    final BroadcastReceiver r = new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) {
                        if (Intent.ACTION_BATTERY_CHANGED.equals(i.getAction())) k("battery " + i.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) + " " + isInitialStickyBroadcast());
                        else if (Intent.ACTION_AIRPLANE_MODE_CHANGED.equals(i.getAction())) k("plane " + i.getBooleanExtra("state", false));
                        else k(i.getAction() + " " + i.getStringExtra("text"));
                    } };
                    public void mine(View v) { sendBroadcast(new Intent("com.ornek.kit.HI").setPackage(getPackageName()).putExtra("text", "selam")); }
                    public void off(View v) { unregisterReceiver(r); }`,
                `IntentFilter f = new IntentFilter("com.ornek.kit.HI"); f.addAction(Intent.ACTION_BATTERY_CHANGED); f.addAction(Intent.ACTION_AIRPLANE_MODE_CHANGED);
                 ContextCompat.registerReceiver(this, r, f, ContextCompat.RECEIVER_NOT_EXPORTED);`),
                Boot: 'public class Boot extends BroadcastReceiver { @Override public void onReceive(Context c, Intent i) { Log.d("K", "boot " + i.getAction()); } }'
            }),
            res: page(['mine', 'off'])
        });
        await app.until(a => a.logs.some(l => l.message.startsWith('battery')), 'sticky battery');
        await app.tap('mine');
        await app.until(a => a.logs.some(l => l.message.includes('selam')), 'own broadcast');
        await app.send({ type: 'system', action: 'android.intent.action.BATTERY_CHANGED', level: 12, on: false });
        await app.send({ type: 'system', action: 'android.intent.action.AIRPLANE_MODE', on: true });
        await app.send({ type: 'system', action: 'android.intent.action.BOOT_COMPLETED' });
        await app.until(a => a.logs.some(l => l.message.startsWith('boot')), 'boot');
        assert.deepEqual(app.marks(), ['battery 80 true', 'com.ornek.kit.HI selam', 'battery 12 false', 'plane true', 'boot android.intent.action.BOOT_COMPLETED']);
        await app.tap('off');
        await app.tap('mine');
        await new Promise(r => setTimeout(r, 200));
        assert.deepEqual(app.marks(), []);
    });

    test('alarms: once, exact, repeating, cancelled, and a notification from the background', async () => {
        const app = await start({
            manifest: uses('POST_NOTIFICATIONS', 'USE_EXACT_ALARM'),
            application: 'android:name=".App"',
            components: '<receiver android:name=".Bell"/>',
            java: java({
                App: 'public class App extends Application { static int count; @Override public void onCreate() { super.onCreate(); Log.d("K", "app"); getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel("a", "Alarm", NotificationManager.IMPORTANCE_HIGH)); } }',
                MainActivity: activity(`
                    AlarmManager m() { return (AlarmManager) getSystemService(ALARM_SERVICE); }
                    PendingIntent p(String name) { return PendingIntent.getBroadcast(this, 0, new Intent(this, Bell.class).setAction(name), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); }
                    public void soon(View v) { ((App) getApplication()).count++; m().setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + 300, p("soon")); m().set(AlarmManager.ELAPSED_REALTIME, SystemClock.elapsedRealtime() + 200, p("never")); m().cancel(p("never")); }
                    public void ask(View v) { requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1); }
                    public void same(View v) { k("same " + (p("x") == p("x") || p("x").equals(p("x"))) + " " + (PendingIntent.getBroadcast(this, 0, new Intent(this, Bell.class).setAction("nothing"), PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE) == null)); }`),
                Bell: 'public class Bell extends BroadcastReceiver { @Override public void onReceive(Context c, Intent i) { Log.d("K", "bell " + i.getAction() + " " + App.count); NotificationManagerCompat.from(c).notify(1, new NotificationCompat.Builder(c, "a").setSmallIcon(android.R.drawable.ic_dialog_info).setContentTitle("Hatırlatma").setContentIntent(PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE)).setAutoCancel(true).build()); } }'
            }),
            res: page(['soon', 'ask', 'same'])
        });
        await app.tap('ask');
        await allow(app);
        await app.tap('same');
        await app.tap('soon');
        await app.back();
        await app.until(a => notes(a).length, 'the reminder');
        assert.ok(app.screen.background && app.screen.alive);
        assert.deepEqual(app.marks(), ['app', 'same true true', 'bell soon 1']);
        await shade(app, 'open', 'Hatırlatma');
        await app.until(a => a.screen.tree, 'the app opens again');
        assert.ok(app.view('soon'));
    });

    test('org.json behaves like Android', async () => {
        const app = await start({
            java: java({ MainActivity: activity(`
                public void go(View v) throws Exception {
                    JSONObject o = new JSONObject("{\\"name\\":\\"Işıl\\",\\"age\\":20,\\"pi\\":3.5,\\"ok\\":true,\\"list\\":[1,\\"two\\",null],\\"in\\":{\\"x\\":1}}");
                    k(o.getString("name") + o.getInt("age") + o.getDouble("pi") + o.getBoolean("ok") + o.getJSONArray("list").length() + o.getJSONObject("in").optInt("y", 9) + o.isNull("nothing"));
                    k(o.optString("age") + o.getJSONArray("list").isNull(2) + o.has("in"));
                    k(new JSONObject().put("a", 1).put("b", new JSONArray().put("x/y").put(2.0)).put("c", JSONObject.NULL).toString());
                    k(new JSONObject().put("a", new JSONArray().put(1)).toString(2));
                    try { o.getString("missing"); } catch (JSONException e) { k(e.getMessage()); }
                    try { o.getInt("name"); } catch (JSONException e) { k(e.getMessage()); }
                    try { new JSONObject("[1]"); } catch (JSONException e) { k(e.getMessage()); }
                    try { new JSONObject("{\\"a\\":"); } catch (JSONException e) { k(e.getMessage()); }
                }`.replace('throws Exception {', '{ try {').replace(/\}$/, '} catch (JSONException e) { throw new RuntimeException(e); } }')) }),
            res: page(['go'])
        });
        await app.tap('go');
        assert.deepEqual(app.marks(), [
            'Işıl203.5true39true', '20truetrue', '{"a":1,"b":["x\\/y",2],"c":null}', '{\n  "a": [\n    1\n  ]\n}',
            'No value for missing', 'Value Işıl at name of type java.lang.String cannot be converted to int',
            'Value [1] of type org.json.JSONArray cannot be converted to JSONObject', 'End of input at character 5 of {"a":'
        ]);
    });

    test('network: thread, permission and plain http rules', async () => {
        const server = http.createServer((q, r) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ path: q.url, agent: q.headers['user-agent'] })); });
        await new Promise(r => server.listen(0, '127.0.0.1', r));
        const url = `http://127.0.0.1:${server.address().port}/veri`;
        const spec = (manifest, application) => ({
            manifest, application,
            java: java({ MainActivity: activity(`
                String get() throws IOException { HttpURLConnection c = (HttpURLConnection) new URL("${url}").openConnection(); try (BufferedReader r = new BufferedReader(new InputStreamReader(c.getInputStream()))) { return c.getResponseCode() + r.readLine(); } finally { c.disconnect(); } }
                public void main(View v) { try { out(get()); } catch (IOException e) { out("io"); } catch (NetworkOnMainThreadException e) { out("main thread"); } }
                public void thread(View v) { new Thread(() -> { try { out(get()); } catch (Exception e) { out(e.getClass().getSimpleName() + ": " + e.getMessage()); } }).start(); }`) }),
            res: page(['main', 'thread'])
        });
        try {
            const [good, noPermission, noPlain] = await Promise.all([
                start(spec(uses('INTERNET'), 'android:usesCleartextTraffic="true"')), start(spec('', 'android:usesCleartextTraffic="true"')), start(spec(uses('INTERNET'), ''))
            ]);
            await good.tap('main');
            assert.equal(good.text('out'), 'main thread');
            const answer = async (app, re) => { await app.tap('thread'); await app.until(a => re.test(a.text('out')), String(re)); };
            await answer(good, /^200\{"path":"\/veri","agent":"Dalvik/);
            await answer(noPermission, /^SecurityException: Permission denied \(missing INTERNET permission\?\)/);
            await answer(noPlain, /^IOException: Cleartext HTTP traffic to 127\.0\.0\.1 not permitted/);
        } finally { server.close(); }
    });
});
