'use strict';
const fs = require('fs');
const path = require('path');
const { asciiPath } = require('./asciiPath');
const { toEnglish } = require('./english');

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
    { id: 'material', tr: ['Material Ekran', 'AppCompat, ConstraintLayout ve RecyclerView: Android Studio’nun başlangıç düzeni'], en: ['Material Activity', 'AppCompat, ConstraintLayout and RecyclerView, the way Android Studio starts'] },
    { id: 'sections', tr: ['Alt Menülü Uygulama', 'Fragment, alt menü, ViewModel ve LiveData ile iki bölüm'], en: ['Bottom Menu App', 'Two sections with fragments, a bottom menu, ViewModel and LiveData'] },
    { id: 'login', tr: ['Giriş Ekranı', 'Kullanıcı adı ve şifre kontrolü, ikinci ekrana geçiş'], en: ['Login Screen', 'Username and password check, opens a second screen'] },
    { id: 'calculator', tr: ['Hesap Makinesi', 'İç içe LinearLayout ve ağırlıklı düğme ızgarası'], en: ['Calculator', 'Nested LinearLayouts with a weighted button grid'] },
    { id: 'timer', tr: ['Kronometre', 'Handler ile saniyede bir güncellenen ekran'], en: ['Stopwatch', 'A screen updated every second with a Handler'] },
    { id: 'multiscreen', tr: ['İki Ekran', 'Intent ile veri gönderme ve geri dönme'], en: ['Two Screens', 'Pass data with an Intent and return'] },
    { id: 'notes', tr: ['Not Defteri', 'ListView ve SharedPreferences ile kalıcı kayıt'], en: ['Notes', 'ListView with SharedPreferences storage'] },
    { id: 'database', tr: ['Öğrenci Kayıt', 'SQLite veritabanında ekleme, listeleme, güncelleme ve silme'], en: ['Student Records', 'Add, list, update and delete rows in a SQLite database'] }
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

