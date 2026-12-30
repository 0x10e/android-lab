# Changelog

## 2026-12-30

- Extension **v3.5.0** with everything listed below up to v3.4.0. The READMEs describe the new parts.

- The virtual phone and the designer show themes the way a real phone does. Compared side by side with Android 17:
  - Material 3, MaterialComponents, AppCompat and plain Android themes each have their own colours, title bar, buttons, tabs, chips, cards, bottom menu, round buttons and text sizes, in light and dark mode. `values-night` colours and styles are used in dark mode.
  - Styles of the project work: `style="@style/..."`, inherited styles, `textAppearance`, and default styles set in the theme.
  - Material buttons: outlined, text and tonal, `cornerRadius`, `icon`, `strokeColor`, `backgroundTint`. Text boxes: floating label, helper text, error, counter and the password eye.
  - Texts in a row stand on one line, as `LinearLayout` does it.
- APK: a bottom menu in an app with a plain Android theme is no longer black.

- New **Libraries** window (site: `Alt+Shift+L`, VS Code: "Android Lab: Libraries"):
  - A list of about 40 common Android libraries by topic, with what each one is for and whether it runs on the virtual phone.
  - Search in Google Maven and Maven Central, or paste a line such as `implementation 'group:name:1.0'`. Pick a version, add, change or remove.
  - Libraries with a code generator (Room, Glide and others) get it in the same step.
  - Works with simple projects (`android-project.json`) and Gradle projects: `build.gradle`, `build.gradle.kts` and version catalogs are read, and edits keep the rest of the file as it is.
- More libraries run on the virtual phone, among them FlexboxLayout, Toasty and Dexter. `.9.png` pictures stretch the right way.
- Code help and the virtual phone also know the libraries of Gradle projects.

- The virtual phone has notifications, background work and real libraries (site and VS Code):
  - Notifications: status bar icons, banner, a shade that opens from the top, action buttons, reply fields, progress bars, long texts and pictures, swipe and "Clear all". Android 13 permission question included.
  - Started, foreground and bound services, `BroadcastReceiver`, `AlarmManager`; the app keeps running behind the home screen. "Send a system event" in the phone menu tells it about charging, flight mode, a restart and more.
  - The real library files run on the phone: Gson, Volley, Retrofit, Room with its code generator, Glide, Picasso, Lottie, MPAndroidChart and other pure Java libraries. JSON classes and the rules for unencrypted addresses work as on a device.
  - Own XML attributes and styles of custom views, `ContentProvider`, saved state of views, cursors that follow the data.
  - Vector files can be drawn into a `Bitmap`; groups, line ends and see-through paths of vector files look right.
- Fixed permissions, actions and categories in `AndroidManifest.xml` that were marked as errors because the editor did not know them, and log lines from the start of an app that could be lost.

- The virtual phone draws, animates and follows the finger (site and VS Code):
  - Custom views with `onDraw`, `Canvas`, `Paint`, `Path`, shaders and blend modes; `onMeasure`, `onSizeChanged` and real sizes in `getWidth()`.
  - `Bitmap`: create, draw into, read pixels, scale, save and load, also from resources and `assets/`.
  - `onTouchEvent`, `setOnTouchListener`, `GestureDetector`, and `SurfaceView` games at about 60 pictures a second.
  - `ObjectAnimator`, `ValueAnimator`, `AnimatorSet`, `view.animate()`, and animations from `res/anim` and `res/animator`.

- The virtual phone runs apps with several sections (site and VS Code):
  - Fragments with the real life cycle, back stack, arguments, results and rotation; `DialogFragment`, `FragmentContainerView`.
  - `BottomNavigationView`, `NavigationRailView`, `TabLayout`, `ViewPager2`, `DrawerLayout` with `NavigationView`, `Toolbar` with menus, `CoordinatorLayout`, app bars, bottom sheets, chips and pull to refresh. Pages and side menus follow the finger.
  - `ViewModel`, `LiveData` and the other life cycle classes.
  - The title bar shows the back arrow, the subtitle and the colour set in code. Lists with `simple_list_item_multiple_choice` show their check boxes.
  - New template "Bottom Menu App", a "Fragment" entry in the New menu, and the new widgets in the designer.

