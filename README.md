<div align="center">

<img src="docs/banner.svg" alt="Mobil Uygulamalar Lab — Zero-Emulator Android Java Studio" width="100%" />

<br />

[![License: MIT](https://img.shields.io/badge/License-MIT-2BD987.svg?style=for-the-badge)](LICENSE)
[![JDK](https://img.shields.io/badge/JDK-17%2B%20%2F%2021%2B%20%2F%2025-5CB6FF.svg?style=for-the-badge&logo=openjdk&logoColor=white)](server.js)
[![Node.js](https://img.shields.io/badge/Node.js-Zero%20Dependencies-2BD987.svg?style=for-the-badge&logo=nodedotjs&logoColor=white)](server.js)
[![VS Code](https://img.shields.io/badge/VS%20Code-Extension%20v2.0.0-F3BB52.svg?style=for-the-badge&logo=visualstudiocode&logoColor=white)](vscode-extension/README.md)
[![Languages](https://img.shields.io/badge/i18n-TR%20%7C%20EN-2DD4BF.svg?style=for-the-badge)](public/i18n.js)

**Compile and run Android Java (`Toast`, `EditText`, `TextView`, `Button`, `Switch`, `CheckBox`, `ListView`, `ProgressBar`, `Log`, `AppCompatActivity`) locally in ~150 ms — zero Android Studio, zero Gradle, zero AVD emulator.**

[Quick Start](#-quick-start) · [Live Demo](#-visual-tour) · [Features](#-features) · [VS Code Extension](#-vs-code-extension) · [Supported Android SDK](#-supported-android-sdk) · [Türkçe Özet](#-türkçe-özet)

</div>

---

## 🎬 Visual Tour

<div align="center">
  <img src="docs/demo.gif" alt="Mobil Uygulamalar Lab Live Showcase" width="94%" />
</div>

<br />

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/01-dark-studio.png" alt="Dark Graphite Studio" />
      <p align="center"><strong>Squircle Studio Workbench</strong> — Java IntelliSense, live phone & exam drills</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/02-step-tracer.png" alt="Step-by-Step Java Loop Tracer" />
      <p align="center"><strong>Step-by-Step Loop Tracer</strong> — Watch <code>i</code>, <code>j</code>, and <code>faktoriyel</code> line by line</p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/03-light-designer.png" alt="Paper Light Theme and Visual Widget Designer" />
      <p align="center"><strong>Paper Theme &amp; Widget Designer</strong> — Visual Inspector + auto <code>findViewById</code> scaffold</p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/04-listview-i18n.png" alt="ListView and English Interface Mode" />
      <p align="center"><strong>Live <code>ListView</code> + TR / EN Switch</strong> — Clickable rows firing real <code>Toast</code> pills</p>
    </td>
  </tr>
</table>

---

## ✨ Features

- **Real Local `javac` + `java` Execution (~150 ms cached):** Compiles genuine Java against an embedded Android compatibility SDK (`android-sdk/`), auto-generates `R.java`, enforces a 4 s infinite-loop timeout, and reports compiler errors with exact line numbers and Turkish fix hints.
- **Step-by-Step Loop & Branch Visualizer (`Adım İzle` / `Step Trace`):** Safely instruments `for`, nested `for`, `while`, `if/else` branches, and variable updates so you can step forward/backward or auto-play while watching variables change live.
- **Live XML & Code Preview Tabs:** Auto-generates syntax-highlighted `activity_main.xml` and `MainActivity` `findViewById` + `onClick` boilerplate from your virtual phone widgets, plus side-by-side peeking of any example without losing your edits.
- **Visual Widget Designer & Property Inspector:** Add, drag-reorder, duplicate, or edit `EditText`, `Button`, `TextView`, `Switch`, `CheckBox`, `ListView`, and `ProgressBar` widgets — or click any `R.id.*` label right on the virtual Android phone.
- **Exam Prep Suite (27 Examples + Auto-Graded Drills + Output Quiz):**
  - **27 runnable examples** covering MEB *Mobil Uygulamalar 11* Units 4 & 5 (`if`, nested `if`, `if-else-if`, `switch-case`, `for`, nested `for` star triangles & multiplication tables, `while`/`do-while`, `break`/`continue`, `void`/`return` methods, overloading, constructors, encapsulation, `super` inheritance, `@Override` polymorphism, arrays, `ProgressBar`, `ListView`).
  - **8 auto-graded coding drills** that execute your compiled Java against real test cases and track progress.
  - **10 multiple-choice output & bug-finding questions** (`==` vs `.equals()`, forgotten `.show()`, `switch` fall-through, `do-while`, OOP rules).
- **Deep Workspace & UI Customization (`TR` / `EN`):**
  - Instant **Turkish (`TR`) / English (`EN`)** language switch.
  - **4 Themes** (`Graphite`, `Android`, `Paper`, `Midnight`), **5 Accent & Phone Colors**, **3 Corner Geometries** (`Sharp`, `Squircle`, `Soft`), font-size slider, and dark/light phone screen toggle.
  - **VS Code-style Panel Dock & Menu Customizer:** Toggle Sidebar (`Ctrl+B`), Console (`Ctrl+J`), Virtual Phone (`Alt+P`), Toast History, Status Bar, Layout Presets (`Standard`, `Focus`, `Editor`, `Swapped`), drag-resize panels, and toggle individual topbar items.
- **Standalone VS Code Android IDE (`v2.0.0`):** Develop full Android apps in VS Code without Android Studio — New Android Project wizard, two-way live `res/layout/*.xml` preview, Zero-Gradle signed `.apk` builds (`aapt2` + `javac` + `d8` + `zipalign` + `apksigner` in ~2.6 s) + Gradle fallback, ADB device/emulator manager, live device Logcat, Java/XML IntelliSense, and multi-screen `Intent` virtual phone simulation.

---

## 🚀 Quick Start

### Prerequisites
- **Node.js** (18+)
- **Any JDK** (`javac` + `java` on `PATH`, `JAVA_HOME`, or bundled inside Android Studio JBR)
- **Zero `npm install` needed** — runs on Node.js built-in modules only.

### Run the Web Studio
```bash
git clone https://github.com/Efesw/mobil-uygulamalar-lab.git
cd mobil-uygulamalar-lab
node server.js
```
Then open **http://localhost:3456** (on Windows, you can also double-click `BASLAT.bat`).

### 🧩 VS Code Extension
Package and install the included standalone VS Code extension:

```bash
cd vscode-extension
python build-vsix.py
code --install-extension mobil-uygulamalar-lab-2.0.0.vsix --force
```

Then reload VS Code, click the **Android Studio (VS Code)** icon in the Activity Bar, and create a new Android project, press **`Ctrl+Alt+R`** for instant Virtual Phone simulation, **`Ctrl+Alt+B`** to build a real signed `.apk`, or **`Ctrl+Alt+D`** to deploy to a phone/emulator via ADB.

---

## 🏗 Architecture

```mermaid
flowchart LR
    UI["Web Studio / VS Code Webview"] -->|POST /api/run| SRV["Node.js Server (server.js)"]
    SRV -->|Auto R.java + Optional Tracer| JAVAC["Local JDK javac (SHA-256 Cache)"]
    JAVAC --> JVM["LabRunner + Embedded Android SDK"]
    JVM -->|JSON: Toasts, Logcat, Views, Traces| SRV
    SRV --> UI
```

---

## 📦 Supported Android SDK

| Package | Implemented Classes & APIs |
|---|---|
| `androidx.appcompat.app` | `AppCompatActivity` (`onCreate`, `setContentView`, `findViewById`, `getApplicationContext`) |
| `android.widget` | `Toast` (`makeText`, `LENGTH_SHORT`, `LENGTH_LONG`, `show` + forgotten `.show()` detector), `EditText`, `TextView`, `Button`, `Switch`, `CheckBox`, `RadioButton`, `CompoundButton`, `ListView`, `ArrayAdapter`, `AdapterView`, `ProgressBar`, `SeekBar` |
| `android.view` | `View` (`VISIBLE`, `INVISIBLE`, `GONE`, `setVisibility`, `setEnabled`, `OnClickListener`) |
| `android.util` / `android.graphics` | `Log` (`v`, `d`, `i`, `w`, `e`), `Color` (`RED`, `GREEN`, `BLUE`, `parseColor`) |
| `android.os` / `android` | `Bundle`, `android.R.layout.simple_list_item_1` |

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl + Enter` / `F5` | Compile & run code (Web Studio) |
| `Ctrl + Alt + R` | Compile & run active Java file (VS Code Extension) |
| `Ctrl + Space` | Trigger Android Java IntelliSense autocomplete |
| `Ctrl + Shift + F` | Auto-format Java indentation |
| `Ctrl + K` | Open Command Palette |
| `Ctrl + B` | Toggle Left Sidebar |
| `Ctrl + J` | Toggle Bottom Console |
| `Alt + P` | Toggle Virtual Android Phone |

---

## 🇹🇷 Türkçe Özet

**Mobil Uygulamalar Lab**, Bilişim Teknolojileri 11. sınıf **Mobil Uygulamalar** dersi (Ünite 4: Karar ve Döngü Yapıları, Ünite 5: Gelişmiş Komutlar) için Android Studio ve emülatör açmadan yerel `javac` ile ~150 ms içinde gerçek Android Java kodları çalıştıran açık kaynaklı bir Web Stüdyosu ve VS Code eklentisidir.

- **27 hazır örnek** (iç içe `if`, iç içe `for`, yıldız üçgen, çarpım tablosu, `while`/`do-while`, `switch-case`, metotlar, aşırı yükleme, kapsülleme, kalıtım, çokbiçimlilik, diziler, `ProgressBar`, `ListView`).
- **Adım Adım İzle** ile döngü ve değişken değerlerini canlı takip etme, **8 otomatik notlanan sınav sorusu** ve **10 soruluk Çıktı & Hata Testi**.
- **TR / EN dil desteği**, özelleştirilebilir panel düzeni ve üst menü, **VS Code eklentisi**.

---

## 📄 License

Released under the [MIT License](LICENSE).