const databaseLayout = `${HEAD}<LinearLayout ${NS}
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="16dp">

    <EditText
        android:id="@+id/editText_Ad"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:hint="Öğrenci adı"
        android:inputType="textCapWords" />

    <EditText
        android:id="@+id/editText_Puan"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:hint="Not (0-100)"
        android:inputType="number" />

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="horizontal">

        <Button
            android:id="@+id/button_Kaydet"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:onClick="kaydet"
            android:text="Ekle" />

        <Button
            android:id="@+id/button_Vazgec"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:onClick="vazgec"
            android:text="Vazgeç"
            android:visibility="gone" />
    </LinearLayout>

    <TextView
        android:id="@+id/textView_Durum"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:paddingTop="8dp"
        android:paddingBottom="8dp"
        android:textColor="#5F6B7A" />

    <ListView
        android:id="@+id/listView_Ogrenciler"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1" />
</LinearLayout>
`;
const databaseModel = (pkg) => `package ${pkg};

public class Ogrenci {
    public final long id;
    public final String ad;
    public final int puan;

    public Ogrenci(long id, String ad, int puan) {
        this.id = id;
        this.ad = ad;
        this.puan = puan;
    }

    /** ArrayAdapter listede bu metni gösterir. */
    @Override
    public String toString() {
        return ad + "  -  " + puan;
    }
}
`;
const databaseHelper = (pkg) => `package ${pkg};

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import java.util.ArrayList;
import java.util.List;

/** Öğrencileri telefondaki okul.db dosyasında saklar. */
public class Veritabani extends SQLiteOpenHelper {
    private static final String DOSYA = "okul.db";
    // Tabloyu değiştirince bu sayıyı artır: onUpgrade() o zaman çalışır.
    private static final int SURUM = 1;

    public Veritabani(Context context) {
        super(context, DOSYA, null, SURUM);
    }

    @Override
    public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE ogrenciler (_id INTEGER PRIMARY KEY AUTOINCREMENT, ad TEXT NOT NULL, puan INTEGER NOT NULL)");
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int eskiSurum, int yeniSurum) {
        db.execSQL("DROP TABLE IF EXISTS ogrenciler");
        onCreate(db);
    }

    public long ekle(String ad, int puan) {
        return getWritableDatabase().insert("ogrenciler", null, degerler(ad, puan));
    }

    public int guncelle(long id, String ad, int puan) {
        return getWritableDatabase().update("ogrenciler", degerler(ad, puan), "_id = ?", new String[]{String.valueOf(id)});
    }

    public int sil(long id) {
        return getWritableDatabase().delete("ogrenciler", "_id = ?", new String[]{String.valueOf(id)});
    }

    public List<Ogrenci> hepsi() {
        List<Ogrenci> liste = new ArrayList<>();
        try (Cursor c = getReadableDatabase().rawQuery("SELECT _id, ad, puan FROM ogrenciler ORDER BY puan DESC, ad", null)) {
            while (c.moveToNext()) {
                liste.add(new Ogrenci(c.getLong(0), c.getString(1), c.getInt(2)));
            }
        }
        return liste;
    }

    public double ortalama() {
        try (Cursor c = getReadableDatabase().rawQuery("SELECT AVG(puan) FROM ogrenciler", null)) {
            return c.moveToFirst() ? c.getDouble(0) : 0;
        }
    }

    private ContentValues degerler(String ad, int puan) {
        ContentValues degerler = new ContentValues();
        degerler.put("ad", ad);
        degerler.put("puan", puan);
        return degerler;
    }
}
`;
const databaseJava = (pkg) => `package ${pkg};

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.view.View;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ListView;
import android.widget.TextView;
import android.widget.Toast;
import java.util.List;
import java.util.Locale;

public class MainActivity extends Activity {
    private EditText editText_Ad;
    private EditText editText_Puan;
    private Button button_Kaydet;
    private Button button_Vazgec;
    private TextView textView_Durum;
    private ListView listView_Ogrenciler;

    private Veritabani veritabani;
    private List<Ogrenci> ogrenciler;
    private Ogrenci secili; // düzenlenen öğrenci, yeni kayıtta null

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);
        editText_Ad = findViewById(R.id.editText_Ad);
        editText_Puan = findViewById(R.id.editText_Puan);
        button_Kaydet = findViewById(R.id.button_Kaydet);
        button_Vazgec = findViewById(R.id.button_Vazgec);
        textView_Durum = findViewById(R.id.textView_Durum);
        listView_Ogrenciler = findViewById(R.id.listView_Ogrenciler);
        veritabani = new Veritabani(this);

        listView_Ogrenciler.setOnItemClickListener((liste, satir, sira, id) -> sec(ogrenciler.get(sira)));
        listView_Ogrenciler.setOnItemLongClickListener((liste, satir, sira, id) -> {
            silmeyiSor(ogrenciler.get(sira));
            return true;
        });
        listele();
    }

    public void kaydet(View view) {
        String ad = editText_Ad.getText().toString().trim();
        String metin = editText_Puan.getText().toString().trim();
        if (ad.isEmpty() || metin.isEmpty()) {
            Toast.makeText(this, "Ad ve not boş bırakılamaz", Toast.LENGTH_SHORT).show();
            return;
        }
        int puan = Integer.parseInt(metin);
        if (puan > 100) {
            Toast.makeText(this, "Not 0 ile 100 arasında olmalı", Toast.LENGTH_SHORT).show();
            return;
        }
        if (secili == null) {
            veritabani.ekle(ad, puan);
        } else {
            veritabani.guncelle(secili.id, ad, puan);
        }
        sec(null);
        listele();
    }

    public void vazgec(View view) {
        sec(null);
    }

    private void sec(Ogrenci ogrenci) {
        secili = ogrenci;
        editText_Ad.setText(ogrenci == null ? "" : ogrenci.ad);
        editText_Puan.setText(ogrenci == null ? "" : String.valueOf(ogrenci.puan));
        button_Kaydet.setText(ogrenci == null ? "Ekle" : "Güncelle");
        button_Vazgec.setVisibility(ogrenci == null ? View.GONE : View.VISIBLE);
    }

    private void silmeyiSor(Ogrenci ogrenci) {
        new AlertDialog.Builder(this)
                .setTitle("Kaydı sil")
                .setMessage(ogrenci.ad + " silinsin mi?")
                .setPositiveButton("Sil", (dialog, which) -> {
                    veritabani.sil(ogrenci.id);
                    sec(null);
                    listele();
                })
                .setNegativeButton("Vazgeç", null)
                .show();
    }

    private void listele() {
        ogrenciler = veritabani.hepsi();
        listView_Ogrenciler.setAdapter(new ArrayAdapter<>(this, android.R.layout.simple_list_item_1, ogrenciler));
        textView_Durum.setText(ogrenciler.isEmpty()
                ? "Henüz kayıt yok"
                : String.format(Locale.getDefault(), "%d öğrenci, ortalama %.1f. Düzenlemek için dokun, silmek için basılı tut.", ogrenciler.size(), veritabani.ortalama()));
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        veritabani.close();
    }
}
`;

