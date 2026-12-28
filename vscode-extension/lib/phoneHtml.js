function getPhoneWebviewHtml(nonce) {
    return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';" />
<title>Sanal Android Telefon</title>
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
    gap: 10px;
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
    background: rgba(0,0,0,0.2);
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
    padding: 5px 11px;
    border-radius: 9px;
    corner-shape: squircle;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    font-family: inherit;
  }
  .tab.active {
    background: rgba(255,255,255,0.1);
    color: var(--text);
  }
  .actions { display: flex; gap: 6px; align-items: center; }
  .btn {
    border: 1px solid var(--border);
    background: var(--surface);
    color: var(--text);
    border-radius: 10px;
    corner-shape: squircle;
    padding: 6px 11px;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    font-family: inherit;
  }
  .btn-primary {
    background: var(--accent);
    border-color: transparent;
    color: var(--accent-ink);
    font-weight: 700;
  }
  .status-strip {
    display: flex;
    justify-content: space-between;
    align-items: center;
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
  .view { display: none; flex-direction: column; gap: 10px; align-items: center; }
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
    max-width: 344px;
    height: 520px;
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
    padding: 10px 16px;
    background: var(--p-bar);
    color: #fff;
    font-size: 13px;
    font-weight: 700;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .p-tag {
    font-size: 11px;
    padding: 2px 9px;
    border-radius: 99px;
    background: rgba(5,20,14,0.42);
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
  .a-gone { display: none !important; }
  .a-inv { opacity: 0.16; pointer-events: none; }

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
    max-width: 344px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: 16px;
    corner-shape: squircle;
    padding: 10px 12px;
  }
  .panel-title { font-size: 12px; font-weight: 700; margin-bottom: 6px; display: flex; justify-content: space-between; }
  .list { display: flex; flex-direction: column; gap: 5px; max-height: 150px; overflow-y: auto; }
  .toast-row { font-size: 12px; padding: 6px 8px; border-radius: 9px; background: rgba(0,0,0,0.2); display: flex; justify-content: space-between; gap: 8px; }
  .err-box { width: 100%; padding: 10px 12px; border-radius: 13px; corner-shape: squircle; background: rgba(244,102,105,0.14); color: #ffa8aa; font-size: 12px; white-space: pre-wrap; font-family: var(--mono); }
  .warn-box { width: 100%; padding: 9px 12px; border-radius: 13px; corner-shape: squircle; background: rgba(243,187,82,0.14); color: #fbe1aa; font-size: 12px; }
  .log-row { display: grid; grid-template-columns: 24px 96px 1fr; gap: 6px; padding: 5px 6px; font-family: var(--mono); font-size: 11.5px; border-bottom: 1px solid rgba(255,255,255,0.05); width: 100%; }
  .lvl-I { color: var(--accent); font-weight: 700; }
  .lvl-D { color: var(--sky); font-weight: 700; }
  .lvl-W { color: var(--amber); font-weight: 700; }
  .lvl-E { color: var(--danger); font-weight: 700; }
  pre.xml-code { width: 100%; margin: 0; padding: 12px; border-radius: 14px; corner-shape: squircle; background: var(--surface); border: 1px solid var(--border); font-family: var(--mono); font-size: 12px; line-height: 1.55; overflow: auto; white-space: pre; }
</style>
</head>
<body>
  <div class="toolbar">
    <div class="tabs">
      <button class="tab active" data-t="phone" type="button">Telefon</button>
      <button class="tab" data-t="logcat" type="button">Logcat <span id="logCnt"></span></button>
      <button class="tab" data-t="xml" type="button">XML</button>
    </div>
    <div class="actions">
      <button class="btn" id="themeBtn" type="button">Tema</button>
      <button class="btn" id="addBtn" type="button">+ Bileşen</button>
      <button class="btn btn-primary" id="runBtn" type="button">▶ Çalıştır</button>
    </div>
  </div>

  <div class="status-strip">
    <span id="fileName">MainActivity.java</span>
    <span id="statusText">Hazır</span>
  </div>

  <div id="alertsArea" style="width:100%;display:flex;flex-direction:column;gap:6px;"></div>

  <div id="v-phone" class="view active">
    <div class="phone" id="phone">
      <div class="p-status">
        <span id="clock">20:37</span>
        <span class="p-cam"></span>
        <span>5G 100%</span>
      </div>
      <div class="p-appbar">
        <span id="appTitle">MobilUygulamalar11</span>
        <span class="p-tag" id="modeTag">Activity</span>
      </div>
      <div class="p-screen" id="screen"></div>
      <div class="toast-stage" id="toastStage"></div>
      <div class="p-nav"><span></span></div>
    </div>

    <div class="panel-box">
      <div class="panel-title"><span>Son Toast Mesajları</span><span id="toastCnt" style="color:var(--muted)">0</span></div>
      <div class="list" id="toastHist"></div>
    </div>
  </div>

  <div id="v-logcat" class="view" style="align-items:stretch;">
    <div id="logList" style="width:100%;"></div>
  </div>

  <div id="v-xml" class="view" style="align-items:stretch;">
    <div style="display:flex;justify-content:flex-end;">
      <button class="btn" id="copyXmlBtn" type="button">XML Kopyala</button>
    </div>
    <pre class="xml-code" id="xmlCode"></pre>
  </div>

<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  let widgets = [];
  let toastHistory = [];
  let phoneDark = false;

  const esc = s => String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');

  function setTab(name) {
    document.querySelectorAll('.tab').forEach(b => b.classList.toggle('active', b.dataset.t === name));
    document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'v-' + name));
  }
  document.querySelectorAll('.tab').forEach(b => b.addEventListener('click', () => setTab(b.dataset.t)));

  document.getElementById('runBtn').addEventListener('click', () => vscode.postMessage({ type: 'run', action: 'RUN', widgets }));
  document.getElementById('addBtn').addEventListener('click', () => vscode.postMessage({ type: 'addWidget' }));
  document.getElementById('themeBtn').addEventListener('click', () => {
    phoneDark = !phoneDark;
    document.getElementById('phone').classList.toggle('dark', phoneDark);
  });
  document.getElementById('copyXmlBtn').addEventListener('click', () => {
    navigator.clipboard.writeText(document.getElementById('xmlCode').textContent || '');
  });

  function buildXml(ws) {
    const lines = ['<?xml version="1.0" encoding="utf-8"?>', '<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"', '    android:layout_width="match_parent"', '    android:layout_height="match_parent"', '    android:orientation="vertical"', '    android:padding="16dp">', ''];
    for (const w of ws) {
      lines.push('    <' + w.type);
      lines.push('        android:id="@+id/' + w.id + '"');
      lines.push('        android:layout_width="match_parent"');
      lines.push('        android:layout_height="wrap_content"');
      if (w.type === 'EditText' && w.hint) lines.push('        android:hint="' + w.hint + '"');
      if (w.text) lines.push('        android:text="' + w.text + '"');
      if (w.type === 'Button' && w.onClick) lines.push('        android:onClick="' + w.onClick + '"');
      lines.push('        android:layout_marginBottom="12dp" />', '');
    }
    lines.push('</LinearLayout>');
    return lines.join('\\n');
  }

  function renderPhone() {
    const scr = document.getElementById('screen');
    scr.innerHTML = '';
    document.getElementById('xmlCode').textContent = buildXml(widgets);
    if (!widgets.length) {
      scr.innerHTML = '<div class="a-tv">Ekranda bileşen yok. Kodunda findViewById(R.id....) kullan veya "+ Bileşen" ile ekle.</div>';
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
      } else if (w.type === 'Switch' || w.type === 'CheckBox') {
        const row = document.createElement('label');
        row.className = 'a-sw-row';
        row.innerHTML = '<span>' + esc(w.text || w.id) + '</span><span class="m3-sw"><input type="checkbox" ' + (w.checked ? 'checked' : '') + '/><span class="m3-track"><span class="m3-thumb"></span></span></span>';
        const chk = row.querySelector('input');
        chk.addEventListener('change', () => { w.checked = chk.checked; vscode.postMessage({ type: 'run', action: 'TOGGLE:' + w.id, widgets }); });
        f.appendChild(row);
      }
      scr.appendChild(f);
    }
  }

  function showToasts(toasts) {
    const stage = document.getElementById('toastStage');
    for (const t of (toasts || [])) {
      toastHistory.unshift({ text: t.text, duration: t.duration, time: new Date().toLocaleTimeString('tr-TR', { hour12: false }) });
      const p = document.createElement('div');
      p.className = 'toast-pill';
      p.innerHTML = '<span class="toast-dot"></span><span>' + esc(t.text) + '</span>';
      p.addEventListener('click', () => p.remove());
      stage.appendChild(p);
      setTimeout(() => p.remove(), t.duration === 'LONG' ? 3500 : 2200);
    }
    toastHistory = toastHistory.slice(0, 15);
    document.getElementById('toastCnt').textContent = toastHistory.length + ' mesaj';
    document.getElementById('toastHist').innerHTML = toastHistory.length
      ? toastHistory.map(t => '<div class="toast-row"><span>' + esc(t.text) + '</span><span style="color:var(--muted)">' + esc(t.time) + '</span></div>').join('')
      : '<div style="color:var(--muted);font-size:12px;">Henüz Toast mesajı yok.</div>';
  }

  window.addEventListener('message', (ev) => {
    const msg = ev.data;
    if (msg.type === 'state') {
      if (typeof msg.phoneDark === 'boolean') {
        phoneDark = msg.phoneDark;
        document.getElementById('phone').classList.toggle('dark', phoneDark);
      }
      if (msg.fileName) document.getElementById('fileName').textContent = msg.fileName;
      if (msg.title) document.getElementById('appTitle').textContent = msg.title;
      if (msg.mode) document.getElementById('modeTag').textContent = msg.mode === 'snippet' ? 'Hızlı Kod' : 'Activity';
      if (Array.isArray(msg.widgets)) {
        widgets = msg.widgets;
        renderPhone();
      }
    } else if (msg.type === 'running') {
      document.getElementById('statusText').className = '';
      document.getElementById('statusText').textContent = 'Derleniyor...';
    } else if (msg.type === 'result') {
      const r = msg.result;
      const st = document.getElementById('statusText');
      const alerts = document.getElementById('alertsArea');
      alerts.innerHTML = '';

      if (Array.isArray(r.views) && r.views.length) {
        const map = new Map(r.views.map(v => [v.id, v]));
        for (const w of widgets) {
          const u = map.get(w.id);
          if (u) {
            if (w.type !== 'Button') w.text = u.text;
            w.checked = u.checked;
            w.visibility = u.visibility;
            w.enabled = u.enabled;
          }
        }
        renderPhone();
      }

      if (r.compileErrors && r.compileErrors.length) {
        st.className = 'status-err';
        st.textContent = 'Derleme hatası (' + r.durationMs + ' ms)';
        for (const e of r.compileErrors) {
          const d = document.createElement('div');
          d.className = 'err-box';
          d.textContent = 'Satır ' + e.line + ': ' + e.message + (e.hint ? '\\nİpucu: ' + e.hint : '');
          alerts.appendChild(d);
        }
      } else if (r.runtimeError) {
        st.className = 'status-err';
        st.textContent = 'Çalışma hatası';
        const d = document.createElement('div');
        d.className = 'err-box';
        d.textContent = r.runtimeError;
        alerts.appendChild(d);
      } else {
        st.className = 'status-ok';
        st.textContent = 'Çalıştı · ' + r.durationMs + ' ms';
      }

      for (const w of (r.warnings || [])) {
        const d = document.createElement('div');
        d.className = 'warn-box';
        d.textContent = 'Sınav Uyarısı: ' + w;
        alerts.appendChild(d);
      }

      showToasts(r.toasts);
      const logs = r.logs || [];
      document.getElementById('logCnt').textContent = logs.length ? '(' + logs.length + ')' : '';
      document.getElementById('logList').innerHTML = logs.length
        ? logs.map(l => '<div class="log-row"><span class="lvl-' + esc(l.level) + '">' + esc(l.level) + '</span><span>' + esc(l.tag) + '</span><span>' + esc(l.message) + '</span></div>').join('')
        : '<div style="color:var(--muted);padding:8px;">Logcat boş.</div>';
      if (r.stdout && r.stdout.trim()) {
        document.getElementById('logList').innerHTML += '<pre class="xml-code" style="margin-top:8px;">' + esc(r.stdout) + '</pre>';
      }
    }
  });

  function tick() {
    document.getElementById('clock').textContent = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  }
  tick();
  setInterval(tick, 30000);
  showToasts([]);
  vscode.postMessage({ type: 'ready' });
</script>
</body>
</html>`;
}

module.exports = { getPhoneWebviewHtml };
