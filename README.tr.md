<div align="center">

<img src="docs/banner.svg" alt="Android Lab" width="100%" />

**Android Studio olmadan, tarayıcıda veya VS Code'da Java ile Android uygulaması geliştir.**

[English](README.md)

<a href="docs/promo.mp4"><img src="docs/preview.webp" alt="Tarayıcıda Android Lab: ekrana düğme sürükleniyor, uygulama sanal telefonda çalışıyor ve kesme noktasında duruyor" width="100%" /></a>

[Videonun tamamını izle](docs/promo.mp4) (71 saniye, sessiz)

</div>

## Başlangıç

**[Node.js](https://nodejs.org) 18+** (SQLite kullanan uygulamalar için 22.16+) ve **[JDK 17+](https://adoptium.net)** gerekir. npm paketi gerekmez.

1. [ZIP dosyasını indir](https://github.com/0x10e/android-lab/archive/refs/heads/master.zip) ve aç, ya da `git clone https://github.com/0x10e/android-lab.git` komutunu kullan.
2. Windows'ta `START.bat` dosyasına çift tıkla. Diğer sistemlerde `node server.js` çalıştır.
3. **http://localhost:3456** adresini aç, bir şablondan proje oluştur ve **Çalıştır**'a bas.

Android SDK yalnızca APK üretmek için gerekir.

## VS Code eklentisi

<img src="docs/vscode.webp" alt="VS Code içinde Android Lab: tasarım ekranı, sanal telefon ve hata ayıklama" width="100%" />

**[android-lab.vsix dosyasını indir](https://github.com/0x10e/android-lab/releases/latest/download/android-lab.vsix)**. VS Code'da `Ctrl+Shift+X` ile Eklentiler'i aç, üstteki `…` menüsünden **VSIX'ten Yükle…** seçeneğini seç ve dosyayı göster. Bu depoyu indirmen gerekmez; yalnızca JDK 17+ gerekir.

`Ctrl+Alt+R` çalıştırır, `F5` hata ayıklar, `Alt+Shift+D` tasarımı açar, `Ctrl+Alt+B` imzalı APK üretir.

## Özellikler

- **Tasarım:** bileşenleri sürükle bırak, özelliklerini düzenle; XML ve tasarım birlikte güncellenir.
- **Kod:** gerçek `android.jar` ile kod önerisi, otomatik import, hızlı düzeltmeler ve canlı hata denetimi.
- **Sanal telefon:** emülatör açmadan uygulamayı çalıştırır: fragment, alt menü, sekme, yan menü, bildirim, servis, alarm, `Canvas` çizimi, dokunma ve animasyon dahil.
- **Gerçek temalar:** Material 3, MaterialComponents, AppCompat ve kendi stillerin telefondaki gibi görünür; açık ve koyu modda.
- **Hata ayıklama:** kesme noktaları, adım adım ilerleme, değişkenler.
- **Veritabanı:** uygulamanın SQLite tablolarını canlı gösterir ve düzenler.
- **APK:** Gradle olmadan imzalı APK üretir.
- **Kütüphaneler:** AppCompat, Material 3, Room, Gson, Volley, Glide, Retrofit ve benzerleri koddan anlaşılır, ilk seferde internetten indirilir, sanal telefonda çalışır ve APK'ya eklenir. Diğerleri için **Dosya → Kütüphaneler…** (`Alt+Shift+L`) penceresinde ada göre ara ya da `implementation '…'` satırını yapıştır. `.jar` / `.aar` dosyaları `libs/` klasörüne konur.

## Sınırlar

Sanal telefon gerçek bir Android sistemi değildir; kodunu bilgisayarda bir uyumluluk kütüphanesiyle çalıştırır. Kamera, sensörler, konum, Bluetooth, Google Play hizmetleri, Firebase, WorkManager ve Navigation orada çalışmaz, ama telefona kurduğun APK'da çalışır. Kotlin ve Compose desteklenmez. APK hata ayıklama anahtarıyla imzalanır: kendi telefonun için uygundur, Google Play için değil. APK'lar Android 17 emülatöründe, program Windows'ta denendi.

## Lisans

[MIT](LICENSE)

Android, Google LLC'nin ticari markasıdır. Bu projenin Google ile bir bağlantısı yoktur.