- A push or a published release now refreshes the GitHub profile (`.github/workflows/profile-refresh.yml`).
- Apps now work on a real phone the way they do with Android Studio. Extension **v3.4.0**, same builder on the site:
  - Fixed the first rows of the screen being hidden behind the title bar, and the last ones behind the gesture bar, on Android 15 and later.
  - Real libraries without Gradle: AndroidX, Material, Room (with its code generator), Gson, Glide, Retrofit and others are found from the code and layouts, downloaded once, checked and added to the APK with their resources, manifest entries and native code. Before, such projects could not be built here.
  - Other libraries: `"dependencies"` and `"annotationProcessors"` in `android-project.json`, or `.jar` and `.aar` files in `libs/`. `assets/` and `jniLibs/` are packed too.
  - Code help and error checks know the classes of these libraries.
  - An `AppCompatActivity` or Material view with a plain Android theme no longer stops the app: it gets the matching library theme.
  - The virtual phone says when an app needs a real device and offers to build the APK.
  - Clear reasons when a phone refuses an installation, such as another copy signed with a different key.
- New project template "Material Activity": Material 3, ConstraintLayout, RecyclerView, dark mode, and notes that survive turning the phone.


- The project is now called **Android Lab** and is public. The extension is **v3.3.0** with the new id `0x10e.android-lab`; its commands and settings start with `androidLab`. `INSTALL_VSCODE_EXTENSION.bat` removes the old one first.
- The extension speaks English and Turkish and follows the language of VS Code. The site follows the language of the browser.
- Project templates and new files are written in English when the interface is English.
- New "Get started with Android Lab" page in VS Code, an icon, a license and links to this repository.
- The lesson page and its examples are no longer part of this repository. `http://localhost:3456` opens the studio. A local lesson pack in `dersler/` still works on the site and in the extension.
- Renamed `BASLAT.bat` to `START.bat` and `VSCODE_EKLENTI_KUR.bat` to `INSTALL_VSCODE_EXTENSION.bat`.
- Fixed the README banner, where the phone jumped over the title, and the preview clip, which showed leftover blocks of earlier pictures. New 71-second video with three VS Code scenes.

- New English README with a 54-second promo video and new Project Studio screenshots. The Turkish text moved to `README.tr.md`.
- Fixed lost taps on the virtual phone (site and VS Code): a tap right after typing did nothing when the screen was redrawn while the button was held down.

- Project Studio has a Database window (`Alt+Shift+S`), and the VS Code extension **v3.2.0** has the same window in its own tab:
  - Shows the SQLite databases of the app on the virtual phone and updates while the app writes to them.
  - Browse in pages, search, sort, change a value with a double click, set it to NULL, add and delete rows.
  - Table structure with the `CREATE` statement, and an SQL box (`Ctrl+Enter`) that remembers the last 20 queries of each project.
  - Saves a table or a query result as CSV, or the whole `.db` file.
  - VS Code: new commands to open the databases and to add an SQLite class to the project.

- Apps on the virtual phone can use SQLite databases and private files:
  - `SQLiteOpenHelper`, `SQLiteDatabase`, `Cursor`, `ContentValues`, transactions, `SimpleCursorAdapter` and related classes work with a real SQLite engine and give Android's error messages. They also work in single lesson files.
  - `openFileOutput`, `openFileInput`, `getFilesDir` and `getCacheDir` keep their files in a private folder per project. "Clear app data" also deletes databases and files.
  - New project template "Student Records" (a list with add, edit and delete) and a new "SQLite database class" file type.
  - Needs Node.js 22.16 or newer. No extra package is used.

## 2026-12-29

