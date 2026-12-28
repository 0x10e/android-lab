# Changelog

## 2026-12-28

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
