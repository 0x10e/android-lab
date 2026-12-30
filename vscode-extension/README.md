# Mobil Android Studio — VS Code Android IDE (v3.2.0)

Write, design, preview and build Android (Java) apps **inside VS Code without opening Android Studio**. The extension uses the same engine as the Project Studio web page of this repository, so both have the same features.

## Features

- **Code help from the real `android.jar`:** completion with automatic imports, parameter hints, documentation on hover, go to definition, usages, rename (a renamed `R.id` also changes in the layout), format, organise imports, code generation, live errors with explanations, and quick fixes.
- **XML help:** completion for components, attributes, values and `@string/…` style resources, colour squares, errors in layouts and the manifest.
- **Layout designer (`Alt+Shift+D`):** component palette, drag and drop, resize handles, `ConstraintLayout` anchors, component tree, attributes panel, blueprint and device sizes. It edits the open XML document, so VS Code's undo and unsaved changes keep working.
- **Virtual phone (`Ctrl+Alt+R`):** runs the app and keeps it running between taps: several screens, dialogs, menus, lists, saved preferences and Logcat.
- **Debugger (`F5`):** breakpoints with conditions, stepping, call stack, variables, watches, debug console and changing values in VS Code's own debug windows. The phone shows when the app is paused.
- **Databases:** *Mobil Lab: Veritabanlarını Aç (SQLite)* shows the SQLite databases of the app while it runs. Browse, search, sort and edit rows, see the table structure, run SQL, and save a table as CSV or the whole `.db` file.
- **Full studio panel:** the complete Project Studio in one VS Code tab.
- **Signed APK without Gradle (`Ctrl+Alt+B`):** about 3 seconds with the local Android SDK. Projects that need Gradle are built with `gradlew assembleDebug`.
- **Devices:** USB and Wi-Fi ADB devices, emulators, install (`Ctrl+Alt+D`), screenshots, live device Logcat.
- **New project wizard** with templates, and the **27 lesson examples** of the *Mobil Uygulamalar 11* course.

## Install

On Windows, run `VSCODE_EKLENTI_KUR.bat` in the repository folder. Or:

```bash
node build-vsix.js
code --install-extension mobil-uygulamalar-lab-3.2.0.vsix --force
```

You need a JDK (17 or newer). The Android SDK is needed for APK builds; without it, code help uses the built-in compatibility classes instead of the real `android.jar`.

## Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+Alt+R` | Run the app on the virtual phone |
| `Ctrl+Shift+F10` | Run the open screen |
| `F5` or `Ctrl+Alt+F5` | Debug the app (`F9` breakpoint, `F10` step over, `F11` step into, `Shift+F11` step out, `Shift+F5` stop) |
| `Alt+Shift+D` | Open the designer |
| `Ctrl+Alt+B` / `Ctrl+Alt+D` | Build the APK / build and install |
| `Ctrl+Space` / `Ctrl+.` | Suggestions / quick fixes |
| `Shift+Alt+F` / `Ctrl+Alt+O` | Format / organise imports |
| `Ctrl+Alt+Insert` / `Ctrl+Alt+T` | Generate code / wrap in `try/catch` |
| `Ctrl+Alt+Home` | Switch between the layout and its Activity |

## Debugging

1. Open a Java file of an Android project and click left of a line number. A red dot appears.
2. Press `F5`. The app starts on the virtual phone. No `launch.json` is needed.
3. Use the app. When it reaches the line, it pauses: look at the variables on the left, or hold the mouse over a name.
4. Press `F10` to go line by line or `F5` to continue.

Right-click a red dot for a condition such as `count > 5`. Under *Breakpoints* you can choose to pause on every exception. If you change the code while the app is paused, restart it to run the new code. If another Java extension asks which debugger to use, choose *Mobil Lab*.

To always start one screen, add a `launch.json`:

```json
{ "type": "mobilLab", "request": "launch", "name": "Second screen", "activity": "com.example.app.SecondActivity" }
```

## Databases

Run an app that uses `SQLiteOpenHelper`, for example the *Öğrenci Kayıt* template, and open the database tab from the project view, the editor menu or the command palette. The tables update by themselves when the app writes to them. Double-click a value to change it. The app shows your change the next time it reads the table.

*Projeye SQLite Veritabanı Sınıfı Ekle* adds a ready `SQLiteOpenHelper` class. "Uygulama verisini temizle" in the phone menu deletes the databases.

## Settings (optional)

- `mobilLab.jdkPath`: JDK folder. Empty: found automatically.
- `mobilLab.androidSdkPath`: Android SDK folder. Empty: found automatically.
- `mobilLab.languageFeatures`: code help and live errors. Turn it off if another Java extension already does this.
- `mobilLab.projectsDir`: folder for new projects.
- `mobilLab.runOnSave`: restart the open virtual phone on save.
- `mobilLab.phoneDark`: dark screen on the virtual phone.
- `mobilLab.syncWidgetsToXml`: write component changes from the sidebar to the layout file.

## Limits

The virtual phone runs your Java code on the computer with a compatibility library, not a real Android system. Kotlin, Compose, camera, sensors and most Google libraries do not run there; use a device or an emulator for those. The debugger works with apps on the virtual phone. It does not debug apps on a device or single lesson files. The database tab also shows only apps on the virtual phone, and Room does not run there.