const materialTheme = `${HEAD}<resources>
    <style name="AppTheme" parent="Theme.Material3.DayNight.NoActionBar">
        <item name="colorPrimary">@color/colorPrimary</item>
        <item name="colorOnPrimary">@android:color/white</item>
    </style>
</resources>
`;
const materialThemeNight = `${HEAD}<resources>
    <style name="AppTheme" parent="Theme.Material3.DayNight.NoActionBar">
        <item name="colorPrimary">#7BD9AE</item>
        <item name="colorOnPrimary">#003823</item>
    </style>
</resources>
`;
const materialLayout = `${HEAD}<androidx.constraintlayout.widget.ConstraintLayout ${NS}
    xmlns:app="http://schemas.android.com/apk/res-auto"
    android:id="@+id/main"
    android:layout_width="match_parent"
    android:layout_height="match_parent">

    <TextView
        android:id="@+id/textView_Baslik"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:layout_margin="16dp"
        android:text="@string/app_name"
        android:textSize="28sp"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintTop_toTopOf="parent" />

    <com.google.android.material.textfield.TextInputLayout
        android:id="@+id/kutu_Not"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:layout_marginStart="16dp"
        android:layout_marginTop="12dp"
        android:layout_marginEnd="16dp"
        android:hint="Yeni not"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintTop_toBottomOf="@id/textView_Baslik">

        <com.google.android.material.textfield.TextInputEditText
            android:id="@+id/editText_Not"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:inputType="textCapSentences" />

    </com.google.android.material.textfield.TextInputLayout>

    <com.google.android.material.button.MaterialButton
        android:id="@+id/button_Ekle"
        android:layout_width="0dp"
        android:layout_height="wrap_content"
        android:layout_marginStart="16dp"
        android:layout_marginTop="8dp"
        android:layout_marginEnd="16dp"
        android:text="Ekle"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintTop_toBottomOf="@id/kutu_Not" />

    <androidx.recyclerview.widget.RecyclerView
        android:id="@+id/recyclerView_Notlar"
        android:layout_width="0dp"
        android:layout_height="0dp"
        android:layout_marginTop="8dp"
        app:layout_constraintBottom_toBottomOf="parent"
        app:layout_constraintEnd_toEndOf="parent"
        app:layout_constraintStart_toStartOf="parent"
        app:layout_constraintTop_toBottomOf="@id/button_Ekle" />

</androidx.constraintlayout.widget.ConstraintLayout>
`;
const materialRow = `${HEAD}<com.google.android.material.card.MaterialCardView ${NS}
    android:layout_width="match_parent"
    android:layout_height="wrap_content"
    android:layout_marginStart="16dp"
    android:layout_marginTop="8dp"
    android:layout_marginEnd="16dp">

    <TextView
        android:id="@+id/textView_Satir"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:padding="16dp"
        android:textSize="16sp" />

</com.google.android.material.card.MaterialCardView>
`;
const materialJava = (pkg) => `package ${pkg};

import android.os.Bundle;
import android.widget.EditText;
import androidx.activity.EdgeToEdge;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.recyclerview.widget.LinearLayoutManager;
import androidx.recyclerview.widget.RecyclerView;
import com.google.android.material.snackbar.Snackbar;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends AppCompatActivity {
    private final List<String> notlar = new ArrayList<>();
    private NotAdapter adapter;
    private EditText editText_Not;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        setContentView(R.layout.activity_main);
        if (savedInstanceState != null) notlar.addAll(savedInstanceState.getStringArrayList("notlar"));
        // Durum çubuğu ve klavye ekranın üstünü örtmesin
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.main), (view, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.ime());
            view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return insets;
        });

        editText_Not = findViewById(R.id.editText_Not);
        adapter = new NotAdapter(notlar);
        RecyclerView recyclerView_Notlar = findViewById(R.id.recyclerView_Notlar);
        recyclerView_Notlar.setLayoutManager(new LinearLayoutManager(this));
        recyclerView_Notlar.setAdapter(adapter);
        findViewById(R.id.button_Ekle).setOnClickListener(view -> notEkle());
    }

    // Telefon döndürülünce ekran yeniden kurulur, notlar burada saklanır
    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        outState.putStringArrayList("notlar", new ArrayList<>(notlar));
    }

    private void notEkle() {
        String metin = editText_Not.getText().toString().trim();
        if (metin.isEmpty()) {
            Snackbar.make(editText_Not, "Bos not eklenemez", Snackbar.LENGTH_SHORT).show();
            return;
        }
        notlar.add(metin);
        adapter.notifyItemInserted(notlar.size() - 1);
        editText_Not.setText("");
    }
}
`;
const materialAdapter = (pkg) => `package ${pkg};

import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.TextView;
import androidx.annotation.NonNull;
import androidx.recyclerview.widget.RecyclerView;
import java.util.List;

public class NotAdapter extends RecyclerView.Adapter<NotAdapter.Holder> {
    private final List<String> notlar;

    public NotAdapter(List<String> notlar) {
        this.notlar = notlar;
    }

    @NonNull
    @Override
    public Holder onCreateViewHolder(@NonNull ViewGroup parent, int viewType) {
        return new Holder(LayoutInflater.from(parent.getContext()).inflate(R.layout.satir_not, parent, false));
    }

    @Override
    public void onBindViewHolder(@NonNull Holder holder, int position) {
        holder.textView_Satir.setText(notlar.get(position));
    }

    @Override
    public int getItemCount() {
        return notlar.size();
    }

    static class Holder extends RecyclerView.ViewHolder {
        final TextView textView_Satir;

        Holder(View view) {
            super(view);
            textView_Satir = view.findViewById(R.id.textView_Satir);
        }
    }
}
`;

