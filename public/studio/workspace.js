/*
 * Project model: preferences, server calls, open buffers, saving, resources and
 * live diagnostics. It knows nothing about the window layout.
 */
(function () {
  'use strict';
  const X = window.StudioXml;
  const A = window.StudioAndroid;
  const { Resources } = window.StudioRender;

  /* ---------- preferences ---------- */
  const KEY = 'mobil11_studio_prefs_v1';
  const LESSON_KEY = 'mobil11_lab_prefs_v4'; // shared look with the lesson page
  const DEFAULTS = {
    lang: /^tr/i.test((window.navigator || {}).language || '') ? 'tr' : 'en', theme: 'graphite', accent: 'emerald', corners: 'squircle', density: 'normal', uiFont: '', uiSize: 13, editorFont: '', scheme: 'auto',
    editor: { fontSize: 13, lineHeight: 1.6, tabSize: 4, ligatures: false, autoClose: true, autoPopup: true, highlightLine: true, showWhitespace: false, guides: true, hoverDocs: true },
    autosave: true, formatOnSave: false, importsOnSave: false, liveRun: false, tabsBottom: false,
    keymap: {}, toolbar: null, dock: null,
    design: { sideW: 210, propsW: 268, paletteH: 46, showSide: true, showProps: true, device: 'medium', landscape: false, dark: false, surface: 'design', zoom: 'fit' },
    phone: { device: 'medium', dark: false, fontScale: 1, zoom: 'fit', landscape: false },
    session: {}, breakpoints: {}, sql: {}, recent: []
  };
  const STORE = window.STUDIO_STORE; // preferences kept by the VS Code extension instead of the browser
  const readJson = (k) => { if (STORE) return { ...(STORE[k] || {}) }; try { return JSON.parse(localStorage.getItem(k)) || {}; } catch (_) { return {}; } };
  function loadPrefs() {
    const saved = readJson(KEY);
    const lesson = readJson(LESSON_KEY);
    const p = { ...DEFAULTS, ...saved };
    for (const k of ['editor', 'design', 'phone']) p[k] = { ...DEFAULTS[k], ...(saved[k] || {}) };
    for (const k of ['lang', 'theme', 'accent', 'corners']) if (lesson[k]) p[k] = lesson[k];
    return p;
  }
  const prefs = loadPrefs();
  function savePrefs() {
    const lesson = readJson(LESSON_KEY);
    for (const k of ['lang', 'theme', 'accent', 'corners']) lesson[k] = prefs[k];
    if (STORE) {
      STORE[KEY] = prefs;
      STORE[LESSON_KEY] = lesson;
      fetch('/api/host/prefs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(STORE), keepalive: true }).catch(() => {});
      return;
    }
    localStorage.setItem(KEY, JSON.stringify(prefs));
    localStorage.setItem(LESSON_KEY, JSON.stringify(lesson));
  }
  const L = (tr, en) => (prefs.lang === 'en' ? en : tr);

  /* ---------- server ---------- */
  class StudioError extends Error { constructor(code, data) { super(code); this.code = code; this.data = data; } }
  async function api(action, body = {}) {
    let res;
    try {
      res = await fetch('/api/studio/' + action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    } catch (_) { throw new StudioError('offline', {}); }
    const data = await res.json().catch(() => ({ error: 'bad-response' }));
    if (!res.ok) throw new StudioError(data.error || 'error', data);
    return data;
  }
  const ERRORS = {
    library: ['Kütüphane', 'Library'],
    offline: ['Sunucuya ulaşılamıyor. START.bat ya da "node server.js" çalışıyor mu?', 'Cannot reach the server. Is "node server.js" running?'],
    'project-not-found': ['Proje bulunamadı', 'Project not found'], 'bad-path': ['Geçersiz dosya yolu', 'Invalid file path'], 'file-not-found': ['Dosya bulunamadı', 'File not found'],
    exists: ['Bu adla bir dosya zaten var', 'A file with this name already exists'], 'bad-extension': ['Bu dosya türü desteklenmiyor', 'This file type is not supported'], 'too-large': ['Dosya çok büyük', 'The file is too large'],
    'name-required': ['Uygulama adı gerekli', 'An application name is required'], 'bad-package': ['Paket adı com.ornek.uygulama biçiminde olmalı (küçük harf, Java anahtar kelimesi değil)', 'The package must look like com.example.app (lowercase, no Java keywords)'],
    'folder-not-found': ['Klasör bulunamadı', 'Folder not found'], 'not-android-project': ['Bu klasörde AndroidManifest.xml bulunamadı', 'No AndroidManifest.xml found in this folder'], 'external-project': ['Dışarıdan açılan projeler buradan silinmez', 'Projects opened from another folder are not deleted here'],
    'jdk-missing': ['JDK bulunamadı. JDK 17 veya üstünü kur, sonra Ayarlar > Araçlar bölümünden yeniden tara.', 'No JDK found. Install JDK 17 or newer, then rescan in Settings > Tools.'], 'build-running': ['Derleme zaten sürüyor', 'A build is already running'], 'not-running': ['Uygulama çalışmıyor', 'The app is not running'],
    'not-debugging': ['Uygulama hata ayıklama ile çalışmıyor', 'The app is not running in the debugger'], 'not-paused': ['Uygulama duraklatılmış değil', 'The app is not paused'], 'no-code': ['Bu satırda çalışan kod yok', 'There is no code to run on this line'],
    sql: ['SQL hatası', 'SQL error'], 'db-not-found': ['Veritabanı bulunamadı', 'Database not found'], 'table-not-found': ['Tablo bulunamadı', 'Table not found'], 'not-editable': ['Bu tablonun satırları burada değiştirilemez', 'The rows of this table cannot be changed here'], 'row-gone': ['Bu satır artık yok', 'This row no longer exists'],
    'device-not-found': ['Cihaz bulunamadı', 'Device not found'], 'device-unauthorized': ['Telefonda USB hata ayıklama iznini onayla', 'Accept the USB debugging prompt on the phone'], 'device-offline': ['Cihaz çevrimdışı', 'The device is offline'], 'bad-address': ['Adres 192.168.1.20:5555 biçiminde olmalı', 'The address must look like 192.168.1.20:5555'],
    'connect-failed': ['Bağlanılamadı', 'Could not connect'], 'install-failed': ['Kurulum başarısız', 'Installation failed'], 'screenshot-failed': ['Ekran görüntüsü alınamadı', 'Could not take a screenshot'], 'zip-failed': ['ZIP oluşturulamadı', 'Could not create the ZIP'],
    libraries: ['Kütüphaneler hazırlanamadı', 'The libraries could not be prepared'],
    'bad-class-name': ['Sınıf adı harfle başlamalı, boşluk ve Türkçe karakter içermemeli', 'A class name must start with a letter and contain no spaces'], 'bad-resource-name': ['Kaynak adı yalnızca küçük harf, rakam ve _ içerebilir', 'Resource names may only contain lowercase letters, digits and _']
  };
  function errorText(e) {
    const known = ERRORS[e.code];
    const detail = e.data && (e.data.detail || (e.code === 'exists' && e.data.path));
    return (known ? L(...known) : e.message) + (detail ? `: ${detail}` : '');
  }

  /* ---------- Java messages for learners ---------- */
  const HINTS = [
    [/'(.)' expected/, (m) => [`Burada "${m[1]}" eksik`, '']], [/reached end of file/, () => ['Açılan bir { kapatılmamış', '']], [/missing return statement/, () => ['void olmayan metot her yolda return ile değer döndürmeli', '']],
    [/String cannot be converted to int/, () => ['String sayıya Integer.parseInt(...) ile çevrilir', '']], [/int cannot be converted to String/, () => ['Sayı metne String.valueOf(...) ile çevrilir', '']], [/possible lossy conversion from (\w+) to (\w+)/, (m) => [`${m[1]} değeri ${m[2]} içine sığmayabilir: (${m[2]}) ile çevir`, '']],
    [/incompatible types/, () => ['Değerin tipi beklenen tiple uyuşmuyor', '']], [/cannot find symbol/, () => ['Ad yanlış yazılmış, tanımlanmamış veya import eksik (Alt+Enter ile düzelt)', '']], [/package .* does not exist/, () => ['Bu paket yok: import satırını kontrol et', '']],
    [/illegal start of/, () => ['Öncesinde kapanmamış parantez veya yanlış yerde kod var', '']], [/unclosed string literal/, () => ['Çift tırnak (") kapatılmamış', '']], [/not a statement/, () => ['Tek başına bir komut değil: atama veya metot çağrısı olmalı', '']], [/already defined/, () => ['Aynı ad bu blokta zaten kullanılmış', '']],
    [/might not have been initialized/, () => ['Değişkene kullanmadan önce bir değer ver', '']], [/unreported exception (\S+)/, (m) => [`${m[1]} yakalanmalı: try/catch içine al`, '']], [/is not abstract and does not override abstract method (.+?) in/, (m) => [`${m[1]} metodunu yazmalısın`, '']],
    [/non-static .* cannot be referenced from a static context/, () => ['static metot içinden nesneye ait üyeye doğrudan erişilemez', '']], [/unreachable statement/, () => ['Bu satıra hiç ulaşılamıyor (öncesinde return/break var)', '']], [/'else' without 'if'/, () => ['else önünde eşleşen if yok: { } ve ; işaretlerini kontrol et', '']],
    [/local variables referenced from (an inner class|a lambda)/, () => ['İç sınıfta kullanılan yerel değişken değişmemeli: sınıf alanı yap', '']], [/method (\w+) .*cannot be applied to given types/, (m) => [`${m[1]} metoduna verilen parametreler uymuyor`, '']], [/class (\w+) is public, should be declared in a file/, (m) => [`Dosya adı ${m[1]}.java olmalı`, '']]
  ];
  const LAB = {
    'lab.string-equality': ['Metinler == ile değil equals() ile karşılaştırılır', 'Compare strings with equals(), not =='], 'lab.unused-import': ['Kullanılmayan import', 'Unused import'],
    'lab.unused-local': ['Kullanılmayan değişken', 'Unused variable'], 'lab.toast-no-show': ['Toast gösterilmiyor: sonuna .show() ekle', 'The Toast is never shown: add .show()']
  };
  function explainJava(d) {
    if (d.raw) return d;
    if (LAB[d.code]) return { ...d, raw: d.message, message: L(...LAB[d.code]) };
    // "java.lang.String" and the multi-line symbol table are noise for a reader; fixes use the raw text.
    const short = d.message.replace(/\b(?:[a-z_]\w*\.)+(?=[A-Z])/g, '');
    const sym = /symbol:\s+(.+)/.exec(short);
    const message = short.split('\n')[0] + (sym ? ': ' + sym[1].trim() : '');
    const h = prefs.lang === 'en' ? null : HINTS.find(([re]) => re.test(message));
    return { ...d, raw: d.message, message, hint: h ? h[1](h[0].exec(message))[0] : '' };
  }

  /* ---------- workspace ---------- */
  class Workspace {
    constructor() {
      this.hosted = false; // true when VS Code owns the documents and their saving
      this.javaChecks = true; // false when only the designer or the phone is shown
      this.client = Math.random().toString(36).slice(2, 8);
      this.files = new Map();
      this.dirs = [];
      this.project = null;
      this.diags = new Map();
      this.listeners = {};
      this.version = 0;
      this.saving = new Map();
    }
    on(type, fn) { (this.listeners[type] = this.listeners[type] || []).push(fn); }
    emit(type, data) { for (const f of this.listeners[type] || []) f(data); }

    async load(id) {
      const data = await api('load', { id });
      this.close();
      this.project = data.project;
      this.files = new Map(data.files.map(f => [f.path, { ...f, saved: f.text }]));
      this.dirs = data.dirs;
      this.truncated = data.truncated;
      this.version++;
      this.stream = new EventSource('/api/studio/events?id=' + encodeURIComponent(id));
      this.stream.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.type === 'fs') { clearTimeout(this.fsTimer); this.fsTimer = setTimeout(() => this.sync().catch(() => {}), 120); } else this.emit(m.type, m);
      };
      this.checkXml();
      this.checkJava();
      return data;
    }
    close() {
      if (this.stream) this.stream.close();
      clearTimeout(this.javaTimer); clearTimeout(this.xmlTimer); clearTimeout(this.saveTimer); clearTimeout(this.fsTimer);
      this.project = null;
      this.files = new Map();
      this.diags = new Map();
      this._res = null;
      this.javaRun = (this.javaRun || 0) + 1;
    }

    /** Brings outside changes (another editor, the CLI, new files) into the open project. */
    async sync() {
      if (!this.project) return;
      const id = this.project.id;
      const started = Date.now();
      const data = await api('load', { id });
      if (!this.project || this.project.id !== id) return;
      const next = new Map(data.files.map(f => [f.path, f]));
      const changed = [];
      let tree = false;
      for (const [path, f] of this.files) {
        const d = next.get(path);
        if (!d) {
          if ((f.text != null && f.text !== f.saved) || this.saving.has(path) || (f.stamp || 0) >= started) continue;
          this.files.delete(path); tree = true; this.emit('removed', { path });
          continue;
        }
        if (d.hash === f.hash || this.saving.has(path) || (f.stamp || 0) >= started) { f.size = d.size; continue; }
        const dirty = f.text !== f.saved;
        if (dirty && d.text !== f.text) { this.emit('outside', { path }); continue; }
        Object.assign(f, d, { saved: d.text });
        changed.push(path);
      }
      for (const [path, d] of next) if (!this.files.has(path)) { this.files.set(path, { ...d, saved: d.text }); tree = true; }
      if (JSON.stringify(data.dirs) !== JSON.stringify(this.dirs)) { this.dirs = data.dirs; tree = true; }
      this.project = data.project;
      if (tree || changed.length) {
        this.bump();
        for (const path of changed) this.emit('text', { path, source: 'disk' });
        if (tree) this.emit('tree', {});
        this.schedule('all');
      }
    }

    get(path) { return this.files.get(path); }
    text(path) { const f = this.files.get(path); return f ? f.text : null; }
    isDirty(path) { const f = this.files.get(path); return Boolean(f) && f.text !== f.saved; }
    dirtyPaths() { return [...this.files.keys()].filter(p => this.isDirty(p)); }
    bump() { this.version++; this._res = null; this._methods = null; }

    setText(path, text, source = 'api') {
      const f = this.files.get(path);
      if (!f || f.text === text) return;
      f.text = text;
      this.bump();
      this.emit('text', { path, source });
      this.schedule(path.endsWith('.java') ? 'java' : 'xml');
      if (prefs.autosave && !this.hosted) { clearTimeout(this.saveTimer); this.saveTimer = setTimeout(() => this.saveAll({ auto: true }).catch(() => {}), 1200); }
    }

    async save(path, { auto = false } = {}) {
      const f = this.files.get(path);
      if (!f || f.text == null || f.text === f.saved) return true;
      if (this.saving.has(path)) { await this.saving.get(path); return this.save(path, { auto }); }
      const text = f.text;
      const job = (async () => {
        try {
          const r = await api('write', { id: this.project.id, path, text, base: f.hash });
          f.hash = r.hash;
          f.saved = text;
          f.size = new Blob([text]).size;
          return true;
        } catch (e) {
          if (e.code === 'conflict') { this.emit('conflict', { path, text: e.data.text, hash: e.data.hash }); return false; }
          this.emit('save-failed', { path, error: e });
          return false;
        }
      })();
      this.saving.set(path, job);
      const ok = await job;
      f.stamp = Date.now();
      this.saving.delete(path);
      this.emit('saved', { path, auto });
      return ok;
    }
    async saveAll(o = {}) { clearTimeout(this.saveTimer); const r = await Promise.all(this.dirtyPaths().map(p => this.save(p, o))); return r.every(Boolean); }
    resolveConflict(path, keepMine, disk) {
      const f = this.files.get(path);
      f.hash = disk.hash;
      f.saved = disk.text;
      if (keepMine) return this.save(path);
      f.text = disk.text;
      this.bump();
      this.emit('text', { path, source: 'disk' });
      this.emit('saved', { path });
      this.schedule('all');
      return true;
    }

    /** Unsaved buffers sent along with language requests. */
    overlay() { return Object.fromEntries(this.dirtyPaths().map(p => [p, this.files.get(p).text])); }
    lang(op, extra = {}) { return api('lang', { id: this.project.id, op, overlay: this.overlay(), ...extra }).then(r => r.result); }

    /* ---------- resources ---------- */
    get res() {
      if (!this._res) this._res = new Resources(this.files, this.project.resPrefix, (p) => `/api/studio/raw?id=${this.project.id}&path=${encodeURIComponent(p)}&v=${(this.files.get(p) || {}).size}`);
      return this._res;
    }
    kind(path) { return path.endsWith('.xml') ? A.kindOf(path, this.project.resPrefix) : ''; }
    layoutTree(name) { const w = this.res.where.get('layout/' + name); return w ? X.parse(this.files.get(w.path).text).root : null; }
    javaFiles() { return [...this.files.values()].filter(f => f.path.startsWith(this.project.srcPrefix) && f.path.endsWith('.java') && f.text != null); }
    classNames() { return this.javaFiles().map(f => f.path.split('/').pop().replace(/\.java$/, '')); }
    /** The class that shows this layout, or the launcher activity. */
    layoutOwner(path) {
      const name = path.split('/').pop().replace(/\.xml$/, '');
      const re = new RegExp(`R\\.layout\\.${name}\\b`);
      const list = this.javaFiles().filter(f => re.test(f.text));
      const best = list.find(f => new RegExp(`setContentView\\(\\s*R\\.layout\\.${name}\\b`).test(f.text)) || list[0];
      if (best) return best.path;
      const main = this.project.srcPrefix + String(this.project.launcherActivity || '').split('.').join('/') + '.java';
      return this.files.has(main) ? main : (this.javaFiles()[0] || {}).path;
    }
    clickMethods() {
      if (!this._methods) {
        const s = new Set();
        for (const f of this.javaFiles()) for (const m of f.text.matchAll(/\bpublic\s+void\s+(\w+)\s*\(\s*(?:final\s+)?(?:android\.view\.)?View\s+\w+\s*\)/g)) if (m[1] !== 'onClick') s.add(m[1]);
        this._methods = [...s];
      }
      return this._methods;
    }
    xmlContext(path) {
      return { kind: this.kind(path), res: this.res.nameLists(), methods: this.clickMethods(), activities: this.classNames().filter(n => /Activity$/.test(n)), allClasses: this.classNames(), colors: this.res.values.color, L };
    }

    /* ---------- diagnostics ---------- */
    schedule(what) {
      if (what !== 'java') { clearTimeout(this.xmlTimer); this.xmlTimer = setTimeout(() => this.checkXml(), 180); }
      // Resource names feed the generated R class, and Java methods feed onClick checks.
      if (what === 'java') { clearTimeout(this.xmlTimer); this.xmlTimer = setTimeout(() => this.checkXml(), 600); }
      clearTimeout(this.javaTimer);
      this.javaTimer = setTimeout(() => this.checkJava(), what === 'java' ? 300 : 700);
    }
    setDiags(path, list) {
      const old = this.diags.get(path) || [];
      if (!old.length && !list.length) return false;
      if (list.length) this.diags.set(path, list); else this.diags.delete(path);
      return true;
    }
    checkXml() {
      if (!this.project) return;
      for (const f of this.files.values()) {
        if (f.text == null || !f.path.endsWith('.xml')) continue;
        if (!f.path.startsWith(this.project.resPrefix) && f.path !== this.project.manifest) continue;
        const { diagnostics } = A.lint(f.text, this.xmlContext(f.path));
        const ls = lineIndex(f.text);
        this.setDiags(f.path, diagnostics.map(d => ({ ...d, path: f.path, ...ls(d.start) })));
      }
      this.emit('diags', {});
    }
    async checkJava() {
      if (!this.project || !this.javaChecks) return;
      const run = this.javaRun = (this.javaRun || 0) + 1;
      const texts = new Map(this.javaFiles().map(f => [f.path, f.text]));
      this.emit('checking', { on: true });
      let r;
      try { r = await this.lang('check', { client: this.client }); this.javaError = null; } catch (e) { r = null; this.javaError = e; }
      if (run !== this.javaRun) return;
      this.emit('checking', { on: false });
      if (!r || r.superseded) { this.emit('diags', {}); return; }
      const by = new Map();
      for (const d of r.diagnostics) { if (!by.has(d.path)) by.set(d.path, []); by.get(d.path).push(explainJava(d)); }
      for (const [p, t] of texts) if (this.text(p) === t) this.setDiags(p, by.get(p) || []);
      this.emit('diags', {});
    }
    counts() {
      let errors = 0;
      let warnings = 0;
      for (const l of this.diags.values()) for (const d of l) d.severity === 'error' ? errors++ : warnings++;
      return { errors, warnings };
    }

    /* ---------- resource edits ---------- */
    valuesFile(type) { return this.project.resPrefix + 'values/' + { string: 'strings', color: 'colors', dimen: 'dimens' }[type] + '.xml'; }
    /** Adds or updates a simple value resource. */
    async setValue(type, name, value) {
      const raw = type === 'string' ? value.replace(/[\\'"]/g, '\\$&').replace(/\n/g, '\\n').replace(/^[@?]/, '\\$&') : value;
      const enc = raw.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const w = this.res.where.get(type + '/' + name);
      if (w) { const t = this.text(w.path); this.setText(w.path, t.slice(0, w.vStart) + enc + t.slice(w.vEnd), 'tool'); return; }
      const path = this.valuesFile(type);
      if (!this.files.has(path)) {
        await api('write', { id: this.project.id, path, text: '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n</resources>\n' });
        await this.sync();
      }
      const t = this.text(path);
      const { root } = X.parse(t);
      this.setText(path, X.insertChild(t, root, root.children.length, `<${type} name="${name}">${enc}</${type}>`), 'tool');
    }
    /** Every place that mentions a resource: [{ path, start, end }] covering the name only. */
    resourceUses(type, name) {
      const out = [];
      const n = name.replace(/[.$]/g, '\\$&');
      for (const f of this.files.values()) {
        if (f.text == null) continue;
        if (f.path.endsWith('.xml')) for (const m of f.text.matchAll(new RegExp(`(["'>\\s]@\\+?${type}/)${n}(?=["'<\\s])`, 'g'))) out.push({ path: f.path, start: m.index + m[1].length, end: m.index + m[1].length + name.length });
        if (f.path.endsWith('.java')) for (const m of f.text.matchAll(new RegExp(`(\\bR\\s*\\.\\s*${type}\\s*\\.\\s*)${n.replace(/\\\./g, '_')}\\b`, 'g'))) out.push({ path: f.path, start: m.index + m[1].length, end: m.index + m[0].length });
      }
      const w = this.res.where.get(type + '/' + name);
      if (w && w.end && type !== 'id') out.push({ path: w.path, start: w.start, end: w.end });
      return out.sort((a, b) => a.path.localeCompare(b.path) || a.start - b.start);
    }
    /** Replaces ranges in several files; returns the number of files changed. */
    replaceRanges(items, text) {
      const by = new Map();
      for (const i of items) { if (!by.has(i.path)) by.set(i.path, []); by.get(i.path).push(i); }
      for (const [path, list] of by) {
        let t = this.text(path);
        for (const i of [...list].sort((a, b) => b.start - a.start)) t = t.slice(0, i.start) + text + t.slice(i.end);
        this.setText(path, t, 'tool');
      }
      return by.size;
    }
  }

  /** Returns offset -> { line, col } for a text. */
  function lineIndex(text) {
    const ls = [0];
    for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) ls.push(i + 1);
    return (o) => { let a = 0; let b = ls.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (ls[m] <= o) a = m; else b = m - 1; } return { line: a + 1, col: o - ls[a] + 1 }; };
  }

  const bridge = window.StudioBridge;
  const openUrl = (url) => { if (bridge) bridge.post('external', { url }); else window.open(url, '_blank', 'noopener'); };
  /** kind: "apk", "zip" or "db" (name: the database). */
  const download = (kind, id, name = '') => { if (bridge) bridge.post('download', { kind, project: id, name }); else location.href = `/api/studio/${kind}?id=${id}${name ? '&name=' + encodeURIComponent(name) : ''}`; };

  /** Saves something the page made itself. content: text, or a data: URL. */
  const saveAs = (name, content) => {
    if (bridge) { bridge.post('saveAs', { name, content }); return; }
    const x = document.createElement('a');
    const blob = content.startsWith('data:') ? '' : URL.createObjectURL(new Blob([content]));
    x.href = blob || content;
    x.download = name;
    x.click();
    if (blob) setTimeout(() => URL.revokeObjectURL(blob), 1000);
  };

  window.StudioCore = { openUrl, download, saveAs, prefs, savePrefs, DEFAULTS, L, api, errorText, Workspace, lineIndex, explainJava };
})();
