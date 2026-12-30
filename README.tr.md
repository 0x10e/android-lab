<div align="center">

<img src="docs/banner.svg" alt="Mobil Uygulamalar Lab" width="100%" />

**Android Studio olmadan, tarayıcıda veya VS Code'da Java ile Android uygulaması geliştir.**

[English](README.md)

<a href="docs/promo.mp4"><img src="docs/promo.webp" alt="Tanıtım videosunun önizlemesi" width="100%" /></a>

[Videoyu tam kalitede izle](docs/promo.mp4) (54 saniye, sessiz)

</div>

## Başlangıç

**Node.js 18+** (SQLite kullanan uygulamalar için 22.16+) ve **JDK 17+** gerekir. npm paketi gerekmez.

```bash
git clone https://github.com/0x10e/mobil-uygulamalar-lab.git
cd mobil-uygulamalar-lab
node server.js
```

Sonra **http://localhost:3456** adresini aç. Windows'ta `BASLAT.bat` dosyasına çift tıklaman yeterli.

## Proje Stüdyosu (`/studio`)

- **Tasarım:** bileşenleri sürükle bırak, özelliklerini düzenle; XML ve tasarım birlikte güncellenir.
- **Kod:** gerçek `android.jar` ile kod önerisi, otomatik import, hızlı düzeltmeler ve canlı hata denetimi.
- **Sanal telefon:** emülatör açmadan uygulamayı çalıştırır.
- **Hata ayıklama:** kesme noktaları, adım adım ilerleme, değişkenler.
- **Veritabanı:** uygulamanın SQLite tablolarını canlı gösterir ve düzenler.
- **APK:** Gradle olmadan imzalı APK üretir. Bunun için Android SDK gerekir.

## VS Code eklentisi

`VSCODE_EKLENTI_KUR.bat` dosyasını çalıştır ve VS Code'u yenile. Aynı motoru kullanır, aynı özellikleri sunar.

## Dersler

11. sınıf **Mobil Uygulamalar** dersi (Ünite 4: Karar ve Döngü Yapıları, Ünite 5: Gelişmiş Komutlar) için 27 örnek, Adım Adım İzle, 8 otomatik notlanan kod sorusu ve 10 soruluk test.

## Sınırlar

Sanal telefon gerçek bir Android sistemi değildir; kodunu bilgisayarda bir uyumluluk kütüphanesiyle çalıştırır. Kotlin, Compose, Room, kamera, sensörler ve çoğu Google kütüphanesi orada çalışmaz.

## Lisans

[MIT](LICENSE)
