const fs = require('fs');
const path = require('path');
const { parseStringsXml } = require('./xmlLayout');
const { sdkLevels } = require('./manifest');

function walkFiles(dir, ext, out = []) {
    if (!fs.existsSync(dir)) return out;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
            if (entry.name === 'build' || entry.name === '.git' || entry.name === '.gradle' || entry.name === 'node_modules') continue;
            walkFiles(full, ext, out);
        } else if (!ext || entry.name.endsWith(ext)) {
            out.push(full);
        }
    }
    return out;
}

function parseManifest(manifestText) {
    const pkgMatch = manifestText.match(/\bpackage\s*=\s*"([^"]+)"/);
    const packageName = pkgMatch ? pkgMatch[1] : 'com.example.app';

    const labelMatch = manifestText.match(/<application[\s\S]*?android:label\s*=\s*"([^"]+)"/);
    const rawLabel = labelMatch ? labelMatch[1] : 'AndroidApp';

    const activities = [];
    let launcherActivity = '';
    const actRe = /<activity\b([\s\S]*?)(?:\/>|<\/activity>)/g;
    let m;
    while ((m = actRe.exec(manifestText)) !== null) {
        const body = m[0];
        const nameMatch = body.match(/android:name\s*=\s*"([^"]+)"/);
        if (!nameMatch) continue;
        const rawName = nameMatch[1];
        const fqName = rawName.startsWith('.')
            ? packageName + rawName
            : (rawName.includes('.') ? rawName : packageName + '.' + rawName);
        const isLauncher = body.includes('android.intent.action.MAIN') && body.includes('android.intent.category.LAUNCHER');
        activities.push({ name: rawName, fqName, simpleName: fqName.split('.').pop(), isLauncher });
        if (isLauncher && !launcherActivity) launcherActivity = fqName;
    }
    if (!launcherActivity && activities.length > 0) launcherActivity = activities[0].fqName;

    return { packageName, rawLabel, activities, launcherActivity };
}

function detectGradleAppId(rootDir) {
    for (const fname of ['app/build.gradle', 'app/build.gradle.kts']) {
        const full = path.join(rootDir, fname);
        if (!fs.existsSync(full)) continue;
        const txt = fs.readFileSync(full, 'utf8');
        const m = txt.match(/(?:applicationId|namespace)\s*=?\s*["']([^"']+)["']/);
        if (m) return m[1];
    }
    return '';
}

