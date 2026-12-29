# Mobil Android Studio — VS Code Android IDE (v2.0.0)

Develop, preview, build real signed `.apk` files, deploy via ADB, launch Android emulators, and stream live device Logcat **directly inside VS Code without opening Android Studio**.

## Features

- **New Android Project Wizard (`Mobil Lab: Yeni Android Projesi Oluştur`):** Scaffolds complete Android projects (`AndroidManifest.xml`, `res/layout/*.xml`, `res/values/strings.xml`, `res/drawable/ic_launcher.xml`, `src/<pkg>/*.java`) with 3 starter templates: Empty Activity, Multi-Screen (`Intent` navigation), and Notes CRUD (`ListView` + `SharedPreferences`).
- **Zero-Gradle Native Signed APK Builder (`Ctrl+Alt+B`):** Compiles real installable `.apk` files in ~2 seconds using local Android SDK (`aapt2` + `javac` + `d8` + `zipalign` + `apksigner`), plus automatic Gradle fallback (`gradlew assembleDebug`) when opening standard Android Studio projects.
- **ADB Device & Emulator Manager:** Lists connected USB / Wi-Fi ADB devices and installed AVD emulators right in the VS Code sidebar. Launch emulators, deploy APKs (`Ctrl+Alt+D`), take device screenshots, connect Wireless ADB, and stream live `adb logcat`.
- **Two-Way Live XML Layout Preview & Instant Virtual Phone (`Ctrl+Alt+R`):** Edit `res/layout/*.xml` and watch the Squircle Virtual Android Phone update live, or run multi-file Java activities (including `Intent`, `SharedPreferences`, `AlertDialog`, `ListView`, `Toast`, `Logcat`) in ~150 ms with zero emulator overhead.
- **27 MEB Mobil Uygulamalar 11 Examples & Android Java/XML IntelliSense.**

## Settings (Optional — Auto-Detected)

- `mobilLab.jdkPath`: Custom JDK 17+ home directory (works with standalone Eclipse Temurin / OpenJDK even if Android Studio is uninstalled).
- `mobilLab.androidSdkPath`: Custom Android SDK root (`ANDROID_HOME` / `%LOCALAPPDATA%\Android\Sdk` detected automatically).
- `mobilLab.syncWidgetsToXml`: Sync sidebar widget add/delete actions directly to `res/layout/*.xml` (default `true`).
