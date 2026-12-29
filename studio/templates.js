'use strict';
const fs = require('fs');
const path = require('path');
const { asciiPath } = require('./asciiPath');

const NS = 'xmlns:android="http://schemas.android.com/apk/res/android"';
const HEAD = '<?xml version="1.0" encoding="utf-8"?>\n';
const JAVA_KEYWORDS = new Set(('abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null').split(' '));

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, "\\'").replace(/"/g, '\\"');

function slug(name) {
    const map = { ğ: 'g', ü: 'u', ş: 's', ı: 'i', ö: 'o', ç: 'c' };
    return String(name).toLocaleLowerCase('tr').replace(/[ğüşıöç]/g, c => map[c]).normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'proje';
}

function shimSources(dir = path.join(asciiPath(__dirname), 'shim')) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
        const full = path.join(dir, e.name);
        return e.isDirectory() ? shimSources(full) : (e.name.endsWith('.java') ? [full] : []);
    });
}

const list = () => [
    { id: 'empty', tr: ['Boş Activity', 'Bir metin kutusu, bir düğme ve çalışan ilk kodun'], en: ['Empty Activity', 'A text field, a button and your first working code'] },
    { id: 'login', tr: ['Giriş Ekranı', 'Kullanıcı adı ve şifre kontrolü, ikinci ekrana geçiş'], en: ['Login Screen', 'Username and password check, opens a second screen'] },
    { id: 'calculator', tr: ['Hesap Makinesi', 'İç içe LinearLayout ve ağırlıklı düğme ızgarası'], en: ['Calculator', 'Nested LinearLayouts with a weighted button grid'] },
    { id: 'timer', tr: ['Kronometre', 'Handler ile saniyede bir güncellenen ekran'], en: ['Stopwatch', 'A screen updated every second with a Handler'] },
    { id: 'multiscreen', tr: ['İki Ekran', 'Intent ile veri gönderme ve geri dönme'], en: ['Two Screens', 'Pass data with an Intent and return'] },
    { id: 'notes', tr: ['Not Defteri', 'ListView ve SharedPreferences ile kalıcı kayıt'], en: ['Notes', 'ListView with SharedPreferences storage'] }
];

const button = (id, text, onClick, extra = '') => `<Button
            android:id="@+id/${id}"
            android:layout_width="0dp"
            android:layout_height="match_parent"
            android:layout_weight="1"
            android:onClick="${onClick}"
            android:text="${text}"
            android:textSize="22sp"${extra} />`;

const CALC_ROWS = [['7', '8', '9', '÷'], ['4', '5', '6', '×'], ['1', '2', '3', '−'], ['C', '0', '=', '+']];
const CALC_IDS = { '÷': 'bol', '×': 'carp', '−': 'cikar', '+': 'topla', '=': 'esittir', C: 'temizle' };
const calcLayout = () => `${HEAD}<LinearLayout ${NS}
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="12dp">

    <TextView
        android:id="@+id/textView_Ekran"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1.4"
        android:gravity="end|bottom"
        android:padding="16dp"
        android:text="0"
        android:textColor="@color/colorPrimaryDark"
        android:textSize="48sp" />
${CALC_ROWS.map(row => `
    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:orientation="horizontal">

        ${row.map(k => button('button_' + (CALC_IDS[k] || k), k, /\d/.test(k) ? 'rakamBas' : (k === 'C' ? 'temizle' : (k === '=' ? 'hesapla' : 'islemSec')))).join('\n\n        ')}

    </LinearLayout>