- Upgraded the VS Code extension to **v3.1.0** with the same breakpoint debugger, shown in VS Code's own debug windows:
  - Click left of a line number for a breakpoint and press `F5` (no `launch.json` needed), use the bug button above the editor or on the phone, or `Ctrl+Alt+F5`.
  - Continue, step over, into and out, pause, restart, stop, run to cursor, conditional breakpoints, call stack, variables, watches, debug console, changing values, values under the mouse and at the ends of the lines.
  - Pauses on the line that would crash the app, or on every exception. Log messages and crashes also appear in the debug console.
  - "Run on save" does not restart an app that is being debugged.
  - The VS Code test now covers the debugger.
- Fixed a breakpoint on a line typed after the app was started: it jumped to the start of the class. It now stays and is marked as not active until the next start.
- Fixed a crash being written to Logcat twice.

- Project Studio has a breakpoint debugger:
  - Click a line number to add or remove a breakpoint; right-click it for a condition, to disable it or to run to that line. Breakpoints are kept per project and stay on their line while the code changes.
  - Start with the bug button or `Shift+F9`. `F9` continues, `F8` steps over, `F7` steps into, `Shift+F8` steps out, `Alt+F9` runs to the cursor, `Ctrl+F2` stops.
  - The Debug window shows the call stack, local variables, fields and lists, watches and all breakpoints. Values can be changed (`F2`), appear at the ends of the lines, and under the mouse.
  - The app also pauses on the line that would crash it. This can be switched to every exception or turned off.
  - The virtual phone shows that the app is paused, on which line, and has a Continue button.

- Added the breakpoint debugger engine (`studio/debug`): it talks to the running app over the Java debug protocol, on 127.0.0.1 only. It handles breakpoints with conditions, pausing on exceptions, stepping, run to line, the call stack, variables, watch expressions written in Java, and changing values. Apps started without debugging are not affected.

- JDKs older than 17 are now passed over, so an old JDK 8 or 11 on the computer no longer gets picked. The lesson page and Project Studio use the same search, and the server says so when no usable JDK is found.
- VS Code: APK, ZIP, screenshot and settings downloads all use VS Code's save dialog, followed by a message with a "show in folder" button.
- VS Code: files made by git or another program get code help right away.
- Fixed starting an app on a device when its first screen is in a different package than the app.
- Fixed `VSCODE_EKLENTI_KUR.bat` failing with "Code.exe is not recognized" when VS Code is on the `PATH`.
- The VS Code test now also covers code generation, `try/catch` wrapping, saving files, and tabs coming back after a restart.

- Upgraded the VS Code extension to **v3.0.0**: it now runs the same engine as Project Studio.
  - Java and XML code help from the real `android.jar`: completion with automatic imports, parameter hints, hover, go to definition, usages, rename across Java and XML, format, organise imports, generate, quick fixes and live errors. It also works for the lesson files.
  - The Project Studio designer, virtual phone and full studio open as VS Code panels and edit the open documents, so undo and unsaved changes stay in VS Code.
  - `build-vsix.js` builds the package with Node.js alone (`build-vsix.py` now calls it); `VSCODE_EKLENTI_KUR.bat` rebuilds the package before installing.
- The lesson page (`/`) now uses the Project Studio editor and code help (`public/lesson-editor.js`, `/api/lesson/<op>`) instead of its own small suggestion list. Exam mode still hides suggestions and live errors.
- Added `Projeye Çevir` / `To Project` on the lesson page: opens the current code and components as a full project.
- Fixed Project Studio previews: text no longer wraps by mistake in `RelativeLayout` and `ConstraintLayout`, views keep their size after a page reload, and the designer toolbar no longer gets cut off in narrow panels.
- Fixed the lesson page's top bar, tabs and status bar overlapping on narrow windows.
- The "missing id" quick fix now lists components before layouts.
- Added tests for the shared engine, the lesson page's code help and the VS Code extension (`vscode-extension/test/run.js`).

