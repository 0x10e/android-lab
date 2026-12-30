<div align="center">

<img src="docs/banner.svg" alt="Android Lab" width="100%" />

[Quick start](#quick-start) · [VS Code extension](#vs-code-extension) · [Features](#features) · [Limits](#limits) · [Türkçe](README.tr.md)

<a href="docs/promo.mp4"><img src="docs/preview.webp" alt="Android Lab in the browser: a button is dragged onto the screen, the app runs on the virtual phone and pauses at a breakpoint" width="100%" /></a>

[Watch the full video](docs/promo.mp4) (71 seconds, no sound)

</div>

## What it is

Android Lab is a small Android IDE that runs on your own computer. Design a screen, write Java, try the app on a virtual phone, debug it and build a signed APK. There is no emulator to start and no Gradle to wait for.

Use it in one of two ways. Both have the same tools, because they share one engine:

- **In the browser:** download this repository and start it.
- **In VS Code:** install the extension. You do not need the repository for that.

## Quick start

You need **[Node.js](https://nodejs.org) 18 or newer** (22.16 or newer for apps that use SQLite) and **[JDK 17](https://adoptium.net) or newer**. There are no npm packages to install.

1. [Download the ZIP](https://github.com/0x10e/android-lab/archive/refs/heads/master.zip) and unpack it, or clone the repository:

   ```bash
   git clone https://github.com/0x10e/android-lab.git
   cd android-lab
   ```

2. Start it. On Windows, double-click `START.bat`. On other systems:

   ```bash
   node server.js
   ```

3. Open **http://localhost:3456**, create a project from a template and press **Run**.

The Android SDK (build-tools and one platform) is only needed to build APKs. With it, code help also reads the real `android.jar`, the same library Android Studio uses.

## VS Code extension

<img src="docs/vscode.webp" alt="The extension in VS Code: the layout designer beside the XML, the virtual phone beside the Java code, and an app paused at a breakpoint" width="100%" />

**[Download android-lab.vsix](https://github.com/0x10e/android-lab/releases/latest/download/android-lab.vsix)**, then in VS Code:

1. Open the Extensions view (`Ctrl+Shift+X`).
2. Click `…` at the top of the view and choose **Install from VSIX…**
3. Pick the downloaded file.
4. Click the Android Lab icon on the left and choose **Create New Android Project**, or open a folder that has one.

Or in a terminal:

```bash
code --install-extension android-lab.vsix
```

You need JDK 17 or newer. VS Code brings its own Node.js.

| Shortcut | Action |
|---|---|
| `Ctrl+Alt+R` | Run on the virtual phone |
| `F5` | Debug |
| `Alt+Shift+D` | Open the designer |
| `Ctrl+Alt+B` | Build a signed APK |
| `Ctrl+Alt+D` | Build and install on a device |

More in the [extension README](vscode-extension/README.md).

## Features

| | |
|---|---|
| **Layout designer** | Drag views onto the screen, resize them, set `ConstraintLayout` anchors, edit attributes. The XML and the design stay in sync. |
| **Java editor** | Completion with automatic imports, parameter hints, documentation, go to definition, rename across Java and XML, quick fixes, live errors. |
| **Virtual phone** | Runs the app and keeps it running between taps: screens, fragments, bottom menus, tabs, side menus, dialogs, lists, notifications, services, alarms, custom drawing, touch and animation. A crash links to the line that caused it. |
| **Real themes** | Material 3, MaterialComponents, AppCompat and your own styles look the way they do on a phone, in light and dark mode. |
| **Debugger** | Breakpoints with conditions, stepping, call stack, variables, watches, changing values, pausing on the line that would crash the app. |
| **Database window** | The app's SQLite tables, live. Search, sort, edit rows, run SQL, save as CSV or `.db`. |
| **Signed APK** | Built in a few seconds without Gradle. Install it on a phone or emulator through ADB and read the device's Logcat. |
| **Libraries** | A window to search Google Maven and Maven Central and add a library with one click. Room, Gson, Volley, Retrofit, Glide, Lottie, charts and more run on the virtual phone and go into the APK, without Gradle. |
| **Project tools** | Templates, resource manager, local history, find in files, ZIP download. |
| **Your layout** | Movable tool windows, themes, accent and editor colours, shortcuts, English and Turkish. |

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

New projects are saved in the `projeler/` folder. You can also open an existing Android project written in Java. The language follows your browser and can be changed in the settings (the gear in the toolbar).

## Libraries

For common libraries (AndroidX, Material, Room, Gson, Glide, Retrofit …) just write the import. Android Lab finds the library from your code and layouts, downloads it once from Google's Maven repository or Maven Central, runs it on the virtual phone and adds it to the APK. That needs the internet the first time only and can take half a minute; later runs use the local copy.

For any other Java library open **File → Libraries…** (`Alt+Shift+L`; in VS Code *Android Lab: Libraries*). Pick one from the list, search by name, or paste a line such as `implementation 'com.squareup.moshi:moshi:1.15.1'`. You can change the version or remove it there. Gradle projects keep their libraries in `build.gradle`, simple projects in `android-project.json`:

```json
{
  "dependencies": ["com.squareup.moshi:moshi:1.15.1"],
  "annotationProcessors": []
}
```

You can also put `.jar` and `.aar` files into `libs/`, files into `assets/` and native libraries into `jniLibs/<abi>/`.

## Limits

- The virtual phone runs your Java code on the computer with a compatibility library. It is not a real Android system, so test on a real device before you publish an app. When an app uses a library the virtual phone does not have, it says so and offers to build the APK.
- Camera, sensors, location, Bluetooth, Google Play services, Firebase, WorkManager and the Navigation component do not run on the virtual phone. They work in the APK on a device. Libraries with native code or an unusual way of drawing may not run there either; the Libraries window says which of the listed ones do.
- Kotlin and Compose are not supported.
- The APK is signed with a debug key: right for your own phone and for sharing the file, not for Google Play.
- APKs were tested on an Android 17 emulator.
- The debugger and the database window work with apps on the virtual phone, not with apps on a device.
- It has been tested on Windows. Other systems may need extra work.

## How it works

```mermaid
flowchart LR
    STU["Studio in the browser"] --> API["studio/api.js"]
    VSC["VS Code extension"] --> API
    API --> LANG["studio/lang: code help from android.jar"]
    API --> JAVAC["javac"]
    JAVAC --> PHONE["Virtual phone: android-sdk/ classes on the JVM"]
    API --> APK["aapt2, d8, apksigner: signed APK"]
```

## Build and test

```bash
node vscode-extension/build-vsix.js   # builds the extension; INSTALL_VSCODE_EXTENSION.bat also installs it
node --test studio/test/*.test.js
node vscode-extension/test/run.js     # tries the extension in a separate VS Code window
```

Changes are listed in [CHANGELOG.md](CHANGELOG.md). Found a bug? [Open an issue](https://github.com/0x10e/android-lab/issues).

## License

[MIT](LICENSE)

Android is a trademark of Google LLC. This project is not affiliated with or endorsed by Google.