`).join('')}
</LinearLayout>
`;
const calcJava = (pkg) => `package ${pkg};

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.widget.Button;
import android.widget.TextView;
import android.widget.Toast;

public class MainActivity extends Activity {
    private TextView textView_Ekran;
    private double ilkSayi = 0;
    private String islem = "";
    private boolean yeniSayi = true;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        textView_Ekran = findViewById(R.id.textView_Ekran);
    }

    public void rakamBas(View view) {
        String rakam = ((Button) view).getText().toString();
        String ekran = textView_Ekran.getText().toString();
        if (yeniSayi || ekran.equals("0")) {
            textView_Ekran.setText(rakam);
            yeniSayi = false;
        } else {
            textView_Ekran.setText(ekran + rakam);
        }
    }

    public void islemSec(View view) {
        ilkSayi = Double.parseDouble(textView_Ekran.getText().toString());
        islem = ((Button) view).getText().toString();
        yeniSayi = true;
    }

    public void hesapla(View view) {
        double ikinciSayi = Double.parseDouble(textView_Ekran.getText().toString());
        double sonuc;
        switch (islem) {
            case "+":
                sonuc = ilkSayi + ikinciSayi;
                break;
            case "−":
                sonuc = ilkSayi - ikinciSayi;
                break;
            case "×":
                sonuc = ilkSayi * ikinciSayi;
                break;
            case "÷":
                if (ikinciSayi == 0) {
                    Toast.makeText(this, "Sıfıra bölünemez", Toast.LENGTH_SHORT).show();
                    return;
                }
                sonuc = ilkSayi / ikinciSayi;
                break;
            default:
                return;
        }
        textView_Ekran.setText(yaz(sonuc));
        yeniSayi = true;
    }

    public void temizle(View view) {
        textView_Ekran.setText("0");
        ilkSayi = 0;
        islem = "";
        yeniSayi = true;
    }

    private String yaz(double sayi) {
        if (sayi == (long) sayi) return String.valueOf((long) sayi);
        return String.valueOf(sayi);
    }
}
`;

const loginLayout = `${HEAD}<LinearLayout ${NS}
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:gravity="center_vertical"
    android:orientation="vertical"
    android:padding="24dp">

    <TextView
        android:id="@+id/textView_Baslik"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginBottom="24dp"
        android:text="@string/app_name"
        android:textColor="@color/colorPrimary"
        android:textSize="28sp"
        android:textStyle="bold" />

    <EditText
        android:id="@+id/editText_Kullanici"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginBottom="12dp"
        android:hint="Kullanıcı adı"
        android:inputType="text" />

    <EditText
        android:id="@+id/editText_Sifre"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginBottom="12dp"
        android:hint="Şifre"
        android:inputType="textPassword" />

    <CheckBox
        android:id="@+id/checkBox_Hatirla"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginBottom="16dp"
        android:text="Beni hatırla" />

    <Button
        android:id="@+id/button_Giris"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:onClick="girisYap"
        android:text="Giriş Yap" />

</LinearLayout>
`;
const loginHomeLayout = `${HEAD}<LinearLayout ${NS}
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:gravity="center"
    android:orientation="vertical"
    android:padding="24dp">

    <TextView
        android:id="@+id/textView_Hosgeldin"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginBottom="24dp"
        android:text="Hoş geldin"
        android:textSize="24sp" />

    <Button
        android:id="@+id/button_Cikis"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:onClick="cikisYap"
        android:text="Çıkış Yap" />

</LinearLayout>
`;
const loginJava = (pkg) => `package ${pkg};

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.View;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.Toast;

public class MainActivity extends Activity {
    private EditText editText_Kullanici;
    private EditText editText_Sifre;
    private CheckBox checkBox_Hatirla;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        editText_Kullanici = findViewById(R.id.editText_Kullanici);
        editText_Sifre = findViewById(R.id.editText_Sifre);
        checkBox_Hatirla = findViewById(R.id.checkBox_Hatirla);

        SharedPreferences ayarlar = getSharedPreferences("giris", MODE_PRIVATE);
        editText_Kullanici.setText(ayarlar.getString("kullanici", ""));
    }

    // Deneme bilgileri: admin / 1234
    public void girisYap(View view) {
        String kullanici = editText_Kullanici.getText().toString().trim();
        String sifre = editText_Sifre.getText().toString();

        if (kullanici.isEmpty() || sifre.isEmpty()) {
            Toast.makeText(this, "Boş alan bırakma", Toast.LENGTH_SHORT).show();
            return;
        }
        if (!kullanici.equals("admin") || !sifre.equals("1234")) {
            Toast.makeText(this, "Kullanıcı adı veya şifre hatalı", Toast.LENGTH_SHORT).show();
            return;
        }

        SharedPreferences.Editor kayit = getSharedPreferences("giris", MODE_PRIVATE).edit();
        kayit.putString("kullanici", checkBox_Hatirla.isChecked() ? kullanici : "");
        kayit.apply();

        Intent intent = new Intent(this, HomeActivity.class);
        intent.putExtra("kullanici", kullanici);
        startActivity(intent);
    }
}
`;
const loginHomeJava = (pkg) => `package ${pkg};

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.widget.TextView;

public class HomeActivity extends Activity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_home);
        TextView textView_Hosgeldin = findViewById(R.id.textView_Hosgeldin);
        textView_Hosgeldin.setText("Hoş geldin, " + getIntent().getStringExtra("kullanici") + "!");
    }

    public void cikisYap(View view) {
        finish();
    }
}
`;