const sectionsTheme = materialTheme.replace('.NoActionBar', '');
const APP_NS = 'xmlns:app="http://schemas.android.com/apk/res-auto"';
const sectionsLayout = `${HEAD}<LinearLayout ${NS}
    ${APP_NS}
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical">

    <androidx.fragment.app.FragmentContainerView
        android:id="@+id/fragment_Alan"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1" />

    <com.google.android.material.bottomnavigation.BottomNavigationView
        android:id="@+id/bottomNavigation"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        app:menu="@menu/menu_alt" />

</LinearLayout>
`;
const sectionsMenu = `${HEAD}<menu ${NS}>

    <item
        android:id="@+id/menu_gorevler"
        android:icon="@drawable/ic_liste"
        android:title="Görevler" />

    <item
        android:id="@+id/menu_ozet"
        android:icon="@drawable/ic_ozet"
        android:title="Özet" />

</menu>
`;
const sectionsIcon = (d) => `${HEAD}<vector ${NS}
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">

    <path
        android:fillColor="#FF000000"
        android:pathData="${d}" />

</vector>
`;
const sectionsTasks = `${HEAD}<LinearLayout ${NS}
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:padding="16dp">

    <EditText
        android:id="@+id/editText_Gorev"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:hint="Yeni görev"
        android:inputType="textCapSentences" />

    <Button
        android:id="@+id/button_Ekle"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:text="Ekle" />

    <ListView
        android:id="@+id/listView_Gorevler"
        android:layout_width="match_parent"
        android:layout_height="0dp"
        android:layout_weight="1"
        android:choiceMode="multipleChoice" />

</LinearLayout>
`;
const sectionsSummary = `${HEAD}<LinearLayout ${NS}
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:gravity="center"
    android:orientation="vertical"
    android:padding="24dp">

    <TextView
        android:id="@+id/textView_Ozet"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:layout_marginBottom="24dp"
        android:gravity="center"
        android:textSize="24sp" />

    <ProgressBar
        android:id="@+id/progressBar_Biten"
        style="?android:attr/progressBarStyleHorizontal"
        android:layout_width="match_parent"
        android:layout_height="wrap_content" />

</LinearLayout>
`;
const sectionsJava = (pkg) => `package ${pkg};

import android.os.Bundle;
import androidx.appcompat.app.AppCompatActivity;
import androidx.fragment.app.Fragment;
import com.google.android.material.bottomnavigation.BottomNavigationView;

public class MainActivity extends AppCompatActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        BottomNavigationView bottomNavigation = findViewById(R.id.bottomNavigation);
        bottomNavigation.setOnItemSelectedListener(item -> {
            boolean ozet = item.getItemId() == R.id.menu_ozet;
            goster(ozet ? new OzetFragment() : new GorevlerFragment());
            setTitle(item.getTitle());
            return true;
        });
        // Telefon döndürülünce son bölüm kendiliğinden geri gelir
        if (savedInstanceState == null) bottomNavigation.setSelectedItemId(R.id.menu_gorevler);
    }

    private void goster(Fragment fragment) {
        getSupportFragmentManager().beginTransaction()
                .replace(R.id.fragment_Alan, fragment)
                .commit();
    }
}
`;
const sectionsModel = (pkg) => `package ${pkg};

import androidx.lifecycle.LiveData;
import androidx.lifecycle.MutableLiveData;
import androidx.lifecycle.ViewModel;
import java.util.ArrayList;
import java.util.List;

/** İki bölümün ortak verisi. Telefon döndürülünce kaybolmaz. */
public class GorevModel extends ViewModel {
    public static class Gorev {
        public final String ad;
        public boolean bitti;

        Gorev(String ad) {
            this.ad = ad;
        }

        @Override
        public String toString() {
            return ad;
        }
    }

    private final MutableLiveData<List<Gorev>> gorevler = new MutableLiveData<>(new ArrayList<>());

    public LiveData<List<Gorev>> getGorevler() {
        return gorevler;
    }

    public void ekle(String ad) {
        List<Gorev> liste = new ArrayList<>(gorevler.getValue());
        liste.add(new Gorev(ad));
        gorevler.setValue(liste);
    }

    public void degistir(int sira) {
        List<Gorev> liste = gorevler.getValue();
        liste.get(sira).bitti = !liste.get(sira).bitti;
        gorevler.setValue(liste);
    }
}
`;
const sectionsTasksJava = (pkg) => `package ${pkg};

import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.ArrayAdapter;
import android.widget.EditText;
import android.widget.ListView;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;
import androidx.lifecycle.ViewModelProvider;

public class GorevlerFragment extends Fragment {
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container, @Nullable Bundle savedInstanceState) {
        return inflater.inflate(R.layout.fragment_gorevler, container, false);
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        GorevModel model = new ViewModelProvider(requireActivity()).get(GorevModel.class);
        EditText editText_Gorev = view.findViewById(R.id.editText_Gorev);
        ListView listView_Gorevler = view.findViewById(R.id.listView_Gorevler);

        view.findViewById(R.id.button_Ekle).setOnClickListener(v -> {
            String ad = editText_Gorev.getText().toString().trim();
            if (ad.isEmpty()) {
                editText_Gorev.setError("Bir görev yaz");
                return;
            }
            model.ekle(ad);
            editText_Gorev.setText("");
        });
        listView_Gorevler.setOnItemClickListener((parent, v, sira, id) -> model.degistir(sira));

        // Liste her değiştiğinde çalışır
        model.getGorevler().observe(getViewLifecycleOwner(), gorevler -> {
            listView_Gorevler.setAdapter(new ArrayAdapter<>(requireContext(), android.R.layout.simple_list_item_multiple_choice, gorevler));
            for (int i = 0; i < gorevler.size(); i++) listView_Gorevler.setItemChecked(i, gorevler.get(i).bitti);
        });
    }
}
`;
const sectionsSummaryJava = (pkg) => `package ${pkg};

import android.os.Bundle;
import android.view.View;
import android.widget.ProgressBar;
import android.widget.TextView;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;
import androidx.lifecycle.ViewModelProvider;

public class OzetFragment extends Fragment {
    public OzetFragment() {
        super(R.layout.fragment_ozet);
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
        TextView textView_Ozet = view.findViewById(R.id.textView_Ozet);
        ProgressBar progressBar_Biten = view.findViewById(R.id.progressBar_Biten);

        GorevModel model = new ViewModelProvider(requireActivity()).get(GorevModel.class);
        model.getGorevler().observe(getViewLifecycleOwner(), gorevler -> {
            int biten = 0;
            for (GorevModel.Gorev gorev : gorevler) if (gorev.bitti) biten++;
            textView_Ozet.setText(gorevler.isEmpty() ? "Henüz görev yok" : "Biten: " + biten + " / " + gorevler.size());
            progressBar_Biten.setMax(Math.max(1, gorevler.size()));
            progressBar_Biten.setProgress(biten);
        });
    }
}
`;

