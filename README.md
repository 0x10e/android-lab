<div align="center">

<img src="docs/banner.svg" alt="Mobil Uygulamalar Lab — Zero-Emulator Android Java Studio" width="100%" />

<br />

[![License: MIT](https://img.shields.io/badge/License-MIT-2BD987.svg?style=for-the-badge)](LICENSE)
[![JDK](https://img.shields.io/badge/JDK-17%2B%20%2F%2021%2B%20%2F%2025-5CB6FF.svg?style=for-the-badge&logo=openjdk&logoColor=white)](server.js)
[![Node.js](https://img.shields.io/badge/Node.js-Zero%20Dependencies-2BD987.svg?style=for-the-badge&logo=nodedotjs&logoColor=white)](server.js)
[![VS Code](https://img.shields.io/badge/VS%20Code-Extension%20v3.2.0-F3BB52.svg?style=for-the-badge&logo=visualstudiocode&logoColor=white)](vscode-extension/README.md)
[![Languages](https://img.shields.io/badge/i18n-TR%20%7C%20EN-2DD4BF.svg?style=for-the-badge)](public/i18n.js)

**Compile and run Android Java (`Toast`, `EditText`, `TextView`, `Button`, `Switch`, `CheckBox`, `ListView`, `ProgressBar`, `Log`, `AppCompatActivity`) locally in ~150 ms — zero Android Studio, zero Gradle, zero AVD emulator.**

[Quick Start](#-quick-start) · [Live Demo](#-visual-tour) · [Features](#-features) · [Project Studio](#-project-studio) · [VS Code Extension](#-vs-code-extension) · [Supported Android SDK](#-supported-android-sdk) · [Türkçe Özet](#-türkçe-özet)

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
- **Real code help everywhere:** The lesson page, Project Studio and the VS Code extension share one editor engine. Suggestions, parameter hints and errors come from the `android.jar` of the installed Android SDK — the same library Android Studio uses. Without an Android SDK the built-in compatibility classes are used instead.
- **`Projeye Çevir` / `To Project`:** Turns the open lesson, with your edits, into a full Android project.
- **VS Code Android IDE (`v3.2.0`):** The same designer, virtual phone, debugger, database window and code help inside VS Code, plus signed `.apk` builds with Gradle fallback, ADB devices and emulators, and live device Logcat.

---

## 📱 Project Studio

Open **http://localhost:3456/studio** (or press `Proje Stüdyosu` on the lesson page) to build complete, multi-screen apps in the browser.

| Part | What it does |
|---|---|
| **Java editor** | Completion with automatic imports, parameter hints, documentation on hover, go to definition, find usages, rename across Java and XML, format, organise imports, generate getters/setters/constructors, `try/catch` wrapping, quick fixes, live errors |
| **Layout designer** | Component palette, drag and drop, resize handles, `ConstraintLayout` anchors, component tree, attributes panel, blueprint, device sizes; Code / Split / Design views stay in sync |
| **Virtual phone** | Keeps the app running between taps: screens, dialogs, menus, lists, saved preferences, Logcat, crash screen with a link to the line |
| **Debugger** | Breakpoints by clicking a line number (also with a condition), step over / into / out, run to cursor, call stack, variables, watches, changing values, pause on the line that would crash the app. Start with the bug button or `Shift+F9` |
| **Database** | Shows the SQLite databases of the app while it runs (`Alt+Shift+S`): browse, search, sort, edit, add and delete rows, table structure, SQL queries, CSV and `.db` export |
| **Build and devices** | Signed APK without Gradle, install on a phone or emulator through ADB, device Logcat, screenshots |
| **Project tools** | Templates, resource manager, local history, find in files, TODO list, ZIP download |
| **Customisation** | Movable tool windows, layout presets, themes, accent and editor colours, toolbar, shortcuts, TR / EN |

New projects are saved in `projeler/`. `Klasör aç` opens an existing Android project folder. APK builds need the Android SDK (build-tools and one platform); everything else needs only a JDK.

**Limits:** the virtual phone runs your Java code on the computer with a compatibility library, not a real Android system. Kotlin, Compose, camera, sensors and most Google libraries do not run there; use a real device or an emulator for those. The debugger and the Database window work with apps on the virtual phone, not with apps on a real device. Room does not run on the virtual phone; use `SQLiteOpenHelper` there.

---

## 🚀 Quick Start

### Prerequisites
- **Node.js** (18+; apps that use SQLite need 22.16 or newer)
- **JDK 17 or newer** (`javac` + `java` on `PATH`, `JAVA_HOME`, in `Program Files`, or bundled inside Android Studio JBR)
- **Zero `npm install` needed** — runs on Node.js built-in modules only.

### Run the Web Studio
```bash
git clone https://github.com/Efesw/mobil-uygulamalar-lab.git
cd mobil-uygulamalar-lab
node server.js
```
Then open **http://localhost:3456** (on Windows, you can also double-click `BASLAT.bat`).

### 🧩 VS Code Extension
On Windows, double-click `VSCODE_EKLENTI_KUR.bat`. Or build and install it yourself:

```bash
cd vscode-extension
node build-vsix.js
code --install-extension mobil-uygulamalar-lab-3.2.0.vsix --force
```

Then reload VS Code, click the **Android Studio (VS Code)** icon in the Activity Bar and create a project. **`Ctrl+Alt+R`** runs it on the virtual phone, **`F5`** debugs it, **`Alt+Shift+D`** opens the designer, **`Ctrl+Alt+B`** builds a signed `.apk`, and **`Ctrl+Alt+D`** installs it on a phone or emulator. See [vscode-extension/README.md](vscode-extension/README.md).

### Tests
```bash
node --test studio/test/*.test.js
node vscode-extension/test/run.js   # builds the .vsix and tries it in a separate VS Code window
```

---

## 🏗 Architecture

```mermaid
flowchart LR
    UI["Lesson page"] -->|POST /api/run| SRV["Node.js Server (server.js)"]
    STU["Project Studio"] --> API["studio/api.js: projects, designer, build"]
    VSC["VS Code extension"] --> API
    UI --> LANG["studio/lang: code help from android.jar"]
    API --> LANG
    API --> PHONE["Running app (virtual phone)"]
    API --> APK["Signed APK / ADB"]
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
| `Ctrl + Enter` / `F5` | Compile & run code (lesson page) |
| `Shift + F10` | Run the app (Project Studio) |
| `Ctrl + Alt + R` | Compile & run active Java file (VS Code Extension) |
| `Ctrl + Space` | Trigger Android Java IntelliSense autocomplete |
| `Alt + Enter` | Quick fixes (`Ctrl + .` in VS Code) |
| `Ctrl + Alt + L` | Format code (`Shift + Alt + F` in VS Code) |
| `Ctrl + Alt + O` | Organise imports |
| `Alt + Insert` | Generate code (`Ctrl + Alt + Insert` in VS Code) |
| `Shift + F6` / `Alt + F7` / `F12` | Rename / find usages / go to definition (`F2` / `Shift + F12` / `F12` in VS Code) |
| `Ctrl + K` | Open Command Palette |
| `Ctrl + B` | Toggle Left Sidebar |
| `Ctrl + J` | Toggle Bottom Console |
| `Alt + P` | Toggle Virtual Android Phone |

---

## 🇹🇷 Türkçe Özet

**Mobil Uygulamalar Lab**, Bilişim Teknolojileri 11. sınıf **Mobil Uygulamalar** dersi (Ünite 4: Karar ve Döngü Yapıları, Ünite 5: Gelişmiş Komutlar) için Android Studio ve emülatör açmadan yerel `javac` ile ~150 ms içinde gerçek Android Java kodları çalıştıran açık kaynaklı bir Web Stüdyosu ve VS Code eklentisidir.

- **27 hazır örnek** (iç içe `if`, iç içe `for`, yıldız üçgen, çarpım tablosu, `while`/`do-while`, `switch-case`, metotlar, aşırı yükleme, kapsülleme, kalıtım, çokbiçimlilik, diziler, `ProgressBar`, `ListView`).
- **Adım Adım İzle** ile döngü ve değişken değerlerini canlı takip etme, **8 otomatik notlanan sınav sorusu** ve **10 soruluk Çıktı & Hata Testi**.
- **Proje Stüdyosu** (`/studio`): sürükle-bırak tasarım, gerçek `android.jar` ile kod önerisi, sanal telefon ve imzalı APK. Aynı motor VS Code eklentisinde de çalışır.
- **TR / EN dil desteği**, özelleştirilebilir panel düzeni ve üst menü, **VS Code eklentisi**.

---

## 📄 License

Released under the [MIT License](LICENSE).