const timerLayout = `${HEAD}<LinearLayout ${NS}
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:gravity="center"
    android:orientation="vertical"
    android:padding="24dp">

    <TextView
        android:id="@+id/textView_Sure"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginBottom="32dp"
        android:text="00:00"
        android:textSize="64sp" />

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="horizontal">

        <Button
            android:id="@+id/button_Baslat"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_marginEnd="8dp"
            android:layout_weight="1"
            android:onClick="baslatDurdur"
            android:text="Başlat" />

        <Button
            android:id="@+id/button_Sifirla"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:onClick="sifirla"
            android:text="Sıfırla" />

    </LinearLayout>

</LinearLayout>
`;
const timerJava = (pkg) => `package ${pkg};

import android.app.Activity;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.widget.Button;
import android.widget.TextView;

public class MainActivity extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private TextView textView_Sure;
    private Button button_Baslat;
    private int saniye = 0;
    private boolean calisiyor = false;

    private final Runnable sayac = new Runnable() {
        @Override
        public void run() {
            saniye++;
            ekraniGuncelle();
            handler.postDelayed(this, 1000);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        textView_Sure = findViewById(R.id.textView_Sure);
        button_Baslat = findViewById(R.id.button_Baslat);
    }

    public void baslatDurdur(View view) {
        if (calisiyor) {
            handler.removeCallbacks(sayac);
            button_Baslat.setText("Başlat");
        } else {
            handler.postDelayed(sayac, 1000);
            button_Baslat.setText("Durdur");
        }
        calisiyor = !calisiyor;
    }

    public void sifirla(View view) {
        saniye = 0;
        ekraniGuncelle();
    }

    private void ekraniGuncelle() {
        textView_Sure.setText(String.format("%02d:%02d", saniye / 60, saniye % 60));
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        handler.removeCallbacks(sayac);
    }
}
`;

