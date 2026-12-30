/* Project Studio window: start page, editor tabs, commands, menus and file actions. */
(function () {
  'use strict';
  const X = window.StudioXml;
  const { prefs, savePrefs, L, api, errorText, Workspace, explainJava, openUrl, download } = window.StudioCore;
  const bridge = window.StudioBridge;
  const solo = bridge && bridge.solo ? bridge.mode : '';
  const { icon, el, menu, closeMenu, dialog, prompt, confirm, toast, popover, esc } = window.StudioUI;
  const T = window.StudioTools;
  const { base, dirOf, fileIcon } = T;

  const DOCK = {
    place: { lt: ['project', 'resources'], lb: ['structure'], rt: ['phone'], rb: ['devices'], b: ['problems', 'debug', 'database', 'logcat', 'build', 'find', 'todo'] },
    open: { lt: 'project', lb: null, rt: 'phone', rb: null, b: null }, size: { left: 262, right: 330, bottom: 190, lsplit: 60, rsplit: 60 }, labels: false
  };
  const PRESETS = {
    classic: DOCK,
    code: { ...DOCK, open: { lt: 'project', lb: 'structure', rt: null, rb: null, b: 'problems' } },
    design: { ...DOCK, open: { lt: null, lb: null, rt: null, rb: null, b: null } },
    phone: { ...DOCK, open: { lt: null, lb: null, rt: 'phone', rb: null, b: 'logcat' }, size: { ...DOCK.size, right: 420 } }
  };
  /** Commands that make sense when only the designer or the phone is shown inside VS Code. */
  const SOLO_KEYS = ['edit.undo', 'edit.redo', 'file.save', 'run.app'];
  const TOOLBAR = ['edit.undo', 'edit.redo', '|', 'code.format', '|', 'run.stop', 'build.apk', '|', 'search.everywhere', 'settings.open'];

  class App {
    constructor() {
      this.ws = new Workspace();
      this.tools = {};
      this.tabs = new Map();
      this.recent = [];
      this.activePath = null;
      this.intel = new window.StudioIntel(this);
      this.defineCommands();
      this.look();
      this.shell();
      this.wire();
      if (bridge) this.host();
      this.start();
    }

    /* ---------- appearance ---------- */
    look() {
      const h = document.documentElement;
      h.lang = prefs.lang;
      h.dataset.theme = prefs.theme;
      window.StudioUI.paintAccent(prefs.accent);
      h.dataset.corners = prefs.corners;
      h.dataset.density = prefs.density;
      h.dataset.scheme = prefs.scheme;
      const s = h.style;
      s.setProperty('--ui-size', prefs.uiSize + 'px');
      if (prefs.uiFont) s.setProperty('--font-ui', `"${prefs.uiFont}", "Segoe UI", system-ui, sans-serif`); else s.removeProperty('--font-ui');
      if (prefs.editorFont) s.setProperty('--font-mono', `"${prefs.editorFont}", "Cascadia Code", Consolas, monospace`); else s.removeProperty('--font-mono');
      for (const t of this.tabs.values()) if (t.editor) t.editor.setOptions(prefs.editor);
      if (this.toolbarEl) this.drawToolbar();
    }

    shell() {
      const host = document.getElementById('studio');
      if (bridge) host.classList.add('st-embed');
      if (solo) host.classList.add('st-solo');
      host.innerHTML = `
        <header class="sb">
          <button type="button" class="sb-home" title="${L('Projeler', 'Projects')}" aria-label="${L('Projeler', 'Projects')}"><svg viewBox="0 0 40 40" width="24" height="24" aria-hidden="true"><path d="M20 1.5C32.2 1.5 38.500 7.800 38.500 20S32.200 38.500 20 38.500 1.500 32.200 1.500 20 7.800 1.500 20 1.500Z" fill="var(--accent)"/><path d="M13 18.500a7 7 0 0114 0v2H13zM13 22.800h14v2.700a3.500 3.500 0 01-3.500 3.500h-7a3.500 3.500 0 01-3.500-3.500z" fill="var(--accent-ink)"/></svg></button>
          <nav class="sb-menus" role="menubar"></nav>
          <button type="button" class="sb-project"><b></b>${icon('down', 12)}</button>
          <span class="sb-fill"></span>
          <div class="sb-run"><button type="button" class="sb-target" title="${L('Çalıştırılacak cihaz', 'Run target')}">${icon('phone', 15)}<span></span>${icon('down', 12)}</button><button type="button" class="sb-play" title="">${icon('run', 15)}<span>${L('Çalıştır', 'Run')}</span></button><button type="button" class="st-ib sb-debug">${icon('bug', 17)}</button></div>
          <div class="sb-tools" role="toolbar"></div>
          <a class="st-tb sb-lessons" href="/" hidden>${icon('book', 15)}<span>${L('Dersler', 'Lessons')}</span></a>
        </header>
        <div class="st-work" hidden></div>
        <div class="st-welcome" hidden></div>
        <footer class="ss" hidden><button type="button" data-s="problems"></button><span class="ss-msg"></span><span class="sb-fill"></span><button type="button" data-s="pos" title="${L('Satıra git', 'Go to line')}"></button><button type="button" data-s="indent" title="${L('Sekme genişliği', 'Tab size')}"></button><span>UTF-8</span><span data-s="save"></span><button type="button" data-s="sdk"></button></footer>`;
      this.root = host;
      this.toolbarEl = host.querySelector('.sb-tools');
      this.work = host.querySelector('.st-work');
      this.welcome = host.querySelector('.st-welcome');
      this.statusEl = host.querySelector('.ss');
      const $ = (s) => host.querySelector(s);
      $('.sb-home').addEventListener('click', () => this.goHome());
      $('.sb-project').addEventListener('click', (e) => this.projectMenu(e.currentTarget));
      $('.sb-play').addEventListener('click', () => this.run('run.app'));
      $('.sb-debug').addEventListener('click', () => this.run('run.debug'));
      $('.sb-target').addEventListener('click', (e) => this.targetMenu(e.currentTarget));
      this.toolbarEl.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) this.run(b.dataset.c); });
      this.toolbarEl.addEventListener('contextmenu', (e) => { e.preventDefault(); menu(e.clientX, e.clientY, [{ label: L('Araç çubuğunu özelleştir…', 'Customise toolbar…'), run: () => window.StudioSettings.open(this, 'toolbar') }]); });
      this.statusEl.addEventListener('click', (e) => {
        const b = e.target.closest('[data-s]');
        if (!b) return;
        if (b.dataset.s === 'problems') this.dock.show('problems');
        if (b.dataset.s === 'pos') this.run('nav.line');
        if (b.dataset.s === 'indent') menu(0, 0, [2, 4, 8].map(n => ({ label: String(n), checked: prefs.editor.tabSize === n, run: () => { prefs.editor.tabSize = n; savePrefs(); this.look(); this.status(); } })), { anchor: b });
        if (b.dataset.s === 'sdk') window.StudioSettings.open(this, 'tools');
      });
      this.drawMenus();
      this.drawToolbar();

      // Tool windows
      this.tree = new T.ProjectTree(this);
      this.structure = new T.Structure(this);
      this.problems = new T.Problems(this);
      this.logcat = new T.Logcat(this);
      this.build = new T.Build(this);
      this.find = new T.Find(this);
      this.todo = new T.Todo(this);
      this.resources = new T.ResourceManager(this);
      this.devices = new T.Devices(this);
      this.debug = new window.StudioDebug(this);
      this.database = new window.StudioDatabase({ ws: this.ws, visible: () => solo === 'data' || this.dock.isOpen('database'), addClass: () => { if (solo) bridge.post('create', { kind: 'sqlite' }); else this.createItem('sqlite'); } });
      if (solo === 'libs') this.libraries = new window.StudioLibraries({ ws: this.ws, onChange: () => bridge.post('libraries') });
      this.phone = new window.StudioPhone({
        ws: this.ws,
        beforeRun: () => this.ws.saveAll(),
        onCompileError: (diags) => {
          const by = new Map();
          for (const d of diags) { if (!by.has(d.path)) by.set(d.path, []); by.get(d.path).push(explainJava(d)); }
          for (const [p, l] of by) this.ws.setDiags(p, l);
          this.ws.emit('diags', {});
          this.dock.show('problems');
        },
        onLogs: (l, clear) => { if (this.logcat.source === 'phone') this.logcat.add(l, clear); },
        goTo: (file, line) => this.openSource(file, line),
        startDebug: () => { if (solo) bridge.post('debug'); else this.debugApp(); }, onBuild: () => { if (solo) bridge.post('build'); else this.buildApk(); }, where: (f) => this.debug.where(f),
        onState: (on) => { const b = this.root.querySelector('.sb-play'); b.classList.toggle('sb-live', on); b.innerHTML = `${icon(on ? 'refresh' : 'run', 15)}<span>${on ? L('Yeniden başlat', 'Restart') : L('Çalıştır', 'Run')}</span>`; this.drawToolbar(); }
      });
      const tool = (id, home, ic, tr, en, view, key, onShow) => ({ id, home, icon: ic, title: L(tr, en), el: view.el, actions: view.actions, key: () => this.keyOf(key), onShow });
      this.dock = new window.StudioDock(this.work, {
        L, state: solo ? PRESETS.design : prefs.dock, defaults: DOCK, onChange: (s) => { if (solo) return; prefs.dock = s; savePrefs(); },
        tools: [
          tool('project', 'lt', 'folder', 'Proje', 'Project', this.tree, 'view.project', () => this.tree.render()),
          tool('resources', 'lt', 'resources', 'Kaynaklar', 'Resources', this.resources, 'view.resources', () => this.resources.render()),
          tool('structure', 'lb', 'structure', 'Yapı', 'Structure', this.structure, 'view.structure', () => this.structure.render()),
          tool('phone', 'rt', 'phone', 'Sanal Telefon', 'Virtual Phone', this.phone, 'view.phone', () => this.phone.fit()),
          tool('devices', 'rb', 'devices', 'Cihazlar', 'Devices', this.devices, 'view.devices', () => this.devices.refresh()),
          tool('problems', 'b', 'problems', 'Sorunlar', 'Problems', this.problems, 'view.problems', () => this.problems.render()),
          tool('debug', 'b', 'bug', 'Hata Ayıklama', 'Debug', this.debug, 'debug.view', () => this.debug.draw()),
          tool('database', 'b', 'database', 'Veritabanı', 'Database', this.database, 'view.database', () => this.database.refresh()),
          tool('logcat', 'b', 'logcat', 'Logcat', 'Logcat', this.logcat, 'view.logcat', () => this.logcat.render()),
          tool('build', 'b', 'build', 'Derleme', 'Build', this.build, 'view.build'),
          tool('find', 'b', 'find', 'Bul', 'Find', this.find, 'nav.findFiles'),
          tool('todo', 'b', 'todo', 'TODO', 'TODO', this.todo, 'view.todo', () => this.todo.render())
        ]
      });
      this.dock.center.innerHTML = `<div class="ed"><div class="ed-bar"><div class="ed-tabs" role="tablist"></div><div class="ed-modes" hidden></div><button type="button" class="st-ib" data-list title="${L('Açık dosyalar', 'Open files')}">${icon('down', 13)}</button></div><div class="ed-body"></div><div class="ed-empty"></div></div>`;
      this.tabBar = this.dock.center.querySelector('.ed-tabs');
      this.modeBar = this.dock.center.querySelector('.ed-modes');
      this.edBody = this.dock.center.querySelector('.ed-body');
      this.dock.center.querySelector('[data-list]').addEventListener('click', (e) => menu(0, 0, [...this.tabs.keys()].map(p => ({ label: base(p), checked: p === this.activePath, run: () => this.open(p) })), { anchor: e.currentTarget }));
      this.tabBar.addEventListener('pointerdown', (e) => this.tabDown(e));
      this.tabBar.addEventListener('auxclick', (e) => { const t = e.target.closest('[data-p]'); if (t && e.button === 1) { e.preventDefault(); this.close(t.dataset.p); } });
      this.tabBar.addEventListener('click', (e) => { const t = e.target.closest('[data-p]'); if (t && e.target.closest('[data-x]')) this.close(t.dataset.p); });
      this.tabBar.addEventListener('contextmenu', (e) => { e.preventDefault(); const t = e.target.closest('[data-p]'); if (t) this.tabMenu(e, t.dataset.p); });
      this.tabBar.addEventListener('wheel', (e) => { this.tabBar.scrollLeft += e.deltaY; }, { passive: true });
      this.tabBar.addEventListener('dblclick', (e) => { if (e.target.closest('[data-p]')) this.run('layout.toggleAll'); });
      this.modeBar.addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (b) this.setMode(this.activePath, b.dataset.m); });
      this.drawEmpty();
    }
    drawEmpty() {
      this.dock.center.querySelector('.ed-empty').innerHTML = [['search.everywhere', L('Her yerde ara', 'Search everywhere'), L('Shift Shift', 'Shift Shift')], ['view.project'], ['nav.recent'], ['run.app'], ['nav.findFiles']].map(([id, t, k]) => `<button type="button" data-c="${id}"><span>${esc(t || this.command(id).title)}</span><kbd>${esc(k || this.keyOf(id))}</kbd></button>`).join('');
      this.dock.center.querySelector('.ed-empty').onclick = (e) => { const b = e.target.closest('[data-c]'); if (b) this.run(b.dataset.c); };
    }

    /* ---------- wiring ---------- */
    wire() {
      const ws = this.ws;
      let raf = 0;
      this.redraw = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (!ws.project) return; if (this.dock.isOpen('project')) this.tree.render(); this.drawTabs(); this.status(); }); };
      const slow = () => { clearTimeout(this.slowTimer); this.slowTimer = setTimeout(() => { if (!ws.project) return; if (this.dock.isOpen('todo')) this.todo.render(); if (this.dock.isOpen('resources')) this.resources.render(); }, 400); };
      ws.on('text', ({ path, source }) => {
        const t = this.tabs.get(path);
        if (t) {
          if (source !== 'editor' && t.editor && t.editor.getText() !== ws.text(path)) t.editor.setText(ws.text(path), { source: 'sync' });
          this.debug.textChanged(path);
          if (t.design) { clearTimeout(t.designTimer); if (source === 'editor') t.designTimer = setTimeout(() => { if (this.tabs.has(path)) t.design.refresh(); }, 160); else t.design.refresh(); }
          this.drawPreview(t);
          this.swatches(t);
        } else this.debug.textChanged(path);
        // Colours, strings and included layouts are shared with the other open designs.
        if (path.startsWith(ws.project.resPrefix)) for (const o of this.tabs.values()) if (o.design && o !== t && o.path === this.activePath) o.design.refresh();
        if (path === this.activePath) this.structure.refresh();
        this.redraw();
        slow();
      });
      ws.on('tree', () => { this.redraw(); slow(); this.drawProject(); });
      ws.on('removed', ({ path }) => { this.close(path, true); this.debug.fileRemoved(path); });
      ws.on('saved', () => { this.redraw(); this.liveRun(); });
      ws.on('checking', ({ on }) => { this.checking = on; this.status(); });
      ws.on('diags', () => {
        for (const t of this.tabs.values()) {
          const list = ws.diags.get(t.path) || [];
          if (t.editor && t.shown !== list) { t.shown = list; t.editor.setDiagnostics(list); }
          if (t.design && t.path === this.activePath) t.design.renderTree();
        }
        const c = ws.counts();
        this.dock.badge('problems', c.errors ? String(c.errors) : c.warnings ? String(c.warnings) : '', c.errors ? 'dk-bad' : '');
        if (this.dock.isOpen('problems')) this.problems.render();
        this.redraw();
      });
      ws.on('conflict', ({ path, text, hash }) => {
        if (this.conflict) return;
        this.conflict = true;
        const pick = (mine) => () => { ws.resolveConflict(path, mine, { text, hash }); };
        dialog({
          title: L('Dosya dışarıda değişti', 'The file changed on disk'), body: `<p class="st-text">${L(`<b>${esc(base(path))}</b> başka bir programda da değiştirilmiş. Hangisi kalsın?`, `<b>${esc(base(path))}</b> was also changed by another program. Which version should stay?`)}</p>`,
          actions: [{ label: L('Diskteki', 'Disk version'), run: pick(false) }, { label: L('Benimki', 'My version'), primary: true, run: pick(true) }], onClose: () => { this.conflict = false; }
        });
      });
      ws.on('save-failed', ({ path, error }) => toast(`${base(path)}: ${errorText(error)}`, 'error'));
      ws.on('screen', ({ screen }) => this.phone.apply(screen));
      ws.on('debug', (state) => { if (!solo) this.debug.event(state); this.phone.debug(state); });
      ws.on('data', () => this.database.changed());
      ws.on('build', ({ line }) => this.build.line(line));
      ws.on('phone-libraries', ({ line }) => this.phone.preparing(line));
      ws.on('libraries', ({ state, error }) => {
        if (state === 'loading') toast(L('Kütüphaneler indiriliyor… Kod önerileri bitince tamamlanır.', 'Downloading libraries… Code help is complete once they are here.'));
        else if (state === 'ready') { toast(L('Kütüphaneler hazır', 'Libraries are ready')); ws.checkJava(); } else toast(error, 'error');
      });
      ws.on('logcat', ({ line }) => this.logcat.device(line));
      ws.on('logcat-end', () => { if (this.logcat.source !== 'phone') this.logcat.device(L('--- Logcat bağlantısı kapandı ---', '--- Logcat stream ended ---')); });

      window.addEventListener('keydown', (e) => this.key(e));
      window.addEventListener('keyup', (e) => {
        if (e.key !== 'Shift') { this.lastShift = 0; return; }
        const now = Date.now();
        if (this.cleanShift && !solo && now - (this.lastShift || 0) < 380) { this.lastShift = 0; if (!document.querySelector('dialog[open]')) this.run('search.everywhere'); } else this.lastShift = this.cleanShift ? now : 0;
      });
      window.addEventListener('pointerdown', () => { this.lastShift = 0; this.cleanShift = false; });
      window.addEventListener('beforeunload', (e) => { if (ws.project && !ws.hosted && ws.dirtyPaths().length) { ws.saveAll({ auto: true }); e.preventDefault(); } });
      window.addEventListener('hashchange', () => { const id = location.hash.slice(1); if (id && (!ws.project || ws.project.id !== id)) this.load(id); if (!id && ws.project) this.goHome(); });
      window.addEventListener('blur', () => { if (ws.project && !ws.hosted && prefs.autosave) ws.saveAll({ auto: true }); });
    }
    /** Inside VS Code: its documents are the source of truth for the designer and the phone. */
    host() {
      const ws = this.ws;
      if (!solo) { bridge.on('sync', () => ws.sync().catch(() => {})); return; }
      ws.hosted = true;
      ws.javaChecks = false;
      ws.on('text', ({ path, source }) => { if (source !== 'host' && source !== 'disk') bridge.post('edit', { path, text: ws.text(path) }); });
      ws.saveAll = async () => { const ok = await bridge.ask('save'); await ws.sync().catch(() => {}); return ok; };
      ws.save = () => ws.saveAll();
      this.dock.show = (id) => { if (id === 'problems') bridge.post('problems'); };
      bridge.on('text', ({ path, text }) => { if (ws.project) ws.setText(path, text, 'host'); });
      bridge.on('run', async ({ activity, debug, id }) => { const ok = ws.project ? await this.phone.run(activity, { debug }) : false; bridge.post('ran', { id, ok }); });
      bridge.on('stopped', () => { this.phone.setRunning(false); this.phone.idle(); });
      bridge.on('select', ({ offset }) => { const t = this.active; const n = t && t.design && t.design.tree && X.nodeAtOffset(t.design.tree, offset); if (n) { this.fromCode = true; t.design.select(X.pathOf(n)); this.fromCode = false; } });
      const view = { phone: this.phone, data: this.database, libs: this.libraries }[solo];
      if (view) {
        const box = el('<div class="solo-tool"><header></header></div>');
        box.firstElementChild.appendChild(view.actions);
        box.appendChild(view.el);
        this.root.appendChild(box);
      }
      if (solo === 'phone') {
        const add = this.phone.onLogs;
        this.phone.onLogs = (lines, clear) => { add(lines, clear); bridge.post('logs', { lines }); };
      }
    }
    liveRun() {
      if (!prefs.liveRun || !this.phone.running || this.phone.debugging) return;
      clearTimeout(this.liveTimer);
      this.liveTimer = setTimeout(async () => { await this.ws.checkJava(); if (this.ws.project && !this.ws.counts().errors && this.phone.running) this.phone.run(); }, 500);
    }

    /* ---------- project ---------- */
    async start() {
      const q = new URLSearchParams(location.search);
      try { await this.refreshState(); } catch (e) { this.fatal(e); return; }
      if (q.get('example')) {
        history.replaceState(null, '', location.pathname);
        // The lesson page hands over the code and components as they were on its screen.
        let source = null;
        try { source = JSON.parse(sessionStorage.getItem('mobil11_to_project')); sessionStorage.removeItem('mobil11_to_project'); } catch (_) { /* the stored example is used */ }
        this.showWelcome();
        this.newProject({ exampleId: q.get('example'), name: q.get('name') || '', source });
        return;
      }
      const id = location.hash.slice(1);
      if (id && this.projects.some(p => p.id === id)) await this.load(id); else this.showWelcome();
    }
    fatal(e) {
      this.welcome.hidden = false;
      this.welcome.innerHTML = `<div class="wl-off"><h1>${L('Sunucuya bağlanılamadı', 'Cannot reach the server')}</h1><p>${esc(errorText(e))}</p><button type="button" class="st-btn st-primary">${L('Yeniden dene', 'Try again')}</button></div>`;
      this.welcome.querySelector('button').addEventListener('click', () => location.reload());
    }
    async refreshState() { const s = await api('state'); this.projects = s.projects; this.templates = s.templates; this.tools = s.tools; this.projectsDir = s.projectsDir; this.lessons = s.lessons; this.root.querySelector('.sb-lessons').hidden = !s.lessons; }

    async load(id) {
      try {
        await this.saveBeforeLeave();
        this.clearTabs();
        const data = await this.ws.load(id);
        if (location.hash.slice(1) !== id) history.pushState(null, '', '#' + id);
        this.welcome.hidden = true;
        this.work.hidden = false;
        this.statusEl.hidden = false;
        this.root.classList.add('st-open');
        this.drawProject();
        this.recent = [];
        this.logcat.lines = [];
        this.logcat.source = 'phone';
        this.build.box.innerHTML = '';
        this.build.idle();
        this.tree.render();
        this.phone.applyPrefs();
        this.debug.reset();
        this.database.reset();
        if (this.database.visible()) this.database.refresh();
        if (this.libraries) this.libraries.refresh();
        this.phone.attach(data.running, data.debug);
        if (solo) { if (solo === 'design' && this.ws.files.has(bridge.path)) this.open(bridge.path, { mode: 'design' }); bridge.post('ready', { project: id }); return; }
        const s = prefs.session[id] || {};
        const files = (s.open || []).filter(p => this.ws.files.has(p));
        for (const p of files) this.open(p, { focus: false, mode: (s.modes || {})[p], quiet: true });
        if (!files.length) { const main = this.ws.layoutOwner('x/none.xml'); const own = /R\.layout\.(\w+)/.exec(main && this.ws.text(main) || ''); const layout = own && this.ws.res.names.layout.has(own[1]) ? own[1] : [...this.ws.res.names.layout][0]; if (layout) this.open(this.ws.res.where.get('layout/' + layout).path, { focus: false }); if (main) this.open(main, { focus: false }); } else this.open(files.includes(s.active) ? s.active : files[0], { focus: false });
        this.debug.attach(data.debug, data.debugTexts); // may open the file where the app is paused
        this.phone.debug(data.debug || { state: 'ended' });
        if (this.ws.truncated) toast(L('Proje çok büyük: ilk 3000 dosya gösteriliyor', 'Large project: only the first 3000 files are shown'), 'error');
        if (this.dock.isOpen('devices')) this.devices.refresh();
        for (const t of ['resources', 'todo', 'structure']) if (this.dock.isOpen(t)) this[t].render();
      } catch (e) { toast(errorText(e), 'error'); this.showWelcome(); }
    }
    async saveBeforeLeave() { if (this.ws.project && !solo) { this.saveSession(); await this.ws.saveAll(); this.phone.stop(); } }
    async goHome() {
      await this.saveBeforeLeave();
      this.clearTabs();
      this.ws.close();
      if (location.hash) history.pushState(null, '', location.pathname);
      await this.refreshState().catch(() => {});
      this.showWelcome();
    }
    showWelcome() {
      this.work.hidden = true;
      this.statusEl.hidden = true;
      this.root.classList.remove('st-open');
      this.welcome.hidden = false;
      document.title = 'Android Lab';
      window.StudioWelcome.render(this, this.welcome);
    }
    newProject(o) { window.StudioWelcome.wizard(this, o); }
    drawProject() { const p = this.ws.project; if (!p) return; this.root.querySelector('.sb-project b').textContent = p.name; document.title = `${p.name} — Android Lab`; this.drawTarget(); }
    projectMenu(anchor) {
      const p = this.ws.project;
      menu(0, 0, [
        ...this.projects.filter(x => x.id !== p.id).slice(0, 8).map(x => ({ label: x.name, icon: 'folder', run: () => this.load(x.id) })), '-',
        { label: L('Yeni proje…', 'New project…'), icon: 'plus', run: () => this.newProject() },
        { label: L('Tüm projeler', 'All projects'), icon: 'home', run: () => this.goHome() },
        bridge && { label: L('Klasörü VS Code’da aç', 'Open the folder in VS Code'), icon: 'folder', run: () => bridge.post('folder', { dir: p.dir }) },
        { label: L('Kütüphaneler…', 'Libraries…'), icon: 'library', run: () => window.StudioLibraries.open(this) },
        { label: L('Proje bilgisi', 'Project details'), run: () => dialog({ title: p.name, body: `<dl class="st-dl"><dt>${L('Paket', 'Package')}</dt><dd>${esc(p.packageName)}</dd><dt>${L('Klasör', 'Folder')}</dt><dd>${esc(p.dir)}</dd><dt>${L('Tür', 'Type')}</dt><dd>${p.kind === 'gradle' ? 'Gradle' : L('Gradle gerektirmez', 'No Gradle needed')}</dd><dt>minSdk / targetSdk</dt><dd>${p.minSdk} / ${p.targetSdk}</dd><dt>${L('Ekranlar', 'Activities')}</dt><dd>${p.activities.map(a => esc(a.name)).join(', ')}</dd></dl>` }) }
      ], { anchor });
    }

    /* ---------- run target ---------- */
    get target() { return this._target || 'phone'; }
    drawTarget() {
      const d = this.devices.list.find(x => x.serial === this.target);
      if (this.target !== 'phone' && !d) this._target = 'phone';
      this.root.querySelector('.sb-target span').textContent = d ? d.model || d.serial : L('Sanal telefon', 'Virtual phone');
      this.root.querySelector('.sb-play').title = `${this.command('run.app').title} (${this.keyOf('run.app')})`;
      this.drawRun();
    }
    async targetMenu(anchor) {
      if (this.tools.adb) { try { const r = await api('devices'); this.devices.list = r.devices; this.devices.avds = r.avds; this.logcat.setDevices(r.devices); } catch (_) { /* the virtual phone stays available */ } }
      const set = (t) => () => { this._target = t; this.drawTarget(); };
      menu(0, 0, [
        { label: L('Sanal telefon', 'Virtual phone'), icon: 'phone', checked: this.target === 'phone', run: set('phone') },
        ...this.devices.list.filter(d => d.state === 'device').map(d => ({ label: d.model || d.serial, icon: 'devices', checked: this.target === d.serial, run: set(d.serial) })), '-',
        { label: L('Cihaz yöneticisi', 'Device manager'), run: () => this.dock.show('devices') }
      ], { anchor });
    }
    async runApp() {
      if (!this.ws.project) return;
      if (solo) { bridge.post('run'); return; }
      if (this.target === 'phone') { this.dock.show('phone'); this.phone.run(); } else await this.deploy(this.target);
    }
    /** Starts the app with the debugger. Breakpoints work on the virtual phone. */
    async debugApp(activity) {
      if (!this.ws.project) return;
      if (this.target !== 'phone') toast(L('Hata ayıklama sanal telefonda çalışır', 'Debugging works on the virtual phone'));
      this.dock.show('phone');
      this.dock.show('debug');
      if (!(await this.ws.saveAll())) return;
      if (this.debug.state) await this.phone.stop();
      try { await this.debug.push(); } catch (e) { toast(errorText(e), 'error'); return; }
      await this.phone.run(activity, { debug: true });
    }
    /** The Run and Debug buttons follow the app. */
    drawRun() {
      const b = this.root.querySelector('.sb-debug');
      const c = this.command('run.debug');
      b.classList.toggle('st-on', Boolean(this.debug.state));
      b.title = `${c.title} (${this.keyOf(c.id)})`;
      b.setAttribute('aria-label', c.title);
      this.debug.drawTools();
    }
    async buildApk() {
      if (!this.tools.canBuild) { toast(L('APK derlemek için Android SDK (platform + build-tools) gerekli', 'Building an APK needs the Android SDK (platform and build-tools)'), 'error', { label: L('Araçlar', 'Tools'), run: () => window.StudioSettings.open(this, 'tools') }); return null; }
      if (!(await this.ws.saveAll())) return null;
      return this.building(() => api('build', { id: this.ws.project.id }));
    }
    async deploy(serial) {
      if (!(await this.ws.saveAll())) return;
      const r = await this.building(() => api('deploy', { id: this.ws.project.id, serial }));
      if (r && r.deployed) { toast(L('Telefona yüklendi ve açıldı', 'Installed and started on the device')); this.logcat.setSource(serial); }
    }
    async building(job) {
      this.dock.show('build');
      this.build.start();
      try {
        const r = await job();
        this.build.done(r);
        if (r.ok) { this.ws.project.hasApk = true; this.ws.project.apkSize = r.size; }
        return r;
      } catch (e) { this.build.done({ ok: false, stage: '', error: errorText(e) }); return null; }
    }

    /* ---------- tabs ---------- */
    tab(path) { return this.tabs.get(path); }
    get active() { return this.tabs.get(this.activePath); }
    get editor() { const t = this.active; return t && t.editor; }

    open(path, { line, col, start, end, mode, focus = true, quiet = false, fixes = false } = {}) {
      if (solo && !(solo === 'design' && path === bridge.path && mode === 'design')) { bridge.post('open', { path, line, col, start, end }); return null; }
      const f = this.ws.get(path);
      if (!f) { toast(L('Dosya yok: ', 'No such file: ') + path, 'error'); return null; }
      let t = this.tabs.get(path);
      if (!t) t = this.createTab(path, f, mode);
      if (quiet) return t;
      if (mode === 'code' && t.mode === 'design') this.setMode(path, 'split');
      this.activate(path);
      if (t.editor && (line || start != null)) {
        if (t.mode === 'design') this.setMode(path, 'split');
        requestAnimationFrame(() => {
          t.editor.layout();
          const s = start != null ? start : t.editor.offsetAt(line, col);
          t.editor.setSelection(s, end != null ? end : s);
          if (fixes) t.editor.showFixes();
        });
      } else if (focus && t.editor && t.mode !== 'design') requestAnimationFrame(() => t.editor.focus());
      return t;
    }
    createTab(path, f, mode) {
      const kind = this.ws.kind(path);
      const view = el('<section class="ev"></section>');
      const t = { path, kind, view, mode: 'code' };
      this.tabs.set(path, t);
      this.edBody.appendChild(view);
      view.hidden = true;
      if (f.text == null) {
        view.classList.add('ev-image');
        view.innerHTML = f.image ? `<img src="/api/studio/raw?id=${this.ws.project.id}&path=${encodeURIComponent(path)}" alt="${esc(base(path))}"><p></p>` : `<p>${L('Bu dosya burada düzenlenemez', 'This file cannot be edited here')}</p>`;
        const img = view.querySelector('img');
        if (img) img.addEventListener('load', () => { view.querySelector('p').textContent = `${img.naturalWidth} × ${img.naturalHeight} px · ${(f.size / 1024).toFixed(1)} KB`; });
        return t;
      }
      view.innerHTML = '<div class="ev-code"></div><div class="ev-split" hidden></div><div class="ev-side" hidden></div>';
      t.code = view.querySelector('.ev-code');
      t.side = view.querySelector('.ev-side');
      t.editor = new window.CodeEditor(t.code, {
        lang: window.StudioSyntax.langOf(path), text: f.text, options: prefs.editor, labels: L, provider: this.intel.provider(path),
        onGutter: path.endsWith('.java') ? (line, e) => { if (e.type === 'contextmenu') this.debug.pointMenu(e.clientX, e.clientY, path, line); else this.debug.toggle(path, line); } : null,
        onChange: (text, info) => { if (info.source !== 'sync') this.ws.setText(path, text, 'editor'); },
        onCursor: (p) => { if (path === this.activePath) { this.cursor = p; this.status(); this.syncDesign(t, p.offset); } }
      });
      t.shown = this.ws.diags.get(path) || [];
      t.editor.setDiagnostics(t.shown);
      this.swatches(t);
      this.debug.markTab(t);
      view.querySelector('.ev-split').addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const s = e.currentTarget;
        s.setPointerCapture(e.pointerId);
        const move = (ev) => { const r = view.getBoundingClientRect(); prefs.split = Math.max(15, Math.min(85, ((ev.clientX - r.left) / r.width) * 100)); view.style.setProperty('--ev', prefs.split + '%'); };
        s.addEventListener('pointermove', move);
        s.addEventListener('pointerup', () => { s.removeEventListener('pointermove', move); savePrefs(); }, { once: true });
      });
      view.style.setProperty('--ev', (prefs.split || 42) + '%');
      const m = mode || (kind === 'layout' ? prefs.layoutMode || 'design' : kind === 'drawable' ? 'split' : 'code');
      this.setMode(path, m, true);
      return t;
    }
    setMode(path, mode, silent) {
      const t = this.tabs.get(path);
      if (!t || !t.editor || !['layout', 'drawable'].includes(t.kind)) return;
      if (t.kind === 'drawable' && mode === 'design') mode = 'split';
      t.mode = mode;
      t.code.hidden = mode === 'design';
      t.side.hidden = mode === 'code';
      t.view.querySelector('.ev-split').hidden = mode !== 'split';
      t.view.classList.toggle('ev-both', mode === 'split');
      if (t.kind === 'layout' && !silent && !solo) { prefs.layoutMode = mode; savePrefs(); }
      if (path === this.activePath) { this.materialise(t); this.drawModes(); this.saveSession(); }
      if (mode !== 'design') t.editor.layout();
    }
    /** The designer is only built once its tab is visible, because it measures views. */
    materialise(t) {
      if (t.mode === 'code') return;
      if (t.kind === 'drawable') { this.drawPreview(t); return; }
      if (t.design) { t.design.refresh(); return; }
      const ws = this.ws;
      const path = t.path;
      const app = this;
      let ctx = null;
      let ctxKey = '';
      t.design = new window.LayoutEditor(t.side, {
        L, prefs: prefs.design, savePrefs,
        getText: () => ws.text(path), setText: (text) => ws.setText(path, text, 'design'),
        title: () => { const c = ws.layoutOwner(path); const a = ws.project.activities.find(x => c && c.endsWith('/' + x.name.split('.').pop() + '.java')); return a && a.label ? ws.res.string(a.label) : ws.project.name; },
        context: () => {
          const lint = ws.diags.get(path) || [];
          if (ctxKey !== ws.version || ctx.lint !== lint) { ctxKey = ws.version; ctx = { res: ws.res, lint, methods: ws.clickMethods(), layout: (n) => ws.layoutTree(n) }; }
          return ctx;
        },
        goToCode: (n) => this.open(path, { start: n.nameStart, end: n.nameEnd, mode: 'code' }),
        createMethod: (name) => this.intel.createClickMethod(path, name), goToMethod: (name) => this.intel.goToMethod(name),
        pickResource: (types, cur) => this.pickResource(types, cur),
        setString: (name, v) => ws.setValue('string', name, v).catch(e => toast(errorText(e), 'error')),
        renameId: (a, b) => { if (ws.res.names.id.has(b)) { toast(L(`"${b}" kimliği zaten var`, `Id "${b}" already exists`), 'error'); t.design.renderProps(); return; } this.intel.applyResourceRename('id', a, b); },
        onSelect(n) { if (solo && n && !app.fromCode) bridge.post('selected', { path, start: n.nameStart }); if (t.mode === 'split' && n && !app.fromCode) { t.fromDesign = true; const p = t.editor.pos(n.start); t.editor.ta.setSelectionRange(n.nameStart, n.nameStart); t.editor.cursorMoved(true); t.editor.scroller.scrollTop = Math.max(0, (p.line - 4) * t.editor.lh); setTimeout(() => { t.fromDesign = false; }, 60); } }
      });
    }
    /** Moving the caret in split mode selects the matching view in the design. */
    syncDesign(t, offset) {
      if (!t.design || t.mode !== 'split' || t.fromDesign || document.activeElement !== t.editor.ta) return;
      clearTimeout(t.syncTimer);
      t.syncTimer = setTimeout(() => {
        const root = t.design.tree;
        const n = root && X.nodeAtOffset(root, offset);
        if (!n) return;
        this.fromCode = true;
        t.design.select(X.pathOf(n));
        this.fromCode = false;
      }, 120);
    }
    showInDesign(path, nodePath) { this.open(path, { focus: false }); const t = this.tabs.get(path); if (t.mode === 'code') this.setMode(path, 'split'); t.design.select(nodePath); }
    drawPreview(t) {
      if (t.kind !== 'drawable' || t.mode === 'code' || !t.side) return;
      const d = this.ws.res.drawable('@drawable/' + base(t.path).replace(/\.xml$/, '')) || this.ws.res.drawable('@mipmap/' + base(t.path).replace(/\.xml$/, ''));
      t.side.className = 'ev-side ev-drawable';
      t.side.innerHTML = d ? (d.svg ? d.svg : '<i></i>') : `<p class="tw-empty">${L('Önizleme yok', 'No preview')}</p>`;
      if (d && d.css) Object.assign(t.side.querySelector('i').style, d.css);
    }
    /** Colour squares next to the lines that mention a colour. */
    swatches(t) {
      if (!t.editor) return;
      const res = this.ws.res;
      const map = new Map();
      this.ws.text(t.path).split('\n').forEach((l, i) => {
        const m = /(?:"|>)(#[0-9a-fA-F]{3,8})(?="|<)/.exec(l) || /(@color\/[\w.]+|@android:color\/\w+)/.exec(l) || /\bR\.color\.(\w+)/.exec(l);
        if (!m) return;
        const c = res.color(m[0].startsWith('R.') ? '@color/' + m[1] : m[1]);
        if (c) map.set(i + 1, c);
      });
      t.editor.setGutterColors(map);
    }
    activate(path) {
      const t = this.tabs.get(path);
      const prev = this.active;
      if (prev && prev !== t) prev.view.hidden = true;
      this.activePath = path;
      t.view.hidden = false;
      this.recent = [path, ...this.recent.filter(p => p !== path)].slice(0, 30);
      if (t.editor) t.editor.layout();
      if (t !== prev || !t.design) this.materialise(t);
      this.cursor = t.editor ? { ...t.editor.pos(t.editor.ta.selectionStart), selected: 0 } : null;
      this.dock.center.classList.add('ed-has');
      this.drawTabs();
      this.drawModes();
      this.status();
      this.tree.select('f:' + path);
      this.redraw();
      if (this.dock.isOpen('structure')) this.structure.render();
      if (this.dock.isOpen('problems') && this.problems.mode === 'file') this.problems.render();
      this.saveSession();
      const b = this.tabBar.querySelector('.ed-on');
      if (b) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    close(path, force = false) {
      const t = this.tabs.get(path);
      if (!t) return;
      if (!force && this.ws.isDirty(path)) this.ws.save(path);
      clearTimeout(t.designTimer); clearTimeout(t.syncTimer);
      if (t.editor) t.editor.destroy();
      if (t.design) t.design.destroy();
      t.view.remove();
      const keys = [...this.tabs.keys()];
      this.tabs.delete(path);
      this.closed = [path, ...(this.closed || []).filter(p => p !== path)].slice(0, 20);
      if (path === this.activePath) {
        this.activePath = null;
        const next = this.recent.find(p => this.tabs.has(p)) || keys.filter(p => p !== path)[0];
        if (next) this.activate(next); else { this.dock.center.classList.remove('ed-has'); this.drawModes(); this.status(); this.structure.render(); }
      }
      this.drawTabs();
      this.saveSession();
    }
    clearTabs() { this.loading = true; for (const p of [...this.tabs.keys()]) this.close(p, true); this.loading = false; this.closed = []; }
    saveSession() {
      if (!this.ws.project || this.loading || solo) return;
      prefs.session[this.ws.project.id] = { open: [...this.tabs.keys()], active: this.activePath, modes: Object.fromEntries([...this.tabs.values()].filter(t => t.kind === 'layout').map(t => [t.path, t.mode])) };
      clearTimeout(this.sessionTimer);
      this.sessionTimer = setTimeout(savePrefs, 300);
    }
    drawTabs() {
      const names = {};
      for (const p of this.tabs.keys()) names[base(p)] = (names[base(p)] || 0) + 1;
      const html = [...this.tabs.values()].map(t => {
        const bad = (this.ws.diags.get(t.path) || []).some(d => d.severity === 'error');
        return `<div class="ed-tab${t.path === this.activePath ? ' ed-on' : ''}${bad ? ' ed-err' : ''}" role="tab" aria-selected="${t.path === this.activePath}" data-p="${esc(t.path)}" title="${esc(t.path)}"><span class="tree-ic tree-i-${fileIcon(t.path, this.ws)}">${icon(fileIcon(t.path, this.ws), 14)}</span><span>${esc(names[base(t.path)] > 1 ? base(dirOf(t.path)) + '/' + base(t.path) : base(t.path))}</span><button type="button" data-x class="${this.ws.isDirty(t.path) ? 'ed-dirty' : ''}" aria-label="${L('Kapat', 'Close')}">${icon('close', 12)}</button></div>`;
      }).join('');
      if (html !== this.tabsHtml) { this.tabsHtml = html; this.tabBar.innerHTML = html; }
    }
    drawModes() {
      const t = this.active;
      const list = !t ? [] : t.kind === 'layout' ? [['code', 'code', L('Kod', 'Code')], ['split', 'split', L('Böl', 'Split')], ['design', 'design', L('Tasarım', 'Design')]] : t.kind === 'drawable' ? [['code', 'code', L('Kod', 'Code')], ['split', 'split', L('Önizleme', 'Preview')]] : [];
      this.modeBar.hidden = !list.length;
      this.modeBar.innerHTML = list.map(([m, i, n]) => `<button type="button" data-m="${m}" class="${t.mode === m ? 'st-on' : ''}" aria-pressed="${t.mode === m}">${icon(i, 14)}<span>${n}</span></button>`).join('');
    }
    tabDown(e) {
      const b = e.target.closest('[data-p]');
      if (!b || e.button || e.target.closest('[data-x]')) return;
      const path = b.dataset.p;
      if (path !== this.activePath) this.open(path);
      const sx = e.clientX;
      let on = false;
      const move = (ev) => {
        if (!on && Math.abs(ev.clientX - sx) < 8) return;
        on = true;
        const over = document.elementFromPoint(ev.clientX, ev.clientY);
        const o = over && over.closest('.ed-tab');
        if (!o || o.dataset.p === path) return;
        const keys = [...this.tabs.keys()].filter(p => p !== path);
        const r = o.getBoundingClientRect();
        keys.splice(keys.indexOf(o.dataset.p) + (ev.clientX > r.left + r.width / 2 ? 1 : 0), 0, path);
        if (keys.join() === [...this.tabs.keys()].join()) return;
        this.tabs = new Map(keys.map(k => [k, this.tabs.get(k)]));
        this.drawTabs();
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', () => { window.removeEventListener('pointermove', move); if (on) this.saveSession(); }, { once: true });
    }
    tabMenu(e, path) {
      const others = [...this.tabs.keys()].filter(p => p !== path);
      menu(e.clientX, e.clientY, [
        { label: L('Kapat', 'Close'), key: this.keyOf('file.close'), run: () => this.close(path) },
        { label: L('Diğerlerini kapat', 'Close others'), disabled: !others.length, run: () => others.forEach(p => this.close(p)) },
        { label: L('Tümünü kapat', 'Close all'), run: () => [...this.tabs.keys()].forEach(p => this.close(p)) },
        { label: L('Kapatılanı geri aç', 'Reopen closed tab'), disabled: !(this.closed || []).length, run: () => this.run('file.reopen') }, '-',
        { label: L('Ağaçta göster', 'Select in project tree'), run: () => { this.dock.show('project'); this.tree.reveal(path); } },
        { label: L('Yeniden adlandır…', 'Rename…'), run: () => this.renamePath(path) }, { label: L('Yolu kopyala', 'Copy path'), run: () => navigator.clipboard.writeText(path) },
        this.ws.text(path) != null && { label: L('Yerel geçmiş…', 'Local history…'), run: () => this.history(path) }
      ]);
    }

    status() {
      if (!this.ws.project) return;
      const $ = (k) => this.statusEl.querySelector(`[data-s="${k}"]`);
      const c = this.ws.counts();
      $('problems').innerHTML = `${this.checking ? '<i class="ss-spin"></i>' : c.errors ? '<i class="ss-bad"></i>' : c.warnings ? '<i class="ss-warn"></i>' : '<i class="ss-ok"></i>'}${c.errors || c.warnings ? L(`${c.errors} hata, ${c.warnings} uyarı`, `${c.errors} errors, ${c.warnings} warnings`) : L('Sorun yok', 'No problems')}`;
      const p = this.cursor;
      $('pos').textContent = p ? `${p.line}:${p.col}${p.selected ? ` (${p.selected})` : ''}` : '';
      $('indent').textContent = L(`${prefs.editor.tabSize} boşluk`, `${prefs.editor.tabSize} spaces`);
      const dirty = this.ws.dirtyPaths().length;
      $('save').textContent = dirty ? L(`${dirty} kaydedilmedi`, `${dirty} unsaved`) : L('Kaydedildi', 'Saved');
      $('sdk').textContent = this.tools.sdk ? `SDK ${this.tools.api}` : L('SDK yok', 'No SDK');
      this.statusEl.querySelector('.ss-msg').textContent = this.activePath || '';
    }

    /* ---------- editing files ---------- */
    /** Applies edits through the open editor when there is one, so they can be undone. */
    edit(path, edits) {
      const t = this.tabs.get(path);
      if (t && t.editor) { t.editor.applyEdits(edits); return; }
      let s = this.ws.text(path);
      for (const e of [...edits].sort((a, b) => b.start - a.start)) s = s.slice(0, e.start) + e.text + s.slice(e.end);
      this.ws.setText(path, s, 'tool');
    }
    replaceText(path, text) { this.ws.setText(path, text, 'tool'); }
    fixesFor(d) { return this.intel.fixes(d); }
    openResource(type, name) { this.intel.openResource(type, name); }
    usagesOfResource(type, name) { this.intel.usagesOfResource(type, name); }
    renameResource(type, name) { this.intel.renameResource(type, name); }
    removeResource(type, name) { this.intel.removeResource(type, name).then(() => this.resources.render()); }
    fqName(path) { return path.slice(this.ws.project.srcPrefix.length).replace(/\.java$/, '').split('/').join('.'); }
    openSource(file, line) { const f = [...this.ws.files.keys()].find(p => p === file || base(p) === base(file)); if (f) this.open(f, { line, mode: 'code' }); }
    findInFiles(q, folder) { this.dock.show('find'); this.find.open(q, folder); }

    newItems(folder) {
      const make = (kind) => () => this.createItem(kind, null, folder);
      const j = (kind, tr, en) => ({ label: L(tr, en), icon: 'java', group: 'java', run: make(kind) });
      const r = (kind, tr, en, ic = 'xml') => ({ label: L(tr, en), icon: ic, group: 'res', run: make(kind) });
      return [
        { ...j('activity', 'Activity (ekran)…', 'Activity (screen)…'), icon: 'phone' }, { ...j('fragment', 'Fragment (ekran bölümü)…', 'Fragment (part of a screen)…'), icon: 'split' }, j('class', 'Java sınıfı…', 'Java class…'), j('interface', 'Interface…', 'Interface…'), j('enum', 'Enum…', 'Enum…'), j('adapter', 'Liste adaptörü…', 'List adapter…'), { ...j('sqlite', 'SQLite veritabanı sınıfı…', 'SQLite database class…'), icon: 'database' }, '-',
        r('layout', 'Layout…', 'Layout…', 'design'), r('menu', 'Menü…', 'Menu…'), r('shape', 'Şekil (shape)…', 'Shape drawable…', 'image'), r('selector', 'Durum listesi (selector)…', 'State list (selector)…', 'image'), r('vector', 'Vektör simge…', 'Vector drawable…', 'image'), r('values', 'Values dosyası…', 'Values file…'), '-',
        { label: L('Klasör…', 'Folder…'), icon: 'folder', run: () => this.newFolder(folder) }, { label: L('Dosya…', 'File…'), icon: 'file', run: () => this.newFile(folder) }
      ];
    }
    newMenu(anchor, folder) { menu(0, 0, this.newItems(folder), { anchor }); }
    async createItem(kind, name, folder = '') {
      const java = ['activity', 'fragment', 'class', 'interface', 'enum', 'adapter', 'sqlite'].includes(kind);
      const sample = { activity: 'IkinciActivity', fragment: 'ListeFragment', class: 'Ogrenci', interface: 'Dinleyici', enum: 'Durum', adapter: 'OgrenciAdapter', sqlite: 'Veritabani', layout: 'satir_ogrenci', menu: 'ana_menu', shape: 'arka_plan', selector: 'dugme', vector: 'ic_simge', values: 'dimens' }[kind] || 'yeni';
      const submit = async (v, k = kind) => {
        await this.ws.saveAll();
        const r = await api('newItem', { id: this.ws.project.id, kind: k, name: v, folder, lang: prefs.lang });
        await this.ws.sync();
        r.files.forEach(f => this.open(f));
      };
      if (name) { try { await submit(name); } catch (e) { toast(errorText(e), 'error'); } return; }
      const roots = ['LinearLayout', 'FrameLayout', 'RelativeLayout', 'ScrollView', 'TableLayout', 'GridLayout', ...(this.ws.project.kind === 'gradle' ? [window.StudioAndroid.CL] : [])];
      dialog({
        title: java ? L('Yeni Java dosyası', 'New Java file') : L('Yeni kaynak dosyası', 'New resource file'),
        body: `<label class="st-field"><span>${L('Ad', 'Name')}</span><input type="text" value="${sample}" spellcheck="false" autofocus></label>${kind === 'layout' ? `<label class="st-field"><span>${L('Kök bileşen', 'Root element')}</span><select>${roots.map(r => `<option>${r}</option>`).join('')}</select></label>` : ''}${kind === 'activity' ? `<p class="st-hint">${L('Java sınıfı, layout dosyası ve AndroidManifest.xml kaydı birlikte oluşturulur', 'Creates the Java class, its layout and the AndroidManifest.xml entry')}</p>` : ''}`,
        actions: [{ label: L('Vazgeç', 'Cancel') }, { label: L('Oluştur', 'Create'), primary: true, run: async (d) => {
          try { await submit(d.$('input').value, kind === 'layout' ? 'layout:' + d.$('select').value : kind); return true; } catch (e) { d.error(errorText(e)); return false; }
        } }]
      });
    }
    async newFolder(folder) {
      const v = await prompt({ title: L('Yeni klasör', 'New folder'), label: L('Klasör yolu', 'Folder path'), value: folder ? folder + '/' : '', ok: L('Oluştur', 'Create'), cancel: L('Vazgeç', 'Cancel') });
      if (v) await this.fileAction(() => api('mkdir', { id: this.ws.project.id, path: v.replace(/\/+$/, '') }));
    }
    async newFile(folder) {
      const v = await prompt({ title: L('Yeni dosya', 'New file'), label: L('Dosya yolu', 'File path'), value: (folder ? folder + '/' : '') + 'notlar.txt', ok: L('Oluştur', 'Create'), cancel: L('Vazgeç', 'Cancel'), validate: p => (this.ws.files.has(p) ? L('Bu adla bir dosya zaten var', 'A file with this name already exists') : p ? '' : ' ') });
      if (v && await this.fileAction(() => api('write', { id: this.ws.project.id, path: v, text: '' }))) this.open(v);
    }
    async fileAction(run) {
      try { await run(); await this.ws.sync(); return true; } catch (e) { toast(errorText(e), 'error'); return false; }
    }
    async removePath(path, uses = 0) {
      if (!path) return;
      const text = (uses ? L(`Bu kaynak ${uses} yerde kullanılıyor. `, `This resource is used in ${uses} places. `) : '') + L(`${path} silinsin mi? Bir kopyası .cache/studio/trash klasöründe saklanır.`, `Delete ${path}? A copy is kept in .cache/studio/trash.`);
      if (!(await confirm({ title: L('Sil', 'Delete'), text, ok: L('Sil', 'Delete'), cancel: L('Vazgeç', 'Cancel'), danger: true }))) return;
      for (const p of [...this.tabs.keys()]) if (p === path || p.startsWith(path + '/')) this.close(p, true);
      for (const p of this.ws.dirtyPaths()) if (p === path || p.startsWith(path + '/')) this.ws.get(p).text = this.ws.get(p).saved;
      await this.fileAction(() => api('remove', { id: this.ws.project.id, path }));
    }
    async renamePath(path) {
      if (!path) return;
      const ws = this.ws;
      const f = ws.get(path);
      if (f && path.endsWith('.java') && path.startsWith(ws.project.srcPrefix)) {
        const name = base(path).replace(/\.java$/, '');
        const m = new RegExp(`\\b(?:class|interface|enum)\\s+${name}\\b`).exec(f.text);
        if (m) { this.intel.rename(path, m.index + m[0].length - 1); return; }
      }
      const kind = f && path.startsWith(ws.project.resPrefix) && path.slice(ws.project.resPrefix.length).split('/')[0].split('-')[0];
      if (kind && kind !== 'values') { this.intel.renameResource(kind, base(path).replace(/\.9\.png$|\.[^.]+$/, '')); return; }
      const v = await prompt({ title: L('Yeniden adlandır', 'Rename'), label: L('Yeni ad', 'New name'), value: base(path), ok: L('Değiştir', 'Rename'), cancel: L('Vazgeç', 'Cancel') });
      if (v && v !== base(path)) await this.moveFile(path, (dirOf(path) ? dirOf(path) + '/' : '') + v);
    }
    async moveFile(from, to) {
      if (from === to) return;
      const ws = this.ws;
      this.intel.updatePackage(from, to);
      if (!(await ws.saveAll())) return;
      const keys = [...this.tabs.keys()];
      const moved = keys.filter(p => p === from || p.startsWith(from + '/'));
      const active = this.activePath;
      const map = (p) => (p === from ? to : p.startsWith(from + '/') ? to + p.slice(from.length) : p);
      if (!(await this.fileAction(async () => { await api('rename', { id: ws.project.id, from, to }); this.debug.fileMoved(map); moved.forEach(p => this.close(p, true)); }))) return;
      for (const p of moved) if (ws.files.has(map(p))) this.open(map(p), { quiet: true });
      if (moved.length) { const order = keys.map(map).filter(p => this.tabs.has(p)); this.tabs = new Map(order.map(p => [p, this.tabs.get(p)])); if (ws.files.has(map(active))) this.open(map(active)); }
    }
    pickImages() {
      const i = el('<input type="file" accept=".png,.jpg,.jpeg,.webp,.gif,.svg,.ttf,.otf,.mp3,.wav,.ogg" multiple hidden>');
      document.body.appendChild(i);
      i.addEventListener('change', () => { this.importFiles([...i.files]); i.remove(); });
      i.click();
    }
    async importFiles(list) {
      const map = { ı: 'i', ğ: 'g', ü: 'u', ş: 's', ö: 'o', ç: 'c' };
      let n = 0;
      for (const f of list) {
        const m = /^(.*)\.([^.]+)$/.exec(f.name);
        const ext = m ? m[2].toLowerCase() : '';
        const folder = /^(ttf|otf)$/.test(ext) ? 'font' : /^(mp3|wav|ogg)$/.test(ext) ? 'raw' : 'drawable';
        const name = (m ? m[1] : f.name).toLocaleLowerCase('tr').replace(/[ığüşöç]/g, c => map[c]).replace(/[^a-z0-9_]+/g, '_').replace(/^(?=[^a-z])/, 'img_');
        const base64 = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.readAsDataURL(f); });
        try { await api('upload', { id: this.ws.project.id, path: `${this.ws.project.resPrefix}${folder}/${name}.${ext}`, base64 }); n++; } catch (e) { toast(`${f.name}: ${errorText(e)}`, 'error'); }
      }
      await this.ws.sync();
      if (n) toast(L(`${n} dosya eklendi`, `${n} files added`));
    }
    newValue(type, name = '') {
      const names = { string: L('metin', 'string'), color: L('renk', 'color'), dimen: L('ölçü', 'dimension') };
      return new Promise((resolve) => {
        let done = null;
        dialog({
          title: L(`Yeni ${names[type]}`, `New ${names[type]}`),
          body: `<label class="st-field"><span>${L('Ad', 'Name')}</span><input type="text" data-k="n" value="${esc(name)}" spellcheck="false" ${name ? '' : 'autofocus'}></label><label class="st-field"><span>${L('Değer', 'Value')}</span><span class="st-duo"><input type="text" data-k="v" value="${{ string: '', color: '#2BD987', dimen: '16dp' }[type]}" spellcheck="false" ${name ? 'autofocus' : ''}>${type === 'color' ? '<input type="color" value="#2bd987">' : ''}</span></label>`,
          onOpen: (d) => { const c = d.$('input[type=color]'); if (c) c.addEventListener('input', () => { d.$('[data-k=v]').value = c.value.toUpperCase(); }); },
          actions: [{ label: L('Vazgeç', 'Cancel') }, { label: L('Ekle', 'Add'), primary: true, run: async (d) => {
            const n = d.$('[data-k=n]').value.trim();
            const v = d.$('[data-k=v]').value;
            const bad = this.intel.checkName(type)(n) || (type === 'color' && !/^(#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|@color\/\w+)$/i.test(v) ? L('Renk #RRGGBB biçiminde olmalı', 'The color must look like #RRGGBB') : type === 'dimen' && !/^-?[\d.]+(dp|sp|px)$/.test(v) ? L('Ölçü 16dp gibi olmalı', 'The dimension must look like 16dp') : '');
            if (bad) { d.error(bad); return false; }
            await this.ws.setValue(type, n, v);
            done = n;
            return true;
          } }],
          onClose: () => { this.resources.render(); resolve(done); }
        });
      });
    }
    /** Resolves with "@type/name", a raw value, or null when cancelled. */
    pickResource(types, current) {
      const res = this.ws.res;
      return new Promise((resolve) => {
        let out = null;
        const body = el(`<div class="rp"><input type="search" placeholder="${L('Ara', 'Search')}" autofocus><div class="rp-list"></div></div>`);
        const list = body.querySelector('.rp-list');
        const draw = () => {
          const q = body.querySelector('input').value.toLowerCase();
          list.innerHTML = types.map(t => [...(res.names[t] || [])].filter(n => n.toLowerCase().includes(q)).map(n => {
            const ref = `@${t}/${n}`;
            const c = t === 'color' ? res.color(ref) : '';
            const d = t === 'drawable' ? res.drawable(ref) : null;
            return `<button type="button" data-v="${ref}" class="${ref === current ? 'st-on' : ''}"><span class="rp-ic">${c ? `<i style="background:${esc(c)}"></i>` : d && d.svg ? d.svg : d && d.url ? `<img src="${esc(d.url)}" alt="">` : ''}</span><b>${esc(ref)}</b><small>${esc(t === 'string' ? res.values.string[n] : t === 'dimen' ? res.values.dimen[n] : t === 'color' ? c : '')}</small></button>`;
          }).join('')).join('') || `<p class="tw-empty">${L('Sonuç yok', 'No results')}</p>`;
        };
        body.querySelector('input').addEventListener('input', draw);
        const create = types.find(t => ['string', 'color', 'dimen'].includes(t));
        const dlg = dialog({
          title: L('Kaynak seç', 'Pick a resource'), body, wide: true,
          actions: create ? [{ label: L('Yeni oluştur…', 'Create new…'), run: () => { pending = this.newValue(create).then(n => (n ? `@${create}/${n}` : null)); } }] : [],
          onClose: async () => { resolve(pending ? await pending : out); }
        });
        let pending = null;
        list.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) { out = b.dataset.v; dlg.close(); } });
        draw();
      });
    }

    /* ---------- local history ---------- */
    async history(path) {
      let items;
      try { items = (await api('history', { id: this.ws.project.id, path })).items; } catch (e) { toast(errorText(e), 'error'); return; }
      if (!items.length) { toast(L('Bu dosya için henüz geçmiş yok', 'No history for this file yet')); return; }
      const body = el(`<div class="hs"><div class="hs-list">${items.map((i, k) => `<button type="button" data-ts="${i.ts}" class="${k ? '' : 'st-on'}">${esc(new Date(i.ts).toLocaleString(prefs.lang === 'en' ? 'en-GB' : 'tr-TR'))}</button>`).join('')}</div><div class="hs-diff"></div></div>`);
      let text = '';
      const show = async (ts) => {
        body.querySelectorAll('[data-ts]').forEach(b => b.classList.toggle('st-on', b.dataset.ts === String(ts)));
        text = (await api('history', { id: this.ws.project.id, path, ts })).text;
        body.querySelector('.hs-diff').innerHTML = diffHtml(text, this.ws.text(path) || '');
      };
      body.querySelector('.hs-list').addEventListener('click', (e) => { const b = e.target.closest('[data-ts]'); if (b) show(b.dataset.ts); });
      dialog({ title: `${L('Yerel geçmiş', 'Local history')}: ${base(path)}`, body, wide: true, actions: [{ label: L('Kapat', 'Close') }, { label: L('Bu sürüme dön', 'Restore this version'), primary: true, run: () => { this.replaceText(path, text.replace(/\r\n/g, '\n')); } }] });
      show(items[0].ts);
    }

    /* ---------- commands ---------- */
    defineCommands() {
      const c = [];
      const add = (id, group, tr, en, key, ic, run, when) => c.push({ id, group, title: L(tr, en), key, icon: ic, run, when });
      const ed = () => this.editor;
      const at = (f) => () => { const e = ed(); if (e) f(e); };
      const pos = () => ed().ta.selectionStart;
      const proj = () => Boolean(this.ws.project);
      const inEd = () => Boolean(ed());
      add('file.new', 'file', 'Yeni dosya…', 'New file…', 'Alt+Insert', 'plus', () => menu(innerWidth / 2 - 110, 120, this.newItems(this.activePath ? dirOf(this.activePath) : '')), proj);
      add('file.newProject', 'file', 'Yeni proje…', 'New project…', '', 'plus', () => this.newProject());
      add('file.openFolder', 'file', 'Klasör aç…', 'Open folder…', 'Ctrl+O', 'folder', () => window.StudioWelcome.openFolder(this));
      add('file.save', 'file', 'Kaydet', 'Save', 'Ctrl+S', 'file', async () => {
        const p = this.activePath;
        if (p && this.ws.text(p) != null) { if (prefs.importsOnSave && p.endsWith('.java')) await this.intel.organize(p, { quiet: true }); if (prefs.formatOnSave && !(this.ws.diags.get(p) || []).some(d => d.severity === 'error')) await this.intel.format(p); }
        if (await this.ws.saveAll()) this.redraw();
      }, proj);
      add('file.close', 'file', 'Sekmeyi kapat', 'Close tab', 'Alt+W', 'close', () => this.close(this.activePath), () => Boolean(this.activePath));
      add('file.reopen', 'file', 'Kapatılan sekmeyi aç', 'Reopen closed tab', 'Alt+Shift+T', 'undo', () => { const p = (this.closed || []).find(x => this.ws.files.has(x)); if (p) { this.closed = this.closed.filter(x => x !== p); this.open(p); } }, proj);
      add('file.import', 'file', 'Resim / font / ses içe aktar…', 'Import images, fonts, sounds…', '', 'image', () => this.pickImages(), proj);
      add('project.libraries', 'file', 'Kütüphaneler…', 'Libraries…', 'Alt+Shift+L', 'library', () => window.StudioLibraries.open(this), proj);
      add('file.history', 'file', 'Yerel geçmiş…', 'Local history…', '', 'history', () => this.history(this.activePath), inEd);
      add('file.zip', 'file', 'Projeyi ZIP olarak indir', 'Download project as ZIP', '', 'apk', async () => { await this.ws.saveAll(); try { await api('zip', { id: this.ws.project.id }); download('zip', this.ws.project.id); } catch (e) { toast(errorText(e), 'error'); } }, proj);
      add('settings.open', 'file', 'Ayarlar…', 'Settings…', 'Ctrl+Alt+S', 'settings', () => window.StudioSettings.open(this));
      add('file.home', 'file', 'Projeyi kapat', 'Close project', '', 'home', () => this.goHome(), proj);

      add('edit.undo', 'edit', 'Geri al', 'Undo', 'Ctrl+Z', 'undo', at(e => e.undo()), inEd);
      add('edit.redo', 'edit', 'Yinele', 'Redo', 'Ctrl+Shift+Z', 'redo', at(e => e.redo()), inEd);
      add('edit.find', 'edit', 'Bul', 'Find', 'Ctrl+F', 'find', at(e => { if (this.active.mode === 'design') this.setMode(this.activePath, 'split'); e.openFind(false); }), inEd);
      add('edit.replace', 'edit', 'Bul ve değiştir', 'Replace', 'Ctrl+H', 'find', at(e => { if (this.active.mode === 'design') this.setMode(this.activePath, 'split'); e.openFind(true); }), inEd);
      add('edit.comment', 'edit', 'Yorum satırı yap / kaldır', 'Toggle comment', 'Ctrl+/', '', at(e => e.toggleComment()), inEd);
      add('edit.duplicate', 'edit', 'Satırı çoğalt', 'Duplicate line', 'Ctrl+D', '', at(e => e.duplicate()), inEd);
      add('edit.deleteLine', 'edit', 'Satırı sil', 'Delete line', 'Ctrl+Y', '', at(e => e.deleteLine()), inEd);
      add('edit.moveUp', 'edit', 'Satırı yukarı taşı', 'Move line up', 'Alt+Shift+ArrowUp', '', at(e => e.moveLine(-1)), inEd);
      add('edit.moveDown', 'edit', 'Satırı aşağı taşı', 'Move line down', 'Alt+Shift+ArrowDown', '', at(e => e.moveLine(1)), inEd);

      const V = [['project', 'Proje', 'Project', 'Alt+1', 'folder'], ['resources', 'Kaynaklar', 'Resources', 'Alt+2', 'resources'], ['find', 'Bul', 'Find', 'Alt+3', 'find'], ['phone', 'Sanal Telefon', 'Virtual Phone', 'Alt+4', 'phone'], ['devices', 'Cihazlar', 'Devices', 'Alt+5', 'devices'], ['problems', 'Sorunlar', 'Problems', 'Alt+6', 'problems'], ['structure', 'Yapı', 'Structure', 'Alt+7', 'structure'], ['database', 'Veritabanı', 'Database', 'Alt+Shift+S', 'database'], ['logcat', 'Logcat', 'Logcat', 'Alt+8', 'logcat'], ['build', 'Derleme', 'Build', 'Alt+9', 'build'], ['todo', 'TODO', 'TODO', 'Alt+0', 'todo']];
      for (const [id, tr, en, k, ic] of V) add('view.' + id, 'view', tr, en, k, ic, () => this.dock.toggle(id), proj);
      add('layout.toggleAll', 'view', 'Tüm araç pencerelerini gizle / göster', 'Hide or restore all tool windows', 'Ctrl+Shift+F12', 'dock', () => this.dock.toggleAll(), proj);
      add('view.mode', 'view', 'Kod / Böl / Tasarım', 'Code / Split / Design', 'Alt+Shift+D', 'split', () => { const t = this.active; const o = t.kind === 'layout' ? ['code', 'split', 'design'] : ['code', 'split']; this.setMode(t.path, o[(o.indexOf(t.mode) + 1) % o.length]); }, () => Boolean(this.active && ['layout', 'drawable'].includes(this.active.kind)));
      add('view.zoomIn', 'view', 'Yazıyı büyüt', 'Increase font size', 'Ctrl+Alt+ArrowUp', '', () => { prefs.editor.fontSize = Math.min(32, prefs.editor.fontSize + 1); savePrefs(); this.look(); });
      add('view.zoomOut', 'view', 'Yazıyı küçült', 'Decrease font size', 'Ctrl+Alt+ArrowDown', '', () => { prefs.editor.fontSize = Math.max(9, prefs.editor.fontSize - 1); savePrefs(); this.look(); });
      for (const [id, tr, en] of [['classic', 'Yerleşim: Android Studio', 'Layout: Android Studio'], ['code', 'Yerleşim: Kod yazma', 'Layout: Coding'], ['design', 'Yerleşim: Tasarım', 'Layout: Design'], ['phone', 'Yerleşim: Test', 'Layout: Testing']]) add('layout.' + id, 'view', tr, en, '', 'dock', () => { this.dock.setState(JSON.parse(JSON.stringify(PRESETS[id]))); this.dock.save(); }, proj);

      add('search.everywhere', 'navigate', 'Her yerde ara…', 'Search everywhere…', 'Ctrl+K', 'search', () => window.StudioSearch.open(this, 'all'));
      add('nav.file', 'navigate', 'Dosyaya git…', 'Go to file…', 'Ctrl+P', 'file', () => window.StudioSearch.open(this, 'files'), proj);
      add('nav.symbol', 'navigate', 'Sınıf veya metoda git…', 'Go to class or method…', 'Ctrl+Alt+N', 'structure', () => window.StudioSearch.open(this, 'symbols'), proj);
      add('nav.action', 'navigate', 'Komut bul…', 'Find action…', 'Ctrl+Shift+A', 'wand', () => window.StudioSearch.open(this, 'actions'));
      add('nav.recent', 'navigate', 'Son dosyalar', 'Recent files', 'Ctrl+E', 'history', () => window.StudioSearch.open(this, 'recent'), proj);
      add('nav.line', 'navigate', 'Satıra git…', 'Go to line…', 'Ctrl+G', '', async () => { const e = ed(); if (!e) return; const v = await prompt({ title: L('Satıra git', 'Go to line'), label: L('Satır:sütun', 'Line:column'), value: `${this.cursor.line}:${this.cursor.col}`, ok: L('Git', 'Go'), cancel: L('Vazgeç', 'Cancel') }); if (v) { const [l, k] = v.split(':').map(Number); if (l) e.gotoLine(l, k || 1); } }, inEd);
      add('nav.definition', 'navigate', 'Tanıma git', 'Go to definition', 'Ctrl+B', '', () => this.intel.goTo(this.activePath, pos()), inEd);
      add('nav.usages', 'navigate', 'Kullanımları bul', 'Find usages', 'Alt+F7', 'find', () => this.intel.usages(this.activePath, pos()), inEd);
      add('nav.related', 'navigate', 'Layout / Activity arasında geç', 'Switch between layout and activity', 'Ctrl+Alt+Home', '', () => {
        const p = this.activePath;
        if (this.ws.kind(p) === 'layout') { this.open(this.ws.layoutOwner(p)); return; }
        const m = /R\.layout\.(\w+)/.exec(this.ws.text(p) || '');
        if (m) this.openResource('layout', m[1]); else toast(L('Bu sınıfın layoutu yok', 'This class has no layout'));
      }, inEd);
      add('nav.nextProblem', 'navigate', 'Sonraki hata', 'Next problem', 'F2', 'problems', () => {
        const l = (this.ws.diags.get(this.activePath) || []).slice().sort((a, b) => a.start - b.start);
        const errs = l.some(d => d.severity === 'error') ? l.filter(d => d.severity === 'error') : l;
        const n = errs.find(d => d.start > pos()) || errs[0];
        if (n) this.open(this.activePath, { start: n.start, end: n.start, mode: 'code' });
      }, inEd);
      add('nav.findFiles', 'navigate', 'Dosyalarda ara…', 'Find in files…', 'Ctrl+Shift+F', 'find', () => { const e = ed(); const s = e ? e.getText().slice(e.ta.selectionStart, e.ta.selectionEnd) : ''; this.findInFiles(s.includes('\n') ? '' : s); }, proj);
      add('nav.nextTab', 'navigate', 'Sonraki sekme', 'Next tab', 'Alt+ArrowRight', '', () => { const k = [...this.tabs.keys()]; if (k.length) this.open(k[(k.indexOf(this.activePath) + 1) % k.length]); }, proj);
      add('nav.prevTab', 'navigate', 'Önceki sekme', 'Previous tab', 'Alt+ArrowLeft', '', () => { const k = [...this.tabs.keys()]; if (k.length) this.open(k[(k.indexOf(this.activePath) - 1 + k.length) % k.length]); }, proj);

      add('code.fix', 'code', 'Düzeltmeleri göster', 'Show fixes and intentions', 'Alt+Enter', 'wand', at(async e => { if (!(await e.showFixes())) toast(L('Burada öneri yok', 'No suggestions here')); }), inEd);
      add('code.complete', 'code', 'Kod tamamla', 'Code completion', 'Ctrl+Space', '', at(e => { e.focus(); e.requestCompletion(true); }), inEd);
      add('code.format', 'code', 'Kodu biçimlendir', 'Reformat code', 'Ctrl+Alt+L', 'wand', () => this.intel.format(this.activePath), inEd);
      add('code.imports', 'code', 'Importları düzenle', 'Optimise imports', 'Ctrl+Alt+O', '', () => this.intel.organize(this.activePath), () => inEd() && this.activePath.endsWith('.java'));
      add('code.generate', 'code', 'Kod üret…', 'Generate…', 'Ctrl+Alt+Insert', '', () => this.intel.generate(this.activePath), () => inEd() && this.activePath.endsWith('.java'));
      add('code.surround', 'code', 'try / catch içine al', 'Surround with try/catch', 'Ctrl+Alt+T', '', () => { const e = ed(); this.intel.surround(this.activePath, e.ta.selectionStart, e.ta.selectionEnd, 'Exception'); }, () => inEd() && this.activePath.endsWith('.java'));
      add('refactor.rename', 'code', 'Yeniden adlandır…', 'Rename…', 'Shift+F6', '', () => this.intel.rename(this.activePath, pos()), inEd);

      add('run.app', 'run', 'Uygulamayı çalıştır', 'Run app', 'Shift+F10', 'run', () => this.runApp(), proj);
      add('run.current', 'run', 'Açık ekranı çalıştır', 'Run current activity', 'Ctrl+Shift+F10', 'run', () => { let p = this.activePath; if (p && this.ws.kind(p) === 'layout') p = this.ws.layoutOwner(p); if (!p || !/Activity\.java$/.test(p)) { toast(L('Bir Activity veya layout dosyası aç', 'Open an activity or a layout first')); return; } this.dock.show('phone'); this.phone.run(this.fqName(p)); }, proj);
      add('run.debug', 'run', 'Uygulamada hata ayıkla', 'Debug app', 'Shift+F9', 'bug', () => this.debugApp(), proj);
      add('run.stop', 'run', 'Durdur', 'Stop', 'Ctrl+F2', 'stop', () => this.phone.stop(), () => Boolean(this.phone && this.phone.running));
      const paused = () => this.debug.state === 'paused';
      const javaLine = () => inEd() && this.activePath.endsWith('.java') && Boolean(this.cursor);
      add('debug.resume', 'run', 'Devam et', 'Resume', 'F9', 'resume', () => this.debug.command('resume'), paused);
      add('debug.pause', 'run', 'Duraklat', 'Pause', '', 'pause', () => this.debug.command('pause'), () => this.debug.state === 'running');
      add('debug.over', 'run', 'Sonraki satıra geç', 'Step over', 'F8', 'stepOver', () => this.debug.command('over'), paused);
      add('debug.into', 'run', 'Metodun içine gir', 'Step into', 'F7', 'stepInto', () => this.debug.command('into'), paused);
      add('debug.out', 'run', 'Metottan çık', 'Step out', 'Shift+F8', 'stepOut', () => this.debug.command('out'), paused);
      add('debug.runTo', 'run', 'İmlece kadar çalıştır', 'Run to cursor', 'Alt+F9', 'toCursor', () => this.debug.runTo(this.activePath, this.cursor.line), () => paused() && javaLine());
      add('debug.toggle', 'run', 'Kesme noktası koy / kaldır', 'Toggle breakpoint', 'Ctrl+F8', 'dot', () => this.debug.toggle(this.activePath, this.cursor.line), javaLine);
      add('debug.mute', 'run', 'Kesme noktalarını sustur', 'Mute breakpoints', '', 'mute', () => this.debug.setMuted(!this.debug.data.muted), proj);
      add('debug.view', 'run', 'Hata ayıklama penceresi', 'Debug window', 'Ctrl+Shift+F8', 'bug', () => this.dock.toggle('debug'), proj);
      add('build.apk', 'run', 'APK derle', 'Build APK', 'Ctrl+F9', 'build', () => this.buildApk(), proj);
      add('build.download', 'run', 'APK indir', 'Download APK', '', 'apk', () => download('apk', this.ws.project.id), () => proj() && this.ws.project.hasApk);
      add('run.devices', 'run', 'Cihaz yöneticisi', 'Device manager', '', 'devices', () => this.dock.show('devices'), proj);

      add('help.keys', 'help', 'Klavye kısayolları', 'Keyboard shortcuts', 'F1', '', () => window.StudioSettings.open(this, 'keys'));
      if (!bridge) add('help.lessons', 'help', 'Ders sayfasına dön', 'Back to the lessons', '', 'book', () => { location.href = '/'; }, () => this.lessons);
      add('help.docs', 'help', 'Android belgeleri', 'Android documentation', '', 'book', () => openUrl('https://developer.android.com/reference/packages'));
      this.commands = c;
    }
    command(id) { return this.commands.find(c => c.id === id); }
    keyOf(id) { const c = this.command(id); return c ? (prefs.keymap[id] !== undefined ? prefs.keymap[id] : c.key) || '' : ''; }
    enabled(c) { return !c.when || c.when(); }
    run(id) { const c = this.command(id); if (c && this.enabled(c)) { closeMenu(); return c.run(); } return undefined; }
    /** Normalised name of a key press, or '' when it must stay a typed character. */
    keyName(e) {
      if (e.getModifierState('AltGraph')) return '';
      let k = e.key;
      if (/^Key[A-Z]$/.test(e.code) && !/^[a-zA-Z]$/.test(k)) k = e.code.slice(3);
      if (/^Digit\d$/.test(e.code) && !e.shiftKey) k = e.code.slice(5);
      if (['Control', 'Shift', 'Alt', 'Meta', 'Dead', 'Unidentified'].includes(k)) return '';
      if (k === ' ') k = 'Space';
      if (k.length === 1) k = k.toUpperCase();
      const symbol = k.length === 1 && !/[A-Z0-9]/.test(k);
      return `${e.ctrlKey || e.metaKey ? 'Ctrl+' : ''}${e.altKey ? 'Alt+' : ''}${e.shiftKey && !symbol ? 'Shift+' : ''}${k}`;
    }
    key(e) {
      this.cleanShift = e.key === 'Shift' && !e.ctrlKey && !e.altKey && !e.metaKey && (!e.repeat);
      if (e.key !== 'Shift') this.lastShift = 0;
      if (e.defaultPrevented || e.isComposing) return;
      const name = this.keyName(e);
      if (!name || (name.length === 1)) return;
      const c = this.commands.find(x => this.keyOf(x.id) === name && this.enabled(x)) || this.commands.find(x => this.keyOf(x.id) === name);
      if (!c || (solo && !SOLO_KEYS.includes(c.id))) return;
      const a = document.activeElement;
      const typing = a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !a.classList.contains('ce-input');
      if (typing && (c.group === 'edit' || c.group === 'code' || !/^(Ctrl|Alt|Shift\+F|F\d)/.test(name))) return;
      e.preventDefault();
      if (this.enabled(c)) c.run();
    }

    drawMenus() {
      const groups = [['file', L('Dosya', 'File')], ['edit', L('Düzen', 'Edit')], ['view', L('Görünüm', 'View')], ['navigate', L('Git', 'Navigate')], ['code', L('Kod', 'Code')], ['run', L('Çalıştır', 'Run')], ['help', L('Yardım', 'Help')]];
      const host = this.root.querySelector('.sb-menus');
      host.innerHTML = groups.map(([g, t]) => `<button type="button" role="menuitem" data-g="${g}">${t}</button>`).join('');
      const open = (b) => {
        host.querySelectorAll('.st-on').forEach(x => x.classList.remove('st-on'));
        const list = this.commands.filter(c => c.group === b.dataset.g && (c.id !== 'help.lessons' || this.lessons));
        menu(0, 0, list.map(c => ({ label: c.title, icon: c.icon, key: this.keyOf(c.id).replace('Arrow', ''), disabled: !this.enabled(c), run: () => c.run() })), { anchor: b });
        // Sliding along the menu bar switches menus, like in a desktop application.
        const layer = document.querySelector('.st-menu-layer');
        layer.addEventListener('pointermove', (e) => { const o = [...host.children].find(x => { const r = x.getBoundingClientRect(); return e.clientX >= r.left && e.clientX < r.right && e.clientY >= r.top && e.clientY < r.bottom; }); if (o && o !== b && !e.target.closest('.st-menu')) open(o); });
      };
      host.addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b) open(b); });
    }
    drawToolbar() {
      const ids = (prefs.toolbar || TOOLBAR).filter(id => id === '|' || this.command(id));
      this.toolbarEl.innerHTML = ids.map(id => { if (id === '|') return '<hr>'; const c = this.command(id); return `<button type="button" class="st-ib" data-c="${id}" title="${esc(c.title)}${this.keyOf(id) ? ` (${esc(this.keyOf(id))})` : ''}" aria-label="${esc(c.title)}">${c.icon ? icon(c.icon) : `<b>${esc(c.title.slice(0, 2))}</b>`}</button>`; }).join('');
    }
  }
  App.TOOLBAR = TOOLBAR;

  /** Line diff (old -> new) with a few lines of context. */
  function diffHtml(a, b) {
    const A = a.replace(/\r/g, '').split('\n');
    const B = b.replace(/\r/g, '').split('\n');
    let s = 0;
    while (s < A.length && s < B.length && A[s] === B[s]) s++;
    let e = 0;
    while (e < A.length - s && e < B.length - s && A[A.length - 1 - e] === B[B.length - 1 - e]) e++;
    const x = A.slice(s, A.length - e);
    const y = B.slice(s, B.length - e);
    const out = [];
    const line = (c, t, n) => out.push(`<div class="hs-${c}"><small>${n || ''}</small>${esc(t) || ' '}</div>`);
    for (let i = Math.max(0, s - 4); i < s; i++) line('same', A[i], i + 1);
    if (x.length * y.length > 4e6) { x.forEach(t => line('del', t)); y.forEach((t, i) => line('add', t, s + i + 1)); } else {
      const w = y.length + 1;
      const m = new Uint32Array((x.length + 1) * w);
      for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) m[i * w + j] = x[i] === y[j] ? m[(i + 1) * w + j + 1] + 1 : Math.max(m[(i + 1) * w + j], m[i * w + j + 1]);
      let i = 0; let j = 0;
      while (i < x.length || j < y.length) {
        if (i < x.length && j < y.length && x[i] === y[j]) { line('same', x[i], s + j + 1); i++; j++; } else if (j >= y.length || (i < x.length && m[(i + 1) * w + j] >= m[i * w + j + 1])) line('del', x[i++]); else { line('add', y[j], s + j + 1); j++; }
      }
    }
    for (let i = A.length - e; i < Math.min(A.length, A.length - e + 4); i++) line('same', A[i], i + 1 + B.length - A.length);
    return x.length || y.length ? out.join('') : `<p class="tw-empty">${L('Şu anki dosyayla aynı', 'Identical to the current file')}</p>`;
  }

  window.StudioApp = App;
  window.addEventListener('DOMContentLoaded', () => { window.studio = new App(); });
})();
