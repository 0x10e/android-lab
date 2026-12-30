'use strict';
/*
 * The templates are written in Turkish. For the English interface this file turns the generated Java and XML
 * into English: first the visible texts, then every name, word by word (textView_Durum -> textView_Status).
 */
const PHRASES = Object.entries({
    // calculator, login, stopwatch
    'Sıfıra bölünemez': 'Cannot divide by zero', 'Kullanıcı adı veya şifre hatalı': 'Wrong user name or password', 'Kullanıcı adı': 'User name', 'Boş alan bırakma': 'Fill in both fields',
    'Beni hatırla': 'Remember me', 'Giriş Yap': 'Log In', 'Çıkış Yap': 'Log Out', 'Hoş geldin': 'Welcome', 'Deneme bilgileri': 'Try it with', Şifre: 'Password',
    baslatDurdur: 'startStop', Başlat: 'Start', Durdur: 'Stop', Sıfırla: 'Reset',
    // student records
    'Öğrenci adı': 'Student name', 'Not (0-100)': 'Grade (0-100)', 'ArrayAdapter listede bu metni gösterir.': 'ArrayAdapter shows this text in the list.',
    'Öğrencileri telefondaki okul.db dosyasında saklar.': 'Stores the students in the file school.db on the phone.',
    'Tabloyu değiştirince bu sayıyı artır: onUpgrade() o zaman çalışır.': 'Increase this number when you change the table: onUpgrade() runs then.',
    'düzenlenen öğrenci, yeni kayıtta null': 'the student being edited, null for a new one', 'Ad ve not boş bırakılamaz': 'Enter a name and a grade', 'Not 0 ile 100 arasında olmalı': 'The grade must be between 0 and 100',
    'Kaydı sil': 'Delete student', '.ad + " silinsin mi?"': '.ad + " will be deleted."', 'Henüz kayıt yok': 'No students yet',
    '%d öğrenci, ortalama %.1f. Düzenlemek için dokun, silmek için basılı tut.': '%d students, average %.1f. Tap to edit, hold to delete.', Güncelle: 'Update', Vazgeç: 'Cancel',
    // material
    'Durum çubuğu ve klavye ekranın üstünü örtmesin': 'Keep the content clear of the status bar and the keyboard', 'Telefon döndürülünce ekran yeniden kurulur, notlar burada saklanır': 'Turning the phone builds the screen again, the notes are kept here', 'Yeni not': 'New note', NotAdapter: 'NoteAdapter', satir_not: 'row_note',
    // bottom menu
    'İki bölümün ortak verisi. Telefon döndürülünce kaybolmaz.': 'The data both sections share. It survives turning the phone.', 'Telefon döndürülünce son bölüm kendiliğinden geri gelir': 'After turning the phone the last section comes back by itself',
    'Liste her değiştiğinde çalışır': 'Runs every time the list changes', 'Yeni görev': 'New task', 'Bir görev yaz': 'Type a task', 'Henüz görev yok': 'No tasks yet', '"Biten: "': '"Done: "', Görevler: 'Tasks', Özet: 'Summary',
    GorevlerFragment: 'TasksFragment', OzetFragment: 'SummaryFragment', GorevModel: 'TaskModel', getGorevler: 'getTasks',
    // two screens, notes, empty, new activity
    'Adini yaz': 'Your name', '"Ali"': '"Alex"', 'Detay Ekranina Git': 'Open Details', 'Gelen veri burada gorunur': 'The received data appears here', 'Geri Dön': 'Back', 'Lutfen bir ad gir!': 'Please enter a name!',
    'Detay Ekrani': 'Details', 'Hos geldin': 'Welcome', 'Veri alindi': 'Received', 'Yeni gorev veya not yaz': 'New task or note', 'Android Studio olmadan ilk APK': 'My first note', 'Listeye Ekle': 'Add to List',
    'Kayitli notlar:': 'Saved notes:', 'VS Code eklentisi kuruldu': 'Project created', 'Yerel APK derleyici hazır': 'Run it on the virtual phone', 'Secilen: ': 'Selected: ', 'Bos not eklenemez': 'A note cannot be empty',
    'Not eklendi: ': 'Note added: ', '"Toplam " + notlar.size() + " not"': '"Notes: " + notlar.size()', 'Bir mesaj yaz...': 'Type a message...', 'Merhaba Android!': 'Hello Android!', 'Mesaji Goster': 'Show Message',
    'Sonuc burada gorunur': 'The result appears here', 'Merhaba!': 'Hello!', ' hazır"': ' is ready"', ' kapaniyor"': ' is closing"'
});
const WORDS = new Map(Object.entries({
    Ekran: 'Display', ekran: 'display', ilkSayi: 'firstNumber', ikinciSayi: 'secondNumber', yeniSayi: 'newNumber', sayi: 'number', islem: 'operation', islemSec: 'chooseOperation', rakamBas: 'pressDigit', rakam: 'digit',
    hesapla: 'calculate', sonuc: 'result', Sonuc: 'Result', yaz: 'format', temizle: 'clear', bol: 'divide', carp: 'multiply', cikar: 'subtract', topla: 'add', esittir: 'equals',
    Baslik: 'Title', Kullanici: 'User', kullanici: 'user', adi: 'name', Sifre: 'Password', sifre: 'password', Hatirla: 'Remember', Giris: 'Login', giris: 'login', girisYap: 'logIn', Hosgeldin: 'Welcome', Cikis: 'Logout', cikisYap: 'logOut',
    ayarlar: 'settings', Ayarlar: 'Settings', kayit: 'editor',
    Sure: 'Time', Baslat: 'Start', Sifirla: 'Reset', sifirla: 'reset', saniye: 'seconds', calisiyor: 'running', sayac: 'counter', ekraniGuncelle: 'updateDisplay',
    Ad: 'Name', ad: 'name', Puan: 'Grade', puan: 'grade', Kaydet: 'Save', kaydet: 'save', Vazgec: 'Cancel', vazgec: 'cancel', Durum: 'Status', Ogrenci: 'Student', ogrenci: 'student', Ogrenciler: 'Students', ogrenciler: 'students',
    Veritabani: 'StudentDatabase', veritabani: 'database', DOSYA: 'FILE', SURUM: 'VERSION', okul: 'school', uygulama: 'app', kayitlar: 'records', eskiSurum: 'oldVersion', yeniSurum: 'newVersion',
    Ekle: 'Add', ekle: 'add', guncelle: 'update', Sil: 'Delete', sil: 'delete', hepsi: 'all', liste: 'list', ortalama: 'average', degerler: 'values', secili: 'selected', secilen: 'selected', satir: 'row', Satir: 'Row', kutu: 'box', sira: 'position',
    sec: 'select', silmeyiSor: 'confirmDelete', listele: 'showList', metin: 'text',
    Ileri: 'Next', detayaGit: 'openDetails', Detay: 'Details', Geri: 'Back', geriDon: 'goBack', Kapat: 'Close', Misafir: 'Guest', Not: 'Note', not: 'note', Notlar: 'Notes', notlar: 'notes', notEkle: 'addNote', defteri: 'list',
    Alan: 'Area', alt: 'bottom', goster: 'show', bitti: 'done', degistir: 'toggle', Gorev: 'Task', gorev: 'task', Gorevler: 'Tasks', gorevler: 'tasks', Ozet: 'Summary', ozet: 'summary', Biten: 'Done', biten: 'done',
    son: 'last', kayitli: 'saved', guncelleDurum: 'updateStatus', Mesaj: 'Message', mesajGoster: 'showMessage', Goster: 'Show', cikti: 'output'
}));

/** keep: names chosen by the user, which stay as they are. */
function toEnglish(text, keep = []) {
    const kept = [];
    const hide = (s) => `\u0001${kept.push(s) - 1}\u0001`;
    let t = text.replace(/^package [^;]*;/m, hide);
    for (const k of keep.filter(Boolean)) t = t.split(k).join(hide(k));
    for (const [tr, en] of PHRASES) t = t.split(tr).join(en);
    t = t.replace(/[A-Za-zÇĞİÖŞÜçğıöşü]+/g, (w) => WORDS.get(w) || w);
    return t.replace(/\u0001(\d+)\u0001/g, (_, i) => kept[i]);
}

module.exports = { toEnglish };