- Added **Project Studio** (`/studio`): a full Android project workspace in the browser that replaces Android Studio for everyday work.
  - Java editor with completion, signatures, hover, go to definition, find usages, rename, format, organise imports, generate, quick fixes and live errors. The language engine (`studio/lang`) compiles against the real `android.jar` of the installed Android SDK.
  - Layout designer: component palette, drag and drop, resize handles, component tree, attribute panel, blueprint, device sizes, and Code / Split / Design modes that stay in sync with the XML.
  - Virtual phone that keeps the app running between clicks (activities, dialogs, menus, lists, preferences), signed APK builds, device manager, Logcat, resource manager, local history, TODO and find in files.
  - Dockable tool windows, layout presets, themes, editor colours, toolbar and shortcuts can all be customised.
  - Projects live in `projeler/` (not tracked by git); any existing Android folder can be opened too.
- Extended the Android compatibility SDK (`android-sdk/src`) with a persistent app session, `android.content.res`, dialogs, pickers, handlers, timers, adapters and layouts.
- The server now rejects API calls from other websites and offers code help at `/api/lesson/<op>`.

- Added one-click Windows VS Code extension installer script (`VSCODE_EKLENTI_KUR.bat`) with automatic VS Code CLI path discovery for portable/school PCs.
- Upgraded the VS Code extension to **v2.0.0** (`0x10e.mobil-uygulamalar-lab@2.0.0`) as a full Android Studio-free VS Code Android IDE:
  - Added interactive **New Android Project Wizard** (`native-empty`, `native-multiscreen`, `native-notes`) plus **Add Activity** (auto-registers in `AndroidManifest.xml`), **Add Layout XML**, and **Add Java Class** commands (`vscode-extension/lib/projectManager.js`).
  - Added **Zero-Gradle Native Signed APK Builder** (`aapt2` + `javac` + `d8` + `zipalign` + `apksigner`, ~2.6 s real `.apk` builds) with automatic **Gradle (`gradlew assembleDebug`)** fallback and VS Code Problems diagnostic mapping (`vscode-extension/lib/apkBuilder.js`, `vscode-extension/lib/sdkLocator.js`).
  - Added **ADB Device & AVD Emulator Manager** sidebar view with 1-click APK deploy (`Ctrl+Alt+D`), emulator launcher, Wireless ADB (`IP:Port`), live device Logcat streaming, device screenshot capture, and Environment Doctor (`vscode-extension/lib/adbManager.js`).
  - Added two-way **`res/layout/*.xml` live parser & preview** (`vscode-extension/lib/xmlLayout.js`), XML & Java Android IntelliSense (`R.id.*`, `R.layout.*`, `R.string.*`, `android:*`), and multi-file project execution in the ~150 ms Virtual Phone Simulator (`Intent` multi-screen navigation, `SharedPreferences`, `AlertDialog`, `ImageView`, `RadioGroup`, `Spinner`).

## 2026-12-28

