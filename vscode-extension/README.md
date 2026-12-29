# Mobil Android Studio — VS Code Android IDE (v3.0.0)

Write, design, preview and build Android (Java) apps **inside VS Code without opening Android Studio**. The extension uses the same engine as the Project Studio web page of this repository, so both have the same features.

## Features

- **Code help from the real `android.jar`:** completion with automatic imports, parameter hints, documentation on hover, go to definition, usages, rename (a renamed `R.id` also changes in the layout), format, organise imports, code generation, live errors with explanations, and quick fixes.
- **XML help:** completion for components, attributes, values and `@string/…` style resources, colour squares, errors in layouts and the manifest.
- **Layout designer (`Alt+Shift+D`):** component palette, drag and drop, resize handles, `ConstraintLayout` anchors, component tree, attributes panel, blueprint and device sizes. It edits the open XML document, so VS Code's undo and unsaved changes keep working.
- **Virtual phone (`Ctrl+Alt+R`):** runs the app and keeps it running between taps: several screens, dialogs, menus, lists, saved preferences and Logcat.
- **Full studio panel:** the complete Project Studio in one VS Code tab.
- **Signed APK without Gradle (`Ctrl+Alt+B`):** about 3 seconds with the local Android SDK. Projects that need Gradle are built with `gradlew assembleDebug`.
- **Devices:** USB and Wi-Fi ADB devices, emulators, install (`Ctrl+Alt+D`), screenshots, live device Logcat.
- **New project wizard** with templates, and the **27 lesson examples** of the *Mobil Uygulamalar 11* course.

## Install

On Windows, run `VSCODE_EKLENTI_KUR.bat` in the repository folder. Or:

```bash
node build-vsix.js
code --install-extension mobil-uygulamalar-lab-3.0.0.vsix --force
```

You need a JDK (17 or newer). The Android SDK is needed for APK builds; without it, code help uses the built-in compatibility classes instead of the real `android.jar`.

## Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+Alt+R` | Run the app on the virtual phone |
| `Ctrl+Shift+F10` | Run the open screen |
| `Alt+Shift+D` | Open the designer |
| `Ctrl+Alt+B` / `Ctrl+Alt+D` | Build the APK / build and install |
| `Ctrl+Space` / `Ctrl+.` | Suggestions / quick fixes |
| `Shift+Alt+F` / `Ctrl+Alt+O` | Format / organise imports |
| `Ctrl+Alt+Insert` / `Ctrl+Alt+T` | Generate code / wrap in `try/catch` |
| `Ctrl+Alt+Home` | Switch between the layout and its Activity |

## Settings (optional)

- `mobilLab.jdkPath`: JDK folder. Empty: found automatically.
- `mobilLab.androidSdkPath`: Android SDK folder. Empty: found automatically.
- `mobilLab.languageFeatures`: code help and live errors. Turn it off if another Java extension already does this.
- `mobilLab.projectsDir`: folder for new projects.
- `mobilLab.runOnSave`: restart the open virtual phone on save.
- `mobilLab.phoneDark`: dark screen on the virtual phone.
- `mobilLab.syncWidgetsToXml`: write component changes from the sidebar to the layout file.

## Limits

The virtual phone runs your Java code on the computer with a compatibility library, not a real Android system. Kotlin, Compose, camera, sensors and most Google libraries do not run there; use a device or an emulator for those.