function create(dir, template, opts, { pm, generateLayoutXml, example }) {
    const base = { multiscreen: 'native-multiscreen', notes: 'native-notes' }[template] || 'native-empty';
    pm.scaffoldProject(dir, { ...opts, template: base });
    const src = path.join(dir, 'src', ...opts.packageName.split('.'));
    const layout = (n) => path.join(dir, 'res', 'layout', n + '.xml');
    const put = (f, t) => fs.writeFileSync(f, t, 'utf8');
    put(path.join(dir, 'res', 'values', 'strings.xml'), `${HEAD}<resources>
    <string name="app_name">${esc(opts.appName)}</string>
    <string name="welcome_text">Merhaba Android!</string>
</resources>
`);
    if (template === 'calculator') {
        put(layout('activity_main'), calcLayout());
        put(path.join(src, 'MainActivity.java'), calcJava(opts.packageName));
    } else if (template === 'timer') {
        put(layout('activity_main'), timerLayout);
        put(path.join(src, 'MainActivity.java'), timerJava(opts.packageName));
    } else if (template === 'login') {
        pm.addActivityToProject(pm.detectAndroidProject(dir), 'HomeActivity');
        put(layout('activity_main'), loginLayout);
        put(layout('activity_home'), loginHomeLayout);
        put(path.join(src, 'MainActivity.java'), loginJava(opts.packageName));
        put(path.join(src, 'HomeActivity.java'), loginHomeJava(opts.packageName));
    } else if (template === 'example' && example) {
        importExample({ dir, src, layout, put, opts, example, generateLayoutXml });
    }
}