/** Libraries written in a Gradle file as "group:artifact:version". */
function gradleLibraries(rootDir) {
    const out = { dependencies: [], annotationProcessors: [] };
    for (const name of ['app/build.gradle', 'app/build.gradle.kts']) {
        const full = path.join(rootDir, name);
        if (!fs.existsSync(full)) continue;
        const text = fs.readFileSync(full, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
        for (const m of text.matchAll(/\b(implementation|api|annotationProcessor)\b\s*\(?\s*["']([\w.-]+:[\w.-]+:[\w.+-]+)(?:@\w+)?["']/g)) out[m[1] === 'annotationProcessor' ? 'annotationProcessors' : 'dependencies'].push(m[2]);
    }
    return out;
}

function detectAndroidProject(startDir) {
    if (!startDir || !fs.existsSync(startDir)) return null;
    let cur = fs.statSync(startDir).isFile() ? path.dirname(startDir) : startDir;

    for (let depth = 0; depth < 6; depth++) {
        // 1) Zero-Gradle Native Android Project: AndroidManifest.xml + res/ + src/
        const nativeManifest = path.join(cur, 'AndroidManifest.xml');
        const nativeRes = path.join(cur, 'res');
        const nativeSrc = path.join(cur, 'src');
        if (fs.existsSync(nativeManifest) && fs.existsSync(nativeRes)) {
            return buildProjectInfo(cur, 'native', nativeManifest, nativeRes, nativeSrc, path.join(cur, 'build'));
        }

        // 2) Standard Gradle Android Project: app/src/main/AndroidManifest.xml
        const gradleManifest = path.join(cur, 'app', 'src', 'main', 'AndroidManifest.xml');
        const gradleRes = path.join(cur, 'app', 'src', 'main', 'res');
        const gradleSrc = path.join(cur, 'app', 'src', 'main', 'java');
        if (fs.existsSync(gradleManifest) && fs.existsSync(gradleRes)) {
            return buildProjectInfo(cur, 'gradle', gradleManifest, gradleRes, gradleSrc, path.join(cur, 'app', 'build'));
        }

        const parent = path.dirname(cur);
        if (!parent || parent === cur) break;
        cur = parent;
    }
    return null;
}

function buildProjectInfo(rootDir, kind, manifestPath, resDir, srcDir, buildDir) {
    const manifestText = fs.readFileSync(manifestPath, 'utf8');
    const parsed = parseManifest(manifestText);
    const stringsPath = path.join(resDir, 'values', 'strings.xml');
    const strings = fs.existsSync(stringsPath) ? parseStringsXml(fs.readFileSync(stringsPath, 'utf8')) : {};

    let meta = {};
    const metaPath = path.join(rootDir, 'android-project.json');
    if (fs.existsSync(metaPath)) {
        try { meta = JSON.parse(fs.readFileSync(metaPath, 'utf8')); } catch (_) {}
    }

    const packageName = meta.packageName || (kind === 'gradle' ? (detectGradleAppId(rootDir) || parsed.packageName) : parsed.packageName);
    let appName = meta.appName || parsed.rawLabel;
    if (appName && appName.startsWith('@string/')) {
        const key = appName.slice('@string/'.length);
        if (strings[key]) appName = strings[key];
    }

    const layoutDir = path.join(resDir, 'layout');
    const layouts = fs.existsSync(layoutDir)
        ? fs.readdirSync(layoutDir)
            .filter(f => f.endsWith('.xml'))
            .map(f => ({ name: f.replace(/\.xml$/, ''), fileName: f, fullPath: path.join(layoutDir, f) }))
        : [];

    const javaFiles = walkFiles(srcDir, '.java');
    const apkPath = kind === 'gradle'
        ? path.join(buildDir, 'outputs', 'apk', 'debug', 'app-debug.apk')
        : path.join(buildDir, 'app-debug.apk');

    const sdk = sdkLevels(manifestText);
    const gradle = kind === 'gradle' ? gradleLibraries(rootDir) : null;
    const names = (v) => (Array.isArray(v) ? v.filter(n => typeof n === 'string' && n.trim()).map(n => n.trim()) : []);

    return {
        rootDir,
        kind,
        manifestPath,
        resDir,
        srcDir,
        buildDir,
        packageName,
        appName: appName || path.basename(rootDir),
        minSdk: sdk.min || Number(meta.minSdk) || 24,
        targetSdk: sdk.target || Number(meta.targetSdk) || 35,
        dependencies: gradle ? gradle.dependencies : names(meta.dependencies),
        annotationProcessors: gradle ? gradle.annotationProcessors : names(meta.annotationProcessors),
        launcherActivity: meta.launcherActivity || parsed.launcherActivity || `${packageName}.MainActivity`,
        activities: parsed.activities,
        layouts,
        strings,
        javaFiles,
        apkPath,
        hasApk: fs.existsSync(apkPath)
    };
}

function toSnakeCase(name) {
    return String(name || 'screen')
        .replace(/Activity$/i, '')
        .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
        .replace(/[^A-Za-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .toLowerCase() || 'screen';
}

function scaffoldProject(targetDir, opts = {}) {
    const appName = (opts.appName || 'MyAndroidApp').trim();
    const packageName = (opts.packageName || 'com.example.myandroidapp').trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
    const template = opts.template || 'native-empty';
    const minSdk = Number(opts.minSdk) || 24;
    const targetSdk = Number(opts.targetSdk) || 35;

    const pkgRel = packageName.split('.').join(path.sep);
    const srcPkgDir = path.join(targetDir, 'src', pkgRel);
    const layoutDir = path.join(targetDir, 'res', 'layout');
    const valuesDir = path.join(targetDir, 'res', 'values');
    const drawableDir = path.join(targetDir, 'res', 'drawable');

    fs.mkdirSync(srcPkgDir, { recursive: true });
    fs.mkdirSync(layoutDir, { recursive: true });
    fs.mkdirSync(valuesDir, { recursive: true });
    fs.mkdirSync(drawableDir, { recursive: true });

    // Vector launcher icon (compiles cleanly with aapt2, API 24+)
    const icLauncher = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#0E6042"
        android:pathData="M24,6h60c9.94,0 18,8.06 18,18v60c0,9.94 -8.06,18 -18,18H24c-9.94,0 -18,-8.06 -18,-18V24C6,14.06 14.06,6 24,6z" />
    <path
        android:fillColor="#2BD987"
        android:pathData="M34,68V40l20,16 20,-16v28h-8V54l-12,10 -12,-10v14z" />
</vector>
`;
    fs.writeFileSync(path.join(drawableDir, 'ic_launcher.xml'), icLauncher, 'utf8');

    const stringsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">${appName}</string>
    <string name="welcome_text">VS Code ile geliştirilen Android uygulaması hazır!</string>
</resources>
`;
    fs.writeFileSync(path.join(valuesDir, 'strings.xml'), stringsXml, 'utf8');

    const colorsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="colorPrimary">#0E6042</color>
    <color name="colorPrimaryDark">#0A4C34</color>
    <color name="colorAccent">#2BD987</color>
</resources>
`;
    fs.writeFileSync(path.join(valuesDir, 'colors.xml'), colorsXml, 'utf8');

    const stylesXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="@android:style/Theme.Material.Light.DarkActionBar">
        <item name="android:colorPrimary">@color/colorPrimary</item>
        <item name="android:colorPrimaryDark">@color/colorPrimaryDark</item>
        <item name="android:colorAccent">@color/colorAccent</item>
    </style>
</resources>
`;
    fs.writeFileSync(path.join(valuesDir, 'styles.xml'), stylesXml, 'utf8');

    let extraManifestActivities = '';

    if (template === 'native-multiscreen') {
        extraManifestActivities = `
        <activity
            android:name=".DetailActivity"
            android:exported="false" />`;

        fs.writeFileSync(path.join(layoutDir, 'activity_main.xml'), `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="20dp">

    <TextView
        android:id="@+id/textView_Baslik"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="@string/welcome_text"
        android:textSize="18sp"
        android:textStyle="bold"
        android:layout_marginBottom="16dp" />

    <EditText
        android:id="@+id/editText_Ad"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:hint="Adini yaz"
        android:text="Ali"
        android:layout_marginBottom="12dp" />

    <Button
        android:id="@+id/button_Ileri"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Detay Ekranina Git"
        android:onClick="detayaGit"
        android:layout_marginBottom="12dp" />

</LinearLayout>
`, 'utf8');

        fs.writeFileSync(path.join(layoutDir, 'activity_detail.xml'), `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="20dp">

    <TextView
        android:id="@+id/textView_Detay"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Gelen veri burada gorunur"
        android:textSize="18sp"
        android:layout_marginBottom="16dp" />

    <Button
        android:id="@+id/button_Geri"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Geri Dön"
        android:onClick="geriDon" />

</LinearLayout>
`, 'utf8');

        fs.writeFileSync(path.join(srcPkgDir, 'MainActivity.java'), `package ${packageName};

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.EditText;
import android.widget.Toast;

public class MainActivity extends Activity {
    private EditText editText_Ad;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        editText_Ad = findViewById(R.id.editText_Ad);
    }

    public void detayaGit(View view) {
        String ad = editText_Ad.getText().toString().trim();
        if (ad.isEmpty()) {
            Toast.makeText(this, "Lutfen bir ad gir!", Toast.LENGTH_SHORT).show();
            return;
        }
        Intent intent = new Intent(this, DetailActivity.class);
        intent.putExtra("kullanici_adi", ad);
        startActivity(intent);
    }
}
`, 'utf8');

        fs.writeFileSync(path.join(srcPkgDir, 'DetailActivity.java'), `package ${packageName};

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.widget.TextView;
import android.widget.Toast;

public class DetailActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_detail);
        setTitle("Detay Ekrani");

        String ad = getIntent().getStringExtra("kullanici_adi");
        if (ad == null || ad.isEmpty()) ad = "Misafir";

        TextView tv = findViewById(R.id.textView_Detay);
        tv.setText("Hos geldin, " + ad + "!");
        Toast.makeText(this, "Veri alindi: " + ad, Toast.LENGTH_SHORT).show();
    }

    public void geriDon(View view) {
        finish();
    }
}
`, 'utf8');
    } else if (template === 'native-notes') {
        fs.writeFileSync(path.join(layoutDir, 'activity_main.xml'), `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="20dp">

    <EditText
        android:id="@+id/editText_Not"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:hint="Yeni gorev veya not yaz"
        android:text="Android Studio olmadan ilk APK"
        android:layout_marginBottom="10dp" />

    <Button
        android:id="@+id/button_Ekle"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Listeye Ekle"
        android:onClick="notEkle"
        android:layout_marginBottom="12dp" />

    <TextView
        android:id="@+id/textView_Durum"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Kayitli notlar:"
        android:layout_marginBottom="8dp" />

    <ListView
        android:id="@+id/listView_Notlar"
        android:layout_width="match_parent"
        android:layout_height="260dp" />

</LinearLayout>
`, 'utf8');

        fs.writeFileSync(path.join(srcPkgDir, 'MainActivity.java'), `package ${packageName};

import android.app.Activity;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.View;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.EditText;
import android.widget.ListView;
import android.widget.TextView;
import android.widget.Toast;
import java.util.ArrayList;

public class MainActivity extends Activity {
    private EditText editText_Not;
    private TextView textView_Durum;
    private ListView listView_Notlar;
    private ArrayList<String> notlar;
    private ArrayAdapter<String> adapter;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        editText_Not = findViewById(R.id.editText_Not);
        textView_Durum = findViewById(R.id.textView_Durum);
        listView_Notlar = findViewById(R.id.listView_Notlar);

        notlar = new ArrayList<>();
        SharedPreferences prefs = getSharedPreferences("not_defteri", MODE_PRIVATE);
        String kayitli = prefs.getString("son_not", "");
        notlar.add("1. VS Code eklentisi kuruldu");
        notlar.add("2. Yerel APK derleyici hazır");
        if (!kayitli.isEmpty()) notlar.add(kayitli);

        adapter = new ArrayAdapter<>(this, android.R.layout.simple_list_item_1, notlar);
        listView_Notlar.setAdapter(adapter);

        listView_Notlar.setOnItemClickListener(new AdapterView.OnItemClickListener() {
            @Override
            public void onItemClick(AdapterView<?> parent, View view, int position, long id) {
                String secilen = notlar.get(position);
                Toast.makeText(MainActivity.this, "Secilen: " + secilen, Toast.LENGTH_SHORT).show();
            }
        });
        guncelleDurum();
    }

    public void notEkle(View view) {
        String metin = editText_Not.getText().toString().trim();
        if (metin.isEmpty()) {
            Toast.makeText(this, "Bos not eklenemez", Toast.LENGTH_SHORT).show();
            return;
        }
        notlar.add(metin);
        adapter.notifyDataSetChanged();
        getSharedPreferences("not_defteri", MODE_PRIVATE).edit().putString("son_not", metin).apply();
        editText_Not.setText("");
        guncelleDurum();
        Toast.makeText(this, "Not eklendi: " + metin, Toast.LENGTH_SHORT).show();
    }

    private void guncelleDurum() {
        textView_Durum.setText("Toplam " + notlar.size() + " not");
    }
}
`, 'utf8');
    } else {
        // Default: native-empty (clean interactive starter)
        fs.writeFileSync(path.join(layoutDir, 'activity_main.xml'), `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="20dp">

    <TextView
        android:id="@+id/textView_Baslik"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="@string/welcome_text"
        android:textSize="18sp"
        android:textStyle="bold"
        android:layout_marginBottom="16dp" />

    <EditText
        android:id="@+id/editText_Mesaj"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:hint="Bir mesaj yaz..."
        android:text="Merhaba Android!"
        android:layout_marginBottom="12dp" />

    <Button
        android:id="@+id/button_Goster"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Mesaji Goster"
        android:onClick="mesajGoster"
        android:layout_marginBottom="12dp" />

    <TextView
        android:id="@+id/textView_Sonuc"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Sonuc burada gorunur"
        android:textSize="15sp" />

</LinearLayout>
`, 'utf8');

        fs.writeFileSync(path.join(srcPkgDir, 'MainActivity.java'), `package ${packageName};

import android.app.Activity;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.widget.EditText;
import android.widget.TextView;
import android.widget.Toast;

public class MainActivity extends Activity {
    private EditText editText_Mesaj;
    private TextView textView_Sonuc;
    private int sayac = 0;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        editText_Mesaj = findViewById(R.id.editText_Mesaj);
        textView_Sonuc = findViewById(R.id.textView_Sonuc);
    }

    public void mesajGoster(View view) {
        sayac++;
        String metin = editText_Mesaj.getText().toString().trim();
        if (metin.isEmpty()) metin = "Merhaba!";
        String cikti = "#" + sayac + " -> " + metin;
        textView_Sonuc.setText(cikti);
        Log.i("MainActivity", cikti);
        Toast.makeText(this, cikti, Toast.LENGTH_SHORT).show();
    }
}
`, 'utf8');
    }

    const manifestXml = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="${packageName}"
    android:versionCode="1"
    android:versionName="1.0">

    <uses-sdk android:minSdkVersion="${minSdk}" android:targetSdkVersion="${targetSdk}" />

    <application
        android:allowBackup="true"
        android:icon="@drawable/ic_launcher"
        android:label="@string/app_name"
        android:theme="@style/AppTheme">

        <activity
            android:name=".MainActivity"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>${extraManifestActivities}

    </application>
</manifest>
`;
    fs.writeFileSync(path.join(targetDir, 'AndroidManifest.xml'), manifestXml, 'utf8');

    fs.writeFileSync(path.join(targetDir, 'android-project.json'), JSON.stringify({
        appName,
        packageName,
        minSdk,
        targetSdk,
        launcherActivity: `${packageName}.MainActivity`,
        template
    }, null, 2) + '\n', 'utf8');

    fs.writeFileSync(path.join(targetDir, '.gitignore'), 'build/\n.mobil-lab/\n*.apk\n', 'utf8');

    return detectAndroidProject(targetDir);
}

function addActivityToProject(project, rawName) {
    let className = String(rawName || 'SecondActivity').replace(/[^A-Za-z0-9_]/g, '');
    if (!className) className = 'SecondActivity';
    className = className.charAt(0).toUpperCase() + className.slice(1);
    if (!className.endsWith('Activity')) className += 'Activity';

    const layoutName = 'activity_' + toSnakeCase(className);
    const pkgRel = project.packageName.split('.').join(path.sep);
    const javaDir = path.join(project.srcDir, pkgRel);
    const layoutDir = path.join(project.resDir, 'layout');
    fs.mkdirSync(javaDir, { recursive: true });
    fs.mkdirSync(layoutDir, { recursive: true });

    const javaPath = path.join(javaDir, `${className}.java`);
    const layoutPath = path.join(layoutDir, `${layoutName}.xml`);

    if (!fs.existsSync(layoutPath)) {
        fs.writeFileSync(layoutPath, `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="20dp">

    <TextView
        android:id="@+id/textView_${className}"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="${className} hazır"
        android:textSize="18sp"
        android:layout_marginBottom="14dp" />

    <Button
        android:id="@+id/button_Kapat"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Geri Dön"
        android:onClick="geriDon" />

</LinearLayout>
`, 'utf8');
    }

    if (!fs.existsSync(javaPath)) {
        fs.writeFileSync(javaPath, `package ${project.packageName};

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.widget.Toast;

public class ${className} extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.${layoutName});
        setTitle("${className}");
    }

    public void geriDon(View view) {
        Toast.makeText(this, "${className} kapaniyor", Toast.LENGTH_SHORT).show();
        finish();
    }
}
`, 'utf8');
    }

    // Register in AndroidManifest.xml if not already present
    const manifest = fs.readFileSync(project.manifestPath, 'utf8');
    if (!manifest.includes(`".${className}"`) && !manifest.includes(`${project.packageName}.${className}`)) {
        const entry = `\n        <activity\n            android:name=".${className}"\n            android:exported="false" />\n`;
        const idx = manifest.lastIndexOf('</application>');
        if (idx !== -1) {
            const updated = manifest.slice(0, idx) + entry + manifest.slice(idx);
            fs.writeFileSync(project.manifestPath, updated, 'utf8');
        }
    }

    return { className, layoutName, javaPath, layoutPath };
}

function addLayoutToProject(project, rawName) {
    const clean = String(rawName || 'activity_extra').toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const layoutDir = path.join(project.resDir, 'layout');
    fs.mkdirSync(layoutDir, { recursive: true });
    const fullPath = path.join(layoutDir, `${clean}.xml`);
    if (!fs.existsSync(fullPath)) {
        fs.writeFileSync(fullPath, `<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="20dp">

    <TextView
        android:id="@+id/textView_Baslik"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="${clean}"
        android:textSize="18sp" />

</LinearLayout>
`, 'utf8');
    }
    return { name: clean, fullPath };
}

function addJavaClassToProject(project, rawName) {
    let className = String(rawName || 'Helper').replace(/[^A-Za-z0-9_]/g, '');
    if (!className) className = 'Helper';
    className = className.charAt(0).toUpperCase() + className.slice(1);
    const pkgRel = project.packageName.split('.').join(path.sep);
    const javaDir = path.join(project.srcDir, pkgRel);
    fs.mkdirSync(javaDir, { recursive: true });
    const fullPath = path.join(javaDir, `${className}.java`);
    if (!fs.existsSync(fullPath)) {
        fs.writeFileSync(fullPath, `package ${project.packageName};

public class ${className} {
    public ${className}() {
    }
}
`, 'utf8');
    }
    return { className, fullPath };
}

module.exports = {
    detectAndroidProject,
    scaffoldProject,
    addActivityToProject,
    addLayoutToProject,
    addJavaClassToProject,
    walkFiles
};