- Removed temporary `docs/_frames.txt` artifact before open-source publishing.
- Added instant TR / EN multi-language support (`public/i18n.js` + status bar toggle & customization switcher), MIT `LICENSE`, animated SVG hero banner (`docs/banner.svg`), animated GIF showcase (`docs/demo.gif`), real UI screenshots (`docs/screenshots/`), and visual open-source `README.md`.
- Added **Adım İzle** step-by-step Java loop & branch execution tracer (`/api/run` `trace: true` safe instrumentation, playback controls, live variable watch chips, and synchronized editor line highlight), **Çıktı & Hata Testi** (10-question MEB Unit 4 & 5 paper-exam output/bug quiz), expanded Android compatibility SDK (`ListView`, `ArrayAdapter`, `AdapterView`, `ProgressBar`, `SeekBar`, `android.R`), 2 new textbook examples (`u5_11_listview_isim_listesi.java`, `u4_15_progressbar_dongu_ilerleme.java` — 27 total), and synced the VS Code extension to v1.2.0 (`0x10e.mobil-uygulamalar-lab@1.2.0`).
- Upgraded the VS Code extension to v1.1.0 (`0x10e.mobil-uygulamalar-lab@1.1.0`): added the **Kod Önizleme** tab (peek any of the 25 examples with Java syntax highlighting or preview live auto-generated `findViewById` Java boilerplate with 1-click Copy & Apply directly into VS Code's active editor), inline `$(eye)` preview buttons on sidebar examples, syntax-highlighted `XML` tab, and a `Canlı` live auto-run toggle while typing.
- Built and packaged a standalone VS Code extension (`vscode-extension/`, `0x10e.mobil-uygulamalar-lab` v1.0.0) with Activity Bar examples tree (25 MEB examples), widget inspector tree, side-by-side squircle Virtual Android Phone webview (Toast, Logcat, live XML), native Java diagnostics (compile errors & exam warnings), Java Android completions/snippets, and `Ctrl+Alt+R` instant execution.
- Added workspace layout & menu customization: 3-icon topbar Panel Dock (`Ctrl+B` sidebar, `Ctrl+J` console, `Alt+P` virtual phone), drag-resizable sidebar width, 4 layout presets (`Standart`, `Odak`, `Editör`, `Ters` side-swap), and a 3-tab `Düzen & Tema` popover (`Görünüm`, `Düzen`, `Üst Menü`) with individual toggles for every panel and topbar menu item persisted in `localStorage`.
- Added 10 new Unit 4 & Unit 5 exam examples (25 total): nested `if` license/discount & 3-number comparison, nested `for` multiplication table & star triangles, `for` + `break`/`continue` prime checker, 3-button odd/even/all counters, arrays + `for` grade analysis, `ElektrikliCihaz` class, parameterized discount method with nested `if`, and `Arac -> Otomobil/Kamyon` `super` inheritance.
- Added Android Java IntelliSense autocomplete (`Ctrl+Space` and `.` triggers for `Toast`, `Log`, `Integer`, `View`, `R.id.*`, and live phone widgets), auto-closing brackets/quotes, smart Enter indentation, active line highlight with line/column status bar, and Java code auto-formatter (`Biçimlendir` / `Ctrl+Shift+F`).
- Expanded `Sınav Pratiği` to 8 MEB Unit 4 & Unit 5 exam drills with automated multi-case grading (`Cevabımı Kontrol Et`), persistent progress tracker (`0/8`), `Sınav Modu` focus toggle, drag-and-drop widget reordering, click-to-dismiss Toasts, and a `Ctrl+K` Command Palette.
- Added live `activity_main.xml` generator tab and full-width `Önizleme` tab (peek any example without overwriting your code, plus auto-generated `findViewById` + `onClick` Java boilerplate with one-click apply).
- Added a full visual `Bileşenler` screen designer and Property Inspector (`android:id`, `text`, `hint`, `onClick`, reorder up/down, duplicate, delete, insert `findViewById`, insert `onClick` method) plus clicking `R.id.*` on the phone to edit.
- Added persistent UI customization popover (`Görünüm`): 4 themes (`Grafit`, `Android`, `Kâğıt`, `Siyah`), 5 accent & Material You phone colors, 3 corner presets (`Keskin`, `Squircle`, `Yumuşak`), editor font-size slider, live auto-run toggle, and tip visibility toggle.
- Added `Sınav Pratiği` interactive exam drill cards and custom example persistence (`/api/examples/save`, `/api/examples/delete`).

## 2026-12-27

- Redesigned the web IDE with true CSS squircle geometry (`corner-shape: squircle`), floating studio panes, `IBM Plex Sans` + `JetBrains Mono` typography, live Java syntax highlighting, error line indicators, resizable console, quick-insert snippet toolbar, dark/light virtual phone theme toggle, and animated Material 3 switches/checkboxes.
- Added standalone Android Java compatibility SDK (`android.widget.*`, `android.view.View`, `android.util.Log`, `android.os.Bundle`, `androidx.appcompat.app.AppCompatActivity`, `com.lab.LabHost`, `com.lab.LabRunner`).
- Added 15 Unit 4 & Unit 5 exam practice examples in `ornekler/` and printable study guide `SINAV_CALISMA.md`.
- Built local Node.js Java compiler/execution server (`server.js`), one-click Windows launcher (`BASLAT.bat`), and live web IDE with virtual Android phone simulator (`public/`).