/** Turns one of the lesson examples into a complete project. */
function importExample({ dir, src, layout, put, opts, example, generateLayoutXml }) {
    put(layout('activity_main'), generateLayoutXml(example.widgets || []));
    let code = example.code.replace(/^\s*package\s+[\w.]+\s*;\s*/m, '');
    let className = 'MainActivity';
    if (/\bclass\s+\w+/.test(code)) {
        const m = /\bpublic\s+class\s+(\w+)/.exec(code) || /\bclass\s+(\w+)/.exec(code);
        className = m[1];
    } else {
        const ws = example.widgets || [];
        const body = code.trimEnd().split('\n').map(l => (l.trim() ? '        ' + l : '')).join('\n');
        // The lesson page runs a bare snippet from its button; the project needs that method for real.
        const click = (ws.find(w => w.onClick) || {}).onClick;
        code = `import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.util.Log;
import android.view.View;
import android.widget.*;
import java.util.*;

public class MainActivity extends Activity {
${ws.map(w => `    private ${w.type} ${w.id};`).join('\n')}

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
${ws.map(w => `        ${w.id} = findViewById(R.id.${w.id});`).join('\n')}${click ? `
    }

    public void ${click}(View view) {` : '\n'}
${body}
    }
}
`;
    }
    if (className !== 'MainActivity') {
        fs.unlinkSync(path.join(src, 'MainActivity.java'));
        for (const f of ['AndroidManifest.xml', 'android-project.json']) {
            const p = path.join(dir, f);
            put(p, fs.readFileSync(p, 'utf8').replace(/\.MainActivity"/g, `.${className}"`));
        }
    }
    put(path.join(src, className + '.java'), `package ${opts.packageName};\n\n${code.trimStart()}`);
}

const RES_NAME = /^[a-z][a-z0-9_]*$/;
const RES = {
    layout: ['layout', (n, o) => `${HEAD}<${o.root || 'LinearLayout'} ${NS}
    android:layout_width="match_parent"
    android:layout_height="match_parent"${(o.root || 'LinearLayout') === 'LinearLayout' ? '\n    android:orientation="vertical"' : ''}
    android:padding="16dp">

</${o.root || 'LinearLayout'}>
`],
    values: ['values', () => `${HEAD}<resources>\n\n</resources>\n`],
    menu: ['menu', () => `${HEAD}<menu ${NS}>\n\n    <item\n        android:id="@+id/menu_ayarlar"\n        android:title="Ayarlar" />\n\n</menu>\n`],
    shape: ['drawable', () => `${HEAD}<shape ${NS}\n    android:shape="rectangle">\n\n    <solid android:color="#2BD987" />\n\n    <corners android:radius="16dp" />\n\n</shape>\n`],
    selector: ['drawable', () => `${HEAD}<selector ${NS}>\n\n    <item\n        android:drawable="@color/colorPrimaryDark"\n        android:state_pressed="true" />\n\n    <item android:drawable="@color/colorPrimary" />\n\n</selector>\n`],
    vector: ['drawable', () => `${HEAD}<vector ${NS}\n    android:width="24dp"\n    android:height="24dp"\n    android:viewportWidth="24"\n    android:viewportHeight="24">\n\n    <path\n        android:fillColor="#FF0E6042"\n        android:pathData="M12,2L2,7l10,5l10,-5zM2,17l10,5l10,-5M2,12l10,5l10,-5" />\n\n</vector>\n`]
};
const JAVA = {
    class: (pkg, n) => `package ${pkg};\n\npublic class ${n} {\n\n    public ${n}() {\n    }\n}\n`,
    interface: (pkg, n) => `package ${pkg};\n\npublic interface ${n} {\n}\n`,
    enum: (pkg, n) => `package ${pkg};\n\npublic enum ${n} {\n}\n`,
    adapter: (pkg, n) => `package ${pkg};

import android.content.Context;
import android.view.View;
import android.view.ViewGroup;
import android.widget.BaseAdapter;
import android.widget.TextView;
import java.util.List;

public class ${n} extends BaseAdapter {
    private final Context context;
    private final List<String> liste;

    public ${n}(Context context, List<String> liste) {
        this.context = context;
        this.liste = liste;
    }

    @Override
    public int getCount() {
        return liste.size();
    }

    @Override
    public Object getItem(int position) {
        return liste.get(position);
    }

    @Override
    public long getItemId(int position) {
        return position;
    }

    @Override
    public View getView(int position, View convertView, ViewGroup parent) {
        TextView satir = convertView instanceof TextView ? (TextView) convertView : new TextView(context);
        satir.setText(liste.get(position));
        satir.setTextSize(18);
        satir.setPadding(24, 24, 24, 24);
        return satir;
    }
}
`
};

function newItem(project, kind, rawName, { pm, folder = '' }) {
    const name = rawName.trim().replace(/\.(java|xml)$/i, '');
    if (kind === 'activity' || JAVA[kind]) {
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || JAVA_KEYWORDS.has(name)) return { error: 'bad-class-name' };
        const cls = name[0].toUpperCase() + name.slice(1);
        const srcRel = path.relative(project.rootDir, project.srcDir).split(path.sep).join('/');
        let pkg = project.packageName;
        if (folder && folder.startsWith(srcRel + '/')) {
            const sub = folder.slice(srcRel.length + 1).split('/').join('.');
            if (/^[a-z_][\w]*(\.[a-z_][\w]*)*$/i.test(sub)) pkg = sub;
        }
        if (kind === 'activity') {
            const full = cls.endsWith('Activity') ? cls : cls + 'Activity';
            if (fs.existsSync(path.join(project.srcDir, ...project.packageName.split('.'), full + '.java'))) return { error: 'exists', path: full + '.java' };
            const r = pm.addActivityToProject(project, full);
            return { files: [r.layoutPath, r.javaPath] };
        }
        const file = path.join(project.srcDir, ...pkg.split('.'), cls + '.java');
        if (fs.existsSync(file)) return { error: 'exists', path: cls + '.java' };
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, JAVA[kind](pkg, cls), 'utf8');
        return { files: [file] };
    }
    const [resKind, root] = kind.split(':');
    if (!RES[resKind]) return { error: 'bad-kind' };
    if (!RES_NAME.test(name) || JAVA_KEYWORDS.has(name)) return { error: 'bad-resource-name' };
    if (root && !/^[A-Za-z.]+$/.test(root)) return { error: 'bad-kind' };
    const file = path.join(project.resDir, RES[resKind][0], name + '.xml');
    if (fs.existsSync(file)) return { error: 'exists', path: name + '.xml' };
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, RES[resKind][1](name, { root }), 'utf8');
    return { files: [file] };
}

module.exports = { list, create, newItem, slug, shimSources, isJavaKeyword: (w) => JAVA_KEYWORDS.has(w) };