function create(dir, template, opts, { pm, generateLayoutXml, example, lang }) {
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
    } else if (template === 'database') {
        put(layout('activity_main'), databaseLayout);
        put(path.join(src, 'Ogrenci.java'), databaseModel(opts.packageName));
        put(path.join(src, 'Veritabani.java'), databaseHelper(opts.packageName));
        put(path.join(src, 'MainActivity.java'), databaseJava(opts.packageName));
    } else if (template === 'material') {
        put(path.join(dir, 'res', 'values', 'styles.xml'), materialTheme);
        fs.mkdirSync(path.join(dir, 'res', 'values-night'), { recursive: true });
        put(path.join(dir, 'res', 'values-night', 'styles.xml'), materialThemeNight);
        put(layout('activity_main'), materialLayout);
        put(layout('satir_not'), materialRow);
        put(path.join(src, 'MainActivity.java'), materialJava(opts.packageName));
        put(path.join(src, 'NotAdapter.java'), materialAdapter(opts.packageName));
    } else if (template === 'sections') {
        const res = (folder, n) => { fs.mkdirSync(path.join(dir, 'res', folder), { recursive: true }); return path.join(dir, 'res', folder, n + '.xml'); };
        put(res('values', 'styles'), sectionsTheme);
        put(res('values-night', 'styles'), materialThemeNight.replace('.NoActionBar', ''));
        put(res('menu', 'menu_alt'), sectionsMenu);
        put(res('drawable', 'ic_liste'), sectionsIcon('M3,13h2v-2L3,11v2zM3,17h2v-2L3,15v2zM3,9h2L5,7L3,7v2zM7,13h14v-2L7,11v2zM7,17h14v-2L7,15v2zM7,7v2h14L21,7L7,7z'));
        put(res('drawable', 'ic_ozet'), sectionsIcon('M5,9.2h3L8,19L5,19zM10.6,5h2.8v14h-2.8zM16.2,13L19,13v6h-2.8z'));
        put(layout('activity_main'), sectionsLayout);
        put(layout('fragment_gorevler'), sectionsTasks);
        put(layout('fragment_ozet'), sectionsSummary);
        put(path.join(src, 'MainActivity.java'), sectionsJava(opts.packageName));
        put(path.join(src, 'GorevModel.java'), sectionsModel(opts.packageName));
        put(path.join(src, 'GorevlerFragment.java'), sectionsTasksJava(opts.packageName));
        put(path.join(src, 'OzetFragment.java'), sectionsSummaryJava(opts.packageName));
    } else if (template === 'example' && example) {
        importExample({ dir, src, layout, put, opts, example, generateLayoutXml });
        return;
    }
    if (lang !== 'en') return;
    const inRes = (folder) => (fs.existsSync(path.join(dir, 'res', folder)) ? fs.readdirSync(path.join(dir, 'res', folder)).filter(n => n.endsWith('.xml')).map(n => path.join(dir, 'res', folder, n)) : []);
    for (const f of [...fs.readdirSync(src).map(n => path.join(src, n)), ...inRes('layout'), ...inRes('menu'), ...inRes('drawable'), path.join(dir, 'res', 'values', 'strings.xml')]) {
        const name = path.basename(f, path.extname(f));
        put(f, toEnglish(fs.readFileSync(f, 'utf8'), [`>${esc(opts.appName)}<`]));
        const renamed = toEnglish(name);
        if (renamed !== name) fs.renameSync(f, path.join(path.dirname(f), renamed + path.extname(f)));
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
const fragmentLayout = (n) => 'fragment_' + n.replace(/Fragment$/, '').replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
const JAVA = {
    fragment: (pkg, n) => `package ${pkg};

import android.os.Bundle;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.fragment.app.Fragment;

public class ${n} extends Fragment {
    @Override
    public View onCreateView(@NonNull LayoutInflater inflater, @Nullable ViewGroup container, @Nullable Bundle savedInstanceState) {
        return inflater.inflate(R.layout.${fragmentLayout(n)}, container, false);
    }

    @Override
    public void onViewCreated(@NonNull View view, @Nullable Bundle savedInstanceState) {
        super.onViewCreated(view, savedInstanceState);
    }
}
`,
    class: (pkg, n) => `package ${pkg};\n\npublic class ${n} {\n\n    public ${n}() {\n    }\n}\n`,
    interface: (pkg, n) => `package ${pkg};\n\npublic interface ${n} {\n}\n`,
    enum: (pkg, n) => `package ${pkg};\n\npublic enum ${n} {\n}\n`,
    sqlite: (pkg, n) => `package ${pkg};

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;
import java.util.ArrayList;
import java.util.List;

public class ${n} extends SQLiteOpenHelper {
    private static final String DOSYA = "uygulama.db";
    // Tabloyu değiştirince bu sayıyı artır: onUpgrade() o zaman çalışır.
    private static final int SURUM = 1;

    public ${n}(Context context) {
        super(context, DOSYA, null, SURUM);
    }

    @Override
    public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE kayitlar (_id INTEGER PRIMARY KEY AUTOINCREMENT, ad TEXT NOT NULL)");
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int eskiSurum, int yeniSurum) {
        db.execSQL("DROP TABLE IF EXISTS kayitlar");
        onCreate(db);
    }

    public long ekle(String ad) {
        ContentValues degerler = new ContentValues();
        degerler.put("ad", ad);
        return getWritableDatabase().insert("kayitlar", null, degerler);
    }

    public int sil(long id) {
        return getWritableDatabase().delete("kayitlar", "_id = ?", new String[]{String.valueOf(id)});
    }

    public List<String> hepsi() {
        List<String> liste = new ArrayList<>();
        try (Cursor c = getReadableDatabase().rawQuery("SELECT ad FROM kayitlar ORDER BY _id", null)) {
            while (c.moveToNext()) {
                liste.add(c.getString(0));
            }
        }
        return liste;
    }
}
`,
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

function newItem(project, kind, rawName, options) {
    const made = addItem(project, kind, rawName, options);
    if (options.lang === 'en') for (const f of made.files || []) fs.writeFileSync(f, toEnglish(fs.readFileSync(f, 'utf8'), [path.basename(f, path.extname(f))]), 'utf8');
    return made;
}
function addItem(project, kind, rawName, { pm, folder = '' }) {
    const name = rawName.trim().replace(/\.(java|xml)$/i, '');
    if (kind === 'activity' || JAVA[kind]) {
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || JAVA_KEYWORDS.has(name)) return { error: 'bad-class-name' };
        const cls = name[0].toUpperCase() + name.slice(1) + (kind === 'fragment' && !/Fragment$/.test(name) ? 'Fragment' : '');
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
        if (kind !== 'fragment') return { files: [file] };
        if (pkg !== project.packageName) fs.writeFileSync(file, JAVA[kind](pkg, cls).replace('\nimport android.os', `\nimport ${project.packageName}.R;\nimport android.os`), 'utf8');
        const xml = path.join(project.resDir, 'layout', fragmentLayout(cls) + '.xml');
        fs.mkdirSync(path.dirname(xml), { recursive: true });
        if (!fs.existsSync(xml)) fs.writeFileSync(xml, RES.layout[1](cls, {}), 'utf8');
        return { files: [xml, file] };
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
