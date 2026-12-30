function getPhoneWebviewHtml(nonce, L) {
    return `<!DOCTYPE html>
<html lang="${L('tr', 'en')}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';" />
<title>Android Lab</title>
<style>
  :root {
    --bg: var(--vscode-editor-background, #121720);
    --surface: var(--vscode-sideBar-background, #181f2c);
    --border: var(--vscode-panel-border, rgba(255,255,255,0.1));
    --text: var(--vscode-editor-foreground, #edf2f8);
    --muted: var(--vscode-descriptionForeground, #8c9bb0);
    --accent: #2bd987;
    --accent-ink: #041d11;
    --danger: #f46669;
    --amber: #f3bb52;
    --sky: #5cb6ff;
    --mono: var(--vscode-editor-font-family, "Cascadia Code", Consolas, monospace);
    --ui: var(--vscode-font-family, "Segoe UI", system-ui, sans-serif);
    --ease: cubic-bezier(0.16, 1, 0.3, 1);
    --tok-kw: #86b3ff;
    --tok-type: #4ce3a1;
    --tok-str: #f6c47f;
    --tok-num: #f5937e;
    --tok-ann: #f4cd6b;
    --tok-cmt: #73849c;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 12px;
    background: var(--bg);
    color: var(--text);
    font-family: var(--ui);
    font-size: 13px;
    display: flex;
    flex-direction: column;
    gap: 9px;
    min-height: 100vh;
  }
  .toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .tabs {
    display: inline-flex;
    background: rgba(0,0,0,0.22);
    border: 1px solid var(--border);
    border-radius: 13px;
    corner-shape: squircle;
    padding: 3px;
    gap: 2px;
  }
  .tab {
    border: none;
    background: transparent;
    color: var(--muted);
    padding: 5px 10px;
    border-radius: 9px;
    corner-shape: squircle;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    font-family: inherit;
  }
  .tab.active {
    background: rgba(255,255,255,0.11);
    color: var(--text);
  }
  .actions { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .btn {
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    border-radius: 10px;
    corner-shape: squircle;
    padding: 5px 10px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    font-family: inherit;
  }
  .btn:hover { filter: brightness(1.12); }
  .btn.live-on {
    background: rgba(43,217,135,0.16);
    border-color: var(--accent);
    color: var(--accent);
  }
  .btn-primary {
    background: var(--accent);
    border-color: transparent;
    color: var(--accent-ink);
    font-weight: 700;
  }
  .btn-sky {
    background: rgba(92,182,255,0.16);
    border-color: rgba(92,182,255,0.45);
    color: var(--sky);
  }
  .project-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    padding: 7px 11px;
    border-radius: 12px;
    corner-shape: squircle;
    background: rgba(43,217,135,0.08);
    border: 1px solid rgba(43,217,135,0.28);
    font-size: 12px;
  }
  .project-meta {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .pkg-badge {
    font-family: var(--mono);
    font-size: 11px;
    color: var(--accent);
    background: rgba(0,0,0,0.28);
    padding: 2px 7px;
    border-radius: 7px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .status-strip {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    font-size: 12px;
    color: var(--muted);
    padding: 6px 10px;
    border-radius: 12px;
    corner-shape: squircle;
    background: var(--surface);
    border: 1px solid var(--border);
  }
  .status-ok { color: var(--accent); font-weight: 600; }
  .status-err { color: var(--danger); font-weight: 600; }
  .view { display: none; flex-direction: column; gap: 10px; align-items: center; flex: 1; }
  .view.active { display: flex; }

  /* Squircle Android Phone Chassis */
  .phone {
    --p-screen: #f4f7f6;
    --p-card: #ffffff;
    --p-card-soft: #e7efec;
    --p-ink: #111b18;
    --p-muted: #4b5d57;
    --p-border: #d4e0dc;
    --p-primary: #106949;
    --p-bar: #0e6042;
    --p-status: #0a4c34;
    width: 100%;
    max-width: 348px;
    height: 540px;
    border-radius: 44px;
    corner-shape: squircle;
    border: 6px solid #263042;
    outline: 1px solid rgba(255,255,255,0.14);
    box-shadow: 0 16px 36px rgba(0,0,0,0.38);
    background: var(--p-screen);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    position: relative;
  }
  .phone.dark {
    --p-screen: #12171c;
    --p-card: #1b222a;
    --p-card-soft: #1f2831;
    --p-ink: #eef4f2;
    --p-muted: #8fa39d;
    --p-border: #2a3640;
    --p-primary: #2bd987;
    --p-bar: #16221f;
    --p-status: #111b18;
  }
  .p-status {
    padding: 8px 22px;
    background: var(--p-status);
    color: #ecfff7;
    font-size: 11.5px;
    font-weight: 600;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .p-cam { width: 12px; height: 12px; border-radius: 50%; background: #070a0d; }
  .p-appbar {
    padding: 10px 14px;
    background: var(--p-bar);
    color: #fff;
    font-size: 13px;
    font-weight: 700;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }
  .p-appbar-left {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }
  .p-back-btn {
    border: none;
    background: rgba(255,255,255,0.18);
    color: #fff;
    border-radius: 8px;
    width: 24px;
    height: 24px;
    cursor: pointer;
    font-weight: 700;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .p-tag {
    font-size: 11px;
    padding: 2px 9px;
    border-radius: 99px;
    background: rgba(5,20,14,0.42);
    white-space: nowrap;
  }
  .p-screen {
    flex: 1;
    padding: 14px;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 11px;
    color: var(--p-ink);
  }
  .p-nav { height: 22px; display: flex; align-items: center; justify-content: center; }
  .p-nav span { width: 96px; height: 4px; border-radius: 99px; background: var(--p-muted); opacity: 0.4; }
  .a-field { display: flex; flex-direction: column; gap: 4px; }
  .a-id { font-family: var(--mono); font-size: 11px; color: var(--p-muted); }
  .a-edit {
    width: 100%;
    border: 1.5px solid var(--p-border);
    background: var(--p-card);
    color: var(--p-ink);
    border-radius: 15px;
    corner-shape: squircle;
    padding: 9px 12px;
    font-size: 13px;
    font-family: inherit;
  }
  .a-edit:focus { outline: none; border-color: var(--p-primary); }
  .a-tv {
    background: var(--p-card-soft);
    border: 1px solid var(--p-border);
    color: var(--p-ink);
    border-radius: 15px;
    corner-shape: squircle;
    padding: 11px 13px;
    font-size: 13px;
    line-height: 1.48;
    white-space: pre-wrap;
    word-break: break-word;
  }
  .a-btn {
    width: 100%;
    border: none;
    border-radius: 15px;
    corner-shape: squircle;
    padding: 11px 14px;
    background: var(--p-primary);
    color: #fff;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    font-family: inherit;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .phone.dark .a-btn { color: #041d11; }
  .a-btn-fn { font-family: var(--mono); font-size: 11px; font-weight: 500; opacity: 0.86; }
  .a-sw-row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    background: var(--p-card);
    border: 1.5px solid var(--p-border);
    border-radius: 15px;
    corner-shape: squircle;
    padding: 9px 12px;
    cursor: pointer;
  }
  .m3-sw { position: relative; width: 44px; height: 24px; }
  .m3-sw input { opacity: 0; width: 0; height: 0; position: absolute; }
  .m3-track { position: absolute; inset: 0; border-radius: 99px; background: var(--p-border); transition: background 180ms var(--ease); }
  .m3-thumb { position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff; transition: transform 180ms var(--ease); }
  .m3-sw input:checked + .m3-track { background: var(--p-primary); }
  .m3-sw input:checked + .m3-track .m3-thumb { transform: translateX(20px); }
  .a-img {
    height: 96px;
    border-radius: 15px;
    corner-shape: squircle;
    border: 1.5px dashed var(--p-border);
    background: var(--p-card-soft);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--p-muted);
    font-size: 12px;
    font-weight: 600;
  }
  .a-gone { display: none !important; }
  .a-inv { opacity: 0.16; pointer-events: none; }

  /* AlertDialog inside Virtual Phone */
  .dialog-backdrop {
    position: absolute;
    inset: 0;
    background: rgba(0,0,0,0.52);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    z-index: 20;
  }
  .dialog-card {
    width: 100%;
    background: var(--p-card);
    color: var(--p-ink);
    border-radius: 22px;
    corner-shape: squircle;
    padding: 16px;
    box-shadow: 0 14px 32px rgba(0,0,0,0.4);
    border: 1px solid var(--p-border);
  }
  .dialog-title { font-size: 15px; font-weight: 700; margin-bottom: 6px; }
  .dialog-msg { font-size: 13px; color: var(--p-muted); margin-bottom: 14px; white-space: pre-wrap; }
  .dialog-actions { display: flex; justify-content: flex-end; gap: 8px; }
  .dialog-btn {
    border: none;
    background: transparent;
    color: var(--p-primary);
    font-weight: 700;
    font-size: 12.5px;
    padding: 6px 12px;
    border-radius: 9px;
    cursor: pointer;
    font-family: inherit;
  }

  .toast-stage {
    position: absolute;
    left: 14px;
    right: 14px;
    bottom: 30px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    align-items: center;
    z-index: 10;
  }
  .toast-pill {
    background: rgba(16, 22, 30, 0.94);
    color: #f4f8fb;
    border: 1px solid rgba(255,255,255,0.12);
    padding: 9px 15px;
    border-radius: 18px;
    corner-shape: squircle;
    font-size: 12.5px;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    cursor: pointer;
    box-shadow: 0 8px 22px rgba(0,0,0,0.34);
    animation: pop 220ms var(--ease);
  }
  .toast-dot { width: 8px; height: 8px; border-radius: 3px; corner-shape: squircle; background: var(--accent); }
  @keyframes pop { from { opacity: 0; transform: translateY(8px) scale(0.96); } to { opacity: 1; transform: translateY(0) scale(1); } }

  .panel-box {
    width: 100%;
    max-width: 348px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 16px;
    corner-shape: squircle;
    padding: 10px 12px;
  }
  .panel-title { font-size: 12px; font-weight: 700; margin-bottom: 6px; display: flex; justify-content: space-between; }
  .list { display: flex; flex-direction: column; gap: 5px; max-height: 128px; overflow-y: auto; }
  .toast-row { font-size: 12px; padding: 6px 8px; border-radius: 9px; background: rgba(0,0,0,0.2); display: flex; justify-content: space-between; gap: 8px; }
  .err-box { width: 100%; padding: 10px 12px; border-radius: 13px; corner-shape: squircle; background: rgba(244,102,105,0.14); color: #ffa8aa; font-size: 12px; white-space: pre-wrap; font-family: var(--mono); }
  .warn-box { width: 100%; padding: 9px 12px; border-radius: 13px; corner-shape: squircle; background: rgba(243,187,82,0.14); color: #fbe1aa; font-size: 12px; }
  .log-row { display: grid; grid-template-columns: 24px 96px 1fr; gap: 6px; padding: 5px 6px; font-family: var(--mono); font-size: 11.5px; border-bottom: 1px solid rgba(255,255,255,0.05); width: 100%; }
  .lvl-I { color: var(--accent); font-weight: 700; }
  .lvl-D { color: var(--sky); font-weight: 700; }
  .lvl-W { color: var(--amber); font-weight: 700; }
  .lvl-E { color: var(--danger); font-weight: 700; }

  .preview-bar {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }
  .select-box {
    flex: 1;
    min-width: 160px;
    background: var(--surface);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: 10px;
    corner-shape: squircle;
    padding: 6px 9px;
    font-size: 12px;
    font-family: inherit;
  }
  pre.code-box {
    width: 100%;
    flex: 1;
    min-height: 440px;
    margin: 0;
    padding: 13px 14px;
    border-radius: 16px;
    corner-shape: squircle;
    background: var(--surface);
    border: 1px solid var(--border);
    font-family: var(--mono);
    font-size: 12.5px;
    line-height: 1.58;
    overflow: auto;
    white-space: pre;
  }
  .tok-kw { color: var(--tok-kw); font-weight: 500; }
  .tok-type { color: var(--tok-type); }
  .tok-str { color: var(--tok-str); }
  .tok-num { color: var(--tok-num); }
  .tok-ann { color: var(--tok-ann); }
  .tok-cmt { color: var(--tok-cmt); font-style: italic; }
  .hidden { display: none !important; }
</style>
</head>
<body>
  <div class="toolbar">
    <div class="tabs">
      <button class="tab active" data-t="phone" type="button">${L("Telefon</button>", "Phone</button>")}
      <button class="tab" data-t="preview" type="button">${L("Kod Önizleme", "Code Preview")}</button>
      <button class="tab" data-t="xml" type="button">XML</button>
      <button class="tab" data-t="logcat" type="button">Logcat <span id="logCnt"></span></button>
    </div>
    <div class="actions">
      <button class="btn" id="liveBtn" type="button" title="${L("Yazarken otomatik çalıştır ve önizle", "Run while typing")}">${L("Canlı: Kapalı", "Live: Off")}</button>
      <button class="btn" id="themeBtn" type="button">${L("Tema", "Theme")}</button>
      <button class="btn" id="addBtn" type="button">${L("+ Bileşen", "+ View")}</button>
      <button class="btn btn-primary" id="runBtn" type="button">${L("▶ Çalıştır", "▶ Run")}</button>
    </div>
  </div>

  <!-- Android Project Quick Build & Deploy Strip -->
  <div id="projectBar" class="project-bar hidden">
    <div class="project-meta">
      <strong id="projectName">AndroidApp</strong>
      <span class="pkg-badge" id="projectPkg">com.example.app</span>
    </div>
    <div class="actions">
      <button class="btn" id="buildApkBtn" type="button" title="${L("Gerçek imzalı APK derle (Ctrl+Alt+B)", "Build a signed APK (Ctrl+Alt+B)")}">${L("APK Derle", "Build APK")}</button>
      <button class="btn btn-sky" id="deployApkBtn" type="button" title="${L("APK derle ve bağlı cihaza / emülatöre kur (Ctrl+Alt+D)", "Build the APK and install it on a device (Ctrl+Alt+D)")}">${L("Cihaza Kur", "Install")}</button>
    </div>
  </div>

  <div class="status-strip">
    <span id="fileName">MainActivity.java</span>
    <span id="statusText"${L(">Hazır<", ">Ready<")}/span>
  </div>

  <div id="alertsArea" style="width:100%;display:flex;flex-direction:column;gap:6px;"></div>

  <!-- Tab 1: Virtual Android Phone -->
  <div id="v-phone" class="view active">
    <div class="phone" id="phone">
      <div class="p-status">
        <span id="clock">20:48</span>
        <span class="p-cam"></span>
        <span>5G 100%</span>
      </div>
      <div class="p-appbar">
        <div class="p-appbar-left">
          <button id="backBtn" class="p-back-btn hidden" type="button" title="${L("Önceki Activity'ye dön", "Back to the previous Activity")}">←</button>
          <span id="appTitle">Android Lab</span>
        </div>
        <span class="p-tag" id="modeTag">Activity</span>
      </div>
      <div class="p-screen" id="screen"></div>
      <div class="toast-stage" id="toastStage"></div>
      <div id="dialogOverlay" class="dialog-backdrop hidden"></div>
      <div class="p-nav"><span></span></div>
    </div>

    <div class="panel-box">
      <div class="panel-title"><span>${L("Son Toast Mesajları", "Recent Toasts")}</span><span id="toastCnt" style="color:var(--muted)">0</span></div>
      <div class="list" id="toastHist"></div>
    </div>
  </div>

  <!-- Tab 2: Code Preview -->
  <div id="v-preview" class="view" style="align-items:stretch;">
    <div class="preview-bar">
      <div class="tabs">
        <button class="tab active" id="pModePeekBtn" type="button">${L("Örnek Kodu Önizle", "Preview an Example")}</button>
        <button class="tab" id="pModeBoilerBtn" type="button">${L("Otomatik Java İskeleti", "Generated Java Code")}</button>
      </div>
      <div class="actions">
        <button class="btn" id="copyPreviewBtn" type="button">${L("Kopyala</button>\n        <button class=\"btn btn-primary\" id=\"applyPreviewBtn\"", "Copy</button>\n        <button class=\"btn btn-primary\" id=\"applyPreviewBtn\"")} type="button">${L("VS Code Editörüne Uygula", "Copy to the Editor")}</button>
      </div>
    </div>

    <div id="peekSelectRow" class="preview-bar">
      <select id="peekSelect" class="select-box" aria-label="${L("Önizlenecek örnek", "Example to preview")}"></select>
    </div>

    <pre class="code-box" id="previewCodeBox"></pre>
  </div>

  <!-- Tab 3: Live Android XML Layout -->
  <div id="v-xml" class="view" style="align-items:stretch;">
    <div class="preview-bar">
      <span id="xmlHintLabel" style="color:var(--muted);font-size:12px;">${L("Bileşenlere göre anlık oluşturulan activity_main.xml", "activity_main.xml generated from the views")}</span>
      <button class="btn btn-primary" id="copyXmlBtn" type="button">${L("XML Kopyala", "Copy XML")}</button>
    </div>
    <pre class="code-box" id="xmlCode"></pre>
  </div>

  <!-- Tab 4: Logcat (Simulator + Real ADB Device) -->
  <div id="v-logcat" class="view" style="align-items:stretch;">
    <div class="preview-bar">
      <span style="color:var(--muted);font-size:12px;">${L("Simülatör &amp; Cihaz Logcat", "Logcat of the virtual phone and the device")}</span>
      <button class="btn" id="clearLogsBtn" type="button">${L("Temizle", "Clear")}</button>
    </div>
    <div id="logList" style="width:100%;"></div>
  </div>

<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const L = (tr, en) => ('${L('tr', 'en')}' === 'en' ? en : tr);
  let widgets = [];
  let examples = [];
  let toastHistory = [];
  let logLines = [];
  let phoneDark = false;
  let liveMode = false;
  let previewSubMode = 'peek';
  let currentRawPreview = '';
  let currentRawXml = '';
  let customXmlOverride = '';

  const JAVA_KW = new Set(['abstract','boolean','break','byte','case','catch','char','class','continue','default','do','double','else','extends','false','final','finally','float','for','if','implements','import','instanceof','int','interface','long','new','null','package','private','protected','public','return','short','static','super','switch','this','throw','throws','true','try','void','while']);
  const JAVA_TYPES = new Set(['AppCompatActivity','Activity','Bundle','View','Context','Intent','SharedPreferences','AlertDialog','Toast','EditText','TextView','Button','Switch','CheckBox','RadioButton','RadioGroup','ListView','Spinner','ProgressBar','SeekBar','ImageView','CompoundButton','ArrayAdapter','AdapterView','Log','Color','String','StringBuilder','Integer','Double','Boolean','System','Math','R','MainActivity','OnClickListener','OnCheckedChangeListener']);

  const esc = s => String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

  function highlightJava(code) {
    const re = /(\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/|"(?:\\\\.|[^"\\\\])*"|'(?:\\\\.|[^'\\\\])*'|@[A-Za-z_][A-Za-z0-9_]*|\\b\\d+(?:\\.\\d+)?[fFdDlL]?\\b|\\b[A-Za-z_][A-Za-z0-9_]*\\b)/g;
    let out = '', last = 0, m;
    while ((m = re.exec(code)) !== null) {
      if (m.index > last) out += esc(code.slice(last, m.index));
      const t = m[0];
      if (t.startsWith('//') || t.startsWith('/*')) out += '<span class="tok-cmt">' + esc(t) + '</span>';
      else if (t.startsWith('"') || t.startsWith("'")) out += '<span class="tok-str">' + esc(t) + '</span>';
      else if (t.startsWith('@')) out += '<span class="tok-ann">' + esc(t) + '</span>';
      else if (/^\\d/.test(t)) out += '<span class="tok-num">' + esc(t) + '</span>';
      else if (JAVA_KW.has(t)) out += '<span class="tok-kw">' + esc(t) + '</span>';
      else if (JAVA_TYPES.has(t) || /^[A-Z][A-Za-z0-9_]*$/.test(t)) out += '<span class="tok-type">' + esc(t) + '</span>';
      else out += esc(t);
      last = re.lastIndex;
    }
    if (last < code.length) out += esc(code.slice(last));
    return out;
  }

  function highlightXml(xml) {
    const re = /(<!--[\\s\\S]*?-->|<\\/?[A-Za-z0-9_.:-]+|\\/>|>|[A-Za-z0-9_:-]+(?==)|"[^"]*")/g;
    let out = '', last = 0, m;
    while ((m = re.exec(xml)) !== null) {
      if (m.index > last) out += esc(xml.slice(last, m.index));
      const t = m[0];
      if (t.startsWith('<!--')) out += '<span class="tok-cmt">' + esc(t) + '</span>';
      else if (t.startsWith('<') || t === '>' || t === '/>') out += '<span class="tok-kw">' + esc(t) + '</span>';
      else if (t.startsWith('"')) out += '<span class="tok-str">' + esc(t) + '</span>';
      else out += '<span class="tok-type">' + esc(t) + '</span>';
      last = re.lastIndex;
    }
    if (last < xml.length) out += esc(xml.slice(last));
    return out;
  }

  function setTab(name) {
    document.querySelectorAll('.toolbar .tab').forEach(b => b.classList.toggle('active', b.dataset.t === name));
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'v-' + name));
    if (name === 'preview') renderPreviewCode();
  }
  document.querySelectorAll('.toolbar .tab').forEach(b => b.addEventListener('click', () => setTab(b.dataset.t)));

  document.getElementById('pModePeekBtn').addEventListener('click', () => { previewSubMode = 'peek'; updatePreviewTabs(); });
  document.getElementById('pModeBoilerBtn').addEventListener('click', () => { previewSubMode = 'boiler'; updatePreviewTabs(); });
  document.getElementById('peekSelect').addEventListener('change', renderPreviewCode);
  document.getElementById('backBtn').addEventListener('click', () => vscode.postMessage({ type: 'navBack' }));
  document.getElementById('buildApkBtn').addEventListener('click', () => vscode.postMessage({ type: 'buildApk' }));
  document.getElementById('deployApkBtn').addEventListener('click', () => vscode.postMessage({ type: 'buildAndDeploy' }));
  document.getElementById('clearLogsBtn').addEventListener('click', () => { logLines = []; renderLogs(); });

  function updatePreviewTabs() {
    document.getElementById('pModePeekBtn').classList.toggle('active', previewSubMode === 'peek');
    document.getElementById('pModeBoilerBtn').classList.toggle('active', previewSubMode === 'boiler');
    document.getElementById('peekSelectRow').classList.toggle('hidden', previewSubMode !== 'peek');
    renderPreviewCode();
  }

  function buildXml(ws) {
    const lines = ['<?xml version="1.0" encoding="utf-8"?>', '<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"', '    android:layout_width="match_parent"', '    android:layout_height="match_parent"', '    android:orientation="vertical"', '    android:padding="16dp">', ''];
    for (const w of ws) {
      lines.push('    <' + w.type);
      lines.push('        android:id="@+id/' + w.id + '"');
      lines.push('        android:layout_width="match_parent"');
      lines.push('        android:layout_height="wrap_content"');
      if (w.type === 'EditText' && w.hint) lines.push('        android:hint="' + w.hint + '"');
      if (w.text) lines.push('        android:text="' + w.text + '"');
      if ((w.type === 'Switch' || w.type === 'CheckBox') && w.checked) lines.push('        android:checked="true"');
      if (w.type === 'Button' && w.onClick) lines.push('        android:onClick="' + w.onClick + '"');
      lines.push('        android:layout_marginBottom="12dp" />', '');
    }
    lines.push('</LinearLayout>');
    return lines.join('\\n');
  }

  function buildJavaBoilerplate(ws) {
    const imps = new Set(['android.app.Activity','android.os.Bundle','android.view.View','android.widget.Toast']);
    for (const w of ws) imps.add('android.widget.' + w.type);
    const lines = [...imps].sort().map(i => 'import ' + i + ';');
    lines.push('', 'public class MainActivity extends Activity {');
    for (const w of ws) lines.push('    ' + w.type + ' ' + w.id + ';');
    lines.push('', '    @Override', '    protected void onCreate(Bundle savedInstanceState) {', '        super.onCreate(savedInstanceState);', '        setContentView(R.layout.activity_main);');
    for (const w of ws) lines.push('        ' + w.id + ' = findViewById(R.id.' + w.id + ');');
    lines.push('    }');
    const seen = new Set();
    for (const w of ws) {
      if (w.type === 'Button' && w.onClick && !seen.has(w.onClick)) {
        seen.add(w.onClick);
        lines.push('', '    public void ' + w.onClick + '(View view) {', '        Toast.makeText(this, "' + (w.text || w.onClick) + ' + L(' tıklandı', ' clicked') + '", Toast.LENGTH_SHORT).show();', '    }');
      }
    }
    lines.push('}');
    return lines.join('\\n');
  }

  function renderPreviewCode() {
    if (previewSubMode === 'peek') {
      const selId = document.getElementById('peekSelect').value;
      const ex = examples.find(e => e.id === selId) || examples[0];
      currentRawPreview = ex ? (ex.code || '') : L('// Örnek bulunamadı', '// There is no example');
    } else {
      currentRawPreview = buildJavaBoilerplate(widgets);
    }
    document.getElementById('previewCodeBox').innerHTML = highlightJava(currentRawPreview);
  }

  document.getElementById('copyPreviewBtn').addEventListener('click', () => {
    navigator.clipboard.writeText(currentRawPreview);
    document.getElementById('statusText').className = 'status-ok';
    document.getElementById('statusText').textContent = L('Kod kopyalandı', 'Code copied');
  });

  document.getElementById('applyPreviewBtn').addEventListener('click', () => {
    vscode.postMessage({ type: 'applyCode', code: currentRawPreview });
  });

  document.getElementById('runBtn').addEventListener('click', () => vscode.postMessage({ type: 'run', action: 'RUN', widgets }));
  document.getElementById('addBtn').addEventListener('click', () => vscode.postMessage({ type: 'addWidget' }));
  document.getElementById('liveBtn').addEventListener('click', () => {
    liveMode = !liveMode;
    const b = document.getElementById('liveBtn');
    b.classList.toggle('live-on', liveMode);
    b.textContent = liveMode ? L('Canlı: Açık', 'Live: On') : L('Canlı: Kapalı', 'Live: Off');
    vscode.postMessage({ type: 'setLiveMode', enabled: liveMode });
  });
  document.getElementById('themeBtn').addEventListener('click', () => {
    phoneDark = !phoneDark;
    document.getElementById('phone').classList.toggle('dark', phoneDark);
  });
  document.getElementById('copyXmlBtn').addEventListener('click', () => {
    navigator.clipboard.writeText(currentRawXml);
    document.getElementById('statusText').className = 'status-ok';
    document.getElementById('statusText').textContent = L('XML kopyalandı', 'XML copied');
  });

  function renderDialogs(dialogs) {
    const ov = document.getElementById('dialogOverlay');
    if (!dialogs || !dialogs.length) {
      ov.classList.add('hidden');
      ov.innerHTML = '';
      return;
    }
    const d = dialogs[dialogs.length - 1];
    ov.innerHTML = '<div class="dialog-card">'
      + (d.title ? '<div class="dialog-title">' + esc(d.title) + '</div>' : '')
      + '<div class="dialog-msg">' + esc(d.message || '') + '</div>'
      + '<div class="dialog-actions">'
      + (d.negative ? '<button class="dialog-btn" id="dlgNeg" type="button">' + esc(d.negative) + '</button>' : '')
      + '<button class="dialog-btn" id="dlgPos" type="button">' + esc(d.positive || L('Tamam', 'OK')) + '</button>'
      + '</div></div>';
    ov.classList.remove('hidden');
    const close = () => ov.classList.add('hidden');
    const p = document.getElementById('dlgPos');
    const n = document.getElementById('dlgNeg');
    if (p) p.addEventListener('click', close);
    if (n) n.addEventListener('click', close);
  }

  function renderPhone() {
    const scr = document.getElementById('screen');
    scr.innerHTML = '';
    currentRawXml = customXmlOverride || buildXml(widgets);
    document.getElementById('xmlCode').innerHTML = highlightXml(currentRawXml);
    if (previewSubMode === 'boiler') renderPreviewCode();

    if (!widgets.length) {
      scr.innerHTML = '<div class="a-tv">' + L('Ekranda bileşen yok. res/layout/*.xml düzenle, findViewById(R.id....) kullan veya "+ Bileşen" ile ekle.', 'The screen is empty. Edit res/layout/*.xml, use findViewById(R.id....) or add a view with "+ View".') + '</div>';
      return;
    }
    for (const w of widgets) {
      const f = document.createElement('div');
      f.className = 'a-field' + (w.visibility === 8 ? ' a-gone' : (w.visibility === 4 ? ' a-inv' : ''));
      f.innerHTML = '<div class="a-id">R.id.' + esc(w.id) + '</div>';
      if (w.type === 'EditText') {
        const inp = document.createElement('input');
        inp.className = 'a-edit';
        inp.value = w.text || '';
        inp.placeholder = w.hint || w.id;
        inp.addEventListener('input', () => { w.text = inp.value; vscode.postMessage({ type: 'syncWidgets', widgets }); });
        f.appendChild(inp);
      } else if (w.type === 'TextView') {
        const tv = document.createElement('div');
        tv.className = 'a-tv';
        tv.textContent = w.text || '';
        f.appendChild(tv);
      } else if (w.type === 'Button') {
        const btn = document.createElement('button');
        btn.className = 'a-btn';
        btn.type = 'button';
        btn.innerHTML = '<span>' + esc(w.text || w.id) + '</span><span class="a-btn-fn">' + esc(w.onClick ? w.onClick + '()' : 'onClick') + '</span>';
        btn.addEventListener('click', () => vscode.postMessage({ type: 'run', action: 'CLICK:' + w.id, widgets }));
        f.appendChild(btn);
      } else if (w.type === 'Switch' || w.type === 'CheckBox' || w.type === 'RadioButton') {
        const row = document.createElement('label');
        row.className = 'a-sw-row';
        row.innerHTML = '<span>' + esc(w.text || w.id) + '</span><span class="m3-sw"><input type="checkbox" ' + (w.checked ? 'checked' : '') + '/><span class="m3-track"><span class="m3-thumb"></span></span></span>';
        const chk = row.querySelector('input');
        chk.addEventListener('change', () => { w.checked = chk.checked; vscode.postMessage({ type: 'run', action: 'TOGGLE:' + w.id, widgets }); });
        f.appendChild(row);
      } else if (w.type === 'ListView') {
        const box = document.createElement('div');
        box.style.cssText = 'background:var(--p-card);border:1.5px solid var(--p-border);border-radius:15px;overflow:hidden;';
        const items = Array.isArray(w.items) ? w.items : [];
        if (!items.length) {
          box.innerHTML = '<div style="padding:10px 12px;color:var(--p-muted);font-size:12px;">' + L('Liste boş (çalıştırınca dolar)', 'The list is empty until you run the code') + '</div>';
        } else {
          items.forEach((it, pos) => {
            const r = document.createElement('button');
            r.type = 'button';
            r.style.cssText = 'width:100%;text-align:left;border:none;border-bottom:1px solid var(--p-border);background:transparent;color:var(--p-ink);padding:9px 12px;font-size:12.5px;cursor:pointer;display:flex;justify-content:space-between;';
            r.innerHTML = '<span>' + esc(it) + '</span><span style="color:var(--p-muted);font-family:var(--mono);font-size:11px;">#' + pos + '</span>';
            r.addEventListener('click', () => vscode.postMessage({ type: 'run', action: 'ITEMCLICK:' + w.id + ':' + pos, widgets }));
            box.appendChild(r);
          });
        }
        f.appendChild(box);
      } else if (w.type === 'Spinner') {
        const sel = document.createElement('select');
        sel.className = 'a-edit';
        const items = Array.isArray(w.items) && w.items.length ? w.items : [L('Seçenek 1', 'Option 1'), L('Seçenek 2', 'Option 2')];
        sel.innerHTML = items.map((it, idx) => '<option value="' + idx + '">' + esc(it) + '</option>').join('');
        sel.addEventListener('change', () => vscode.postMessage({ type: 'run', action: 'SELECT:' + w.id + ':' + sel.value, widgets }));
        f.appendChild(sel);
      } else if (w.type === 'ProgressBar') {
        const max = w.max > 0 ? w.max : 100;
        const prog = Math.max(0, Math.min(max, Number(w.progress) || 0));
        const pct = Math.round((prog / max) * 100);
        const pb = document.createElement('div');
        pb.style.cssText = 'background:var(--p-card);border:1.5px solid var(--p-border);border-radius:15px;padding:9px 12px;';
        pb.innerHTML = '<div style="display:flex;justify-content:space-between;font-size:12px;font-weight:600;margin-bottom:5px;"><span>' + L('İlerleme', 'Progress') + '</span><span>%' + pct + '</span></div><div style="height:9px;border-radius:99px;background:var(--p-border);overflow:hidden;"><div style="height:100%;width:' + pct + '%;background:var(--p-primary);border-radius:99px;"></div></div>';
        f.appendChild(pb);
      } else if (w.type === 'SeekBar') {
        const max = w.max > 0 ? w.max : 100;
        const prog = Math.max(0, Math.min(max, Number(w.progress) || 0));
        const box = document.createElement('div');
        box.style.cssText = 'background:var(--p-card);border:1.5px solid var(--p-border);border-radius:15px;padding:9px 12px;';
        box.innerHTML = '<div style="display:flex;justify-content:space-between;font-size:12px;font-weight:600;margin-bottom:4px;"><span>SeekBar</span><span>' + prog + '/' + max + '</span></div>';
        const rng = document.createElement('input');
        rng.type = 'range'; rng.min = '0'; rng.max = String(max); rng.value = String(prog);
        rng.style.width = '100%';
        rng.addEventListener('change', () => { w.progress = Number(rng.value); vscode.postMessage({ type: 'run', action: 'PROGRESS:' + w.id + ':' + rng.value, widgets }); });
        box.appendChild(rng);
        f.appendChild(box);
      } else if (w.type === 'ImageView') {
        const iv = document.createElement('div');
        iv.className = 'a-img';
        iv.textContent = 'ImageView · ' + (w.text || w.id);
        f.appendChild(iv);
      }
      scr.appendChild(f);
    }
  }

  function showToasts(toasts) {
    const stage = document.getElementById('toastStage');
    for (const t of (toasts || [])) {
      toastHistory.unshift({ text: t.text, duration: t.duration, time: new Date().toLocaleTimeString(L('tr-TR', 'en-GB'), { hour12: false }) });
      const p = document.createElement('div');
      p.className = 'toast-pill';
      p.innerHTML = '<span class="toast-dot"></span><span>' + esc(t.text) + '</span>';
      p.addEventListener('click', () => p.remove());
      stage.appendChild(p);
      setTimeout(() => p.remove(), t.duration === 'LONG' ? 3500 : 2200);
    }
    toastHistory = toastHistory.slice(0, 15);
    document.getElementById('toastCnt').textContent = toastHistory.length + L(' mesaj', ' messages');
    document.getElementById('toastHist').innerHTML = toastHistory.length
      ? toastHistory.map(t => '<div class="toast-row"><span>' + esc(t.text) + '</span><span style="color:var(--muted)">' + esc(t.time) + '</span></div>').join('')
      : '<div style="color:var(--muted);font-size:12px;">' + L('Henüz Toast mesajı yok.', 'No Toast messages yet.') + '</div>';
  }

  function renderLogs() {
    document.getElementById('logCnt').textContent = logLines.length ? '(' + logLines.length + ')' : '';
    document.getElementById('logList').innerHTML = logLines.length
      ? logLines.slice(-150).map(l => '<div class="log-row"><span class="lvl-' + esc(l.level) + '">' + esc(l.level) + '</span><span>' + esc(l.tag) + '</span><span>' + esc(l.message) + '</span></div>').join('')
      : '<div style="color:var(--muted);padding:8px;">' + L('Logcat boş.', 'Logcat is empty.') + '</div>';
  }

  window.addEventListener('message', (ev) => {
    const msg = ev.data;
    if (msg.type === 'examples') {
      examples = msg.examples || [];
      const sel = document.getElementById('peekSelect');
      sel.innerHTML = examples.map(ex => '<option value="' + esc(ex.id) + '">' + esc(ex.unit) + ' · ' + esc(ex.title) + '</option>').join('');
      document.getElementById('pModePeekBtn').classList.toggle('hidden', !examples.length);
      if (!examples.length) previewSubMode = 'boiler';
      updatePreviewTabs();
    } else if (msg.type === 'openPreview') {
      if (msg.exampleId && examples.length) {
        document.getElementById('peekSelect').value = msg.exampleId;
        previewSubMode = 'peek';
      }
      updatePreviewTabs();
      setTab('preview');
    } else if (msg.type === 'state') {
      if (typeof msg.phoneDark === 'boolean') {
        phoneDark = msg.phoneDark;
        document.getElementById('phone').classList.toggle('dark', phoneDark);
      }
      if (msg.fileName) document.getElementById('fileName').textContent = msg.fileName;
      if (msg.title) document.getElementById('appTitle').textContent = msg.title;
      if (msg.mode) {
        document.getElementById('modeTag').textContent =
          msg.mode === 'snippet' ? L('Hızlı Kod', 'Quick Code') : (msg.mode === 'xml' ? L('XML Canlı', 'Live XML') : 'Activity');
      }
      document.getElementById('backBtn').classList.toggle('hidden', !msg.canGoBack);
      customXmlOverride = typeof msg.rawXml === 'string' ? msg.rawXml : '';
      document.getElementById('xmlHintLabel').textContent = msg.xmlFileName
        ? (L('Gerçek proje dosyası: ', 'Project file: ') + msg.xmlFileName)
        : L('Bileşenlere göre anlık oluşturulan activity_main.xml', 'activity_main.xml generated from the views');

      const pBar = document.getElementById('projectBar');
      if (msg.project) {
        pBar.classList.remove('hidden');
        document.getElementById('projectName').textContent = msg.project.appName;
        document.getElementById('projectPkg').textContent = msg.project.packageName;
      } else {
        pBar.classList.add('hidden');
      }

      if (Array.isArray(msg.widgets)) {
        widgets = msg.widgets;
        renderPhone();
      }
    } else if (msg.type === 'running') {
      document.getElementById('statusText').className = '';
      document.getElementById('statusText').textContent = msg.label || L('Derleniyor...', 'Compiling...');
    } else if (msg.type === 'status') {
      const st = document.getElementById('statusText');
      st.className = msg.error ? 'status-err' : 'status-ok';
      st.textContent = msg.text || '';
    } else if (msg.type === 'deviceLog') {
      logLines.push({ level: msg.level || 'I', tag: msg.tag || 'ADB', message: msg.message || '' });
      if (logLines.length > 300) logLines = logLines.slice(-200);
      renderLogs();
    } else if (msg.type === 'result') {
      const r = msg.result;
      const st = document.getElementById('statusText');
      const alerts = document.getElementById('alertsArea');
      alerts.innerHTML = '';

      if (r.title) document.getElementById('appTitle').textContent = r.title;
      renderDialogs(r.dialogs || []);

      if (Array.isArray(r.views) && r.views.length) {
        const map = new Map(r.views.map(v => [v.id, v]));
        for (const w of widgets) {
          const u = map.get(w.id);
          if (u) {
            if (w.type !== 'Button') w.text = u.text;
            w.checked = u.checked;
            if (Array.isArray(u.items) && u.items.length) w.items = u.items;
            if (typeof u.progress === 'number') w.progress = u.progress;
            if (typeof u.max === 'number' && u.max > 0) w.max = u.max;
            w.visibility = u.visibility;
            w.enabled = u.enabled;
          }
        }
        renderPhone();
      }

      if (r.compileErrors && r.compileErrors.length) {
        st.className = 'status-err';
        st.textContent = L('Derleme hatası (', 'Compile error (') + r.durationMs + ' ms)';
        for (const e of r.compileErrors) {
          const d = document.createElement('div');
          d.className = 'err-box';
          d.textContent = (e.file ? e.file + ' ' : '') + L('Satır ', 'Line ') + e.line + ': ' + e.message + (e.hint ? L('\\nİpucu: ', '\\nHint: ') + e.hint : '');
          alerts.appendChild(d);
        }
      } else if (r.runtimeError) {
        st.className = 'status-err';
        st.textContent = L('Çalışma hatası', 'Runtime error');
        const d = document.createElement('div');
        d.className = 'err-box';
        d.textContent = r.runtimeError;
        alerts.appendChild(d);
      } else {
        st.className = 'status-ok';
        st.textContent = L('Çalıştı · ', 'Done · ') + r.durationMs + ' ms';
      }

      for (const w of (r.warnings || [])) {
        const d = document.createElement('div');
        d.className = 'warn-box';
        d.textContent = L('Uyarı: ', 'Warning: ') + w;
        alerts.appendChild(d);
      }

      showToasts(r.toasts);
      for (const l of (r.logs || [])) {
        logLines.push(l);
      }
      if (r.stdout && r.stdout.trim()) {
        logLines.push({ level: 'D', tag: 'System.out', message: r.stdout.trim() });
      }
      renderLogs();
    }
  });

  function tick() {
    document.getElementById('clock').textContent = new Date().toLocaleTimeString(L('tr-TR', 'en-GB'), { hour: '2-digit', minute: '2-digit' });
  }
  tick();
  setInterval(tick, 30000);
  showToasts([]);
  renderLogs();
  vscode.postMessage({ type: 'ready' });
</script>
</body>
</html>`;
}

module.exports = { getPhoneWebviewHtml };
