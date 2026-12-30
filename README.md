<div align="center">

<img src="docs/banner.svg" alt="Mobil Uygulamalar Lab" width="100%" />

**Build Android apps in Java without Android Studio, in your browser or in VS Code.**

[Quick start](#quick-start) · [Features](#features) · [VS Code extension](#vs-code-extension) · [Limits](#limits) · [Türkçe](README.tr.md)

<a href="docs/promo.mp4"><img src="docs/promo.webp" alt="Preview of the promo video: designing a screen, code completion, the virtual phone, the database window, the debugger, building an APK and the VS Code extension" width="100%" /></a>

[Watch the video in full quality](docs/promo.mp4) (54 seconds, no sound)

</div>

## What it is

Mobil Uygulamalar Lab ("Mobile Applications Lab") is a small Android IDE that runs on your own computer. Design a screen, write Java, try the app on a virtual phone, debug it and build a signed APK. There is no emulator to start and no Gradle to wait for.

It needs Node.js and a JDK. It uses no npm packages.

## Quick start

You need **Node.js 18 or newer** (22.16 or newer for apps that use SQLite) and **JDK 17 or newer**.

```bash
git clone https://github.com/0x10e/mobil-uygulamalar-lab.git
cd mobil-uygulamalar-lab
node server.js
```

Open **http://localhost:3456/studio**. On Windows you can double-click `BASLAT.bat` instead and choose `Proje Stüdyosu`.

> [!NOTE]
> The interface starts in Turkish. Click the gear in the toolbar and choose **English** under *Dil* (Language).

The Android SDK (build-tools and one platform) is only needed to build APKs. With it, code help also reads the real `android.jar`, the same library Android Studio uses.

## Features

| | |
|---|---|
| **Layout designer** | Drag views onto the screen, resize them, set `ConstraintLayout` anchors, edit attributes. The XML and the design stay in sync. |
| **Java editor** | Completion with automatic imports, parameter hints, documentation, go to definition, rename across Java and XML, quick fixes, live errors. |
| **Virtual phone** | Runs the app and keeps it running between taps: several screens, dialogs, menus, lists, saved preferences, Logcat. A crash links to the line that caused it. |
| **Debugger** | Breakpoints with conditions, stepping, call stack, variables, watches, changing values, pausing on the line that would crash the app. |
| **Database window** | The app's SQLite tables, live. Search, sort, edit rows, run SQL, save as CSV or `.db`. |
| **Signed APK** | Built in a few seconds without Gradle. Install it on a phone or emulator through ADB and read the device's Logcat. |
| **Project tools** | Templates, resource manager, local history, find in files, ZIP download. |
| **Your layout** | Movable tool windows, themes, accent and editor colours, shortcuts, Turkish and English. |

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/studio-debugger.webp" alt="The debugger paused at a breakpoint, with values shown next to the code" /></td>
    <td width="50%"><img src="docs/screenshots/studio-database.webp" alt="The database window showing the students table of a running app" /></td>
  </tr>
  <tr>
    <td>The debugger, paused at a breakpoint</td>
    <td>The database of the running app</td>
  </tr>
</table>

New projects are saved in the `projeler/` folder. You can also open an existing Android project written in Java.

## VS Code extension

The extension has the same designer, virtual phone, debugger, database window and code help, because it uses the same engine.

On Windows, double-click `VSCODE_EKLENTI_KUR.bat`. On other systems:

```bash
cd vscode-extension
node build-vsix.js
code --install-extension mobil-uygulamalar-lab-3.2.0.vsix --force
```

Reload VS Code and open an Android project.

| Shortcut | Action |
|---|---|
| `Ctrl+Alt+R` | Run on the virtual phone |
| `F5` | Debug |
| `Alt+Shift+D` | Open the designer |
| `Ctrl+Alt+B` | Build a signed APK |
| `Ctrl+Alt+D` | Build and install on a device |

The command names of the extension are in Turkish. More in the [extension README](vscode-extension/README.md).

## Lessons

The start page, **http://localhost:3456**, is a practice page for the Turkish 11th grade course *Mobil Uygulamalar*: 27 runnable examples, a step-by-step view of loops and variables, 8 graded coding tasks and a 10-question quiz. The lesson content is in Turkish. Any lesson can be turned into a full project.

<img src="docs/screenshots/02-step-tracer.png" alt="The lesson page showing a loop step by step" width="70%" />

## Limits

- The virtual phone runs your Java code on the computer with a compatibility library. It is not a real Android system, so test on a real device before you publish an app.
- Kotlin, Compose, Room, camera, sensors and most Google libraries do not run on it.
- The debugger and the database window work with apps on the virtual phone, not with apps on a device.
- It has been tested on Windows. Other systems may need extra work.

## How it works

```mermaid
flowchart LR
    STU["Project Studio (browser)"] --> API["studio/api.js"]
    VSC["VS Code extension"] --> API
    UI["Lesson page"] --> SRV["server.js"]
    API --> LANG["studio/lang: code help from android.jar"]
    API --> JAVAC["javac"]
    SRV --> JAVAC
    JAVAC --> PHONE["Virtual phone: android-sdk/ classes on the JVM"]
    API --> APK["aapt2, d8, apksigner: signed APK"]
```

## Tests

```bash
node --test studio/test/*.test.js
node vscode-extension/test/run.js   # tries the extension in a separate VS Code window
```

Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE)
