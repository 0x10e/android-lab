/*
 * Virtual phone: shows the screens of the app session that runs on the server
 * and sends touches, text and system buttons back to it.
 */
(function () {
  'use strict';
  const { Renderer } = window.StudioRender;
  const { icon, el, menu, esc } = window.StudioUI;
  const { api, errorText, prefs, savePrefs, L } = window.StudioCore;

  class Phone {
    /** hooks: { ws, beforeRun(): Promise<bool>, onCompileError(diags), onLogs(list), goTo(file, line), onState(running), startDebug(), onBuild(), where(frame) -> { path, line } } */
    constructor(hooks) {
      Object.assign(this, hooks);
      this.pending = new Map();
      this.sent = new Map();
      this.queue = Promise.resolve();
      this.screen = null;
      this.running = false;
      const b = (a, ic, tr, en) => `<button type="button" class="st-ib" data-a="${a}" title="${L(tr, en)}" aria-label="${L(tr, en)}">${icon(ic)}</button>`;
      this.el = el(`<div class="ph"><div class="ph-stage"><div class="ph-frame"><div class="ph-dev dev">
        <div class="dev-status"><span class="ph-clock"></span><span class="ph-stat">${icon('wifi', 13)}<i></i></span></div>
        <div class="ph-app"><div class="dev-bar"></div><div class="dev-content"></div></div>
        <div class="dev-nav"><button type="button" data-a="recents" aria-label="${L('Yeniden aç', 'Reopen')}"><i class="ph-sq"></i></button><button type="button" data-a="home" aria-label="${L('Ana ekran', 'Home')}"><i class="ph-ci"></i></button><button type="button" data-a="back" aria-label="${L('Geri', 'Back')}"><i class="ph-tr"></i></button></div>
        <div class="ph-layer"></div><div class="ph-paused" role="status" hidden></div><div class="ph-toasts" aria-live="polite"></div></div></div></div></div>`);
      this.actions = el(`<span class="ph-tools">${b('run', 'run', 'Çalıştır', 'Run')}${b('debug', 'bug', 'Hata ayıkla', 'Debug')}${b('stop', 'stop', 'Durdur', 'Stop')}${b('rotate', 'rotate', 'Döndür', 'Rotate')}${b('dark', 'moon', 'Koyu mod', 'Dark mode')}${b('more', 'phone', 'Telefon ayarları', 'Phone settings')}</span>`);
      this.$ = (s) => this.el.querySelector(s);
      this.dev = this.$('.ph-dev');
      this.content = this.$('.dev-content');
      this.bar = this.$('.dev-bar');
      this.layer = this.$('.ph-layer');
      this.actions.addEventListener('click', (e) => { const x = e.target.closest('[data-a]'); if (x) this.action(x.dataset.a, x); });
      this.$('.dev-nav').addEventListener('click', (e) => { const x = e.target.closest('[data-a]'); if (x) this.action(x.dataset.a, x); });
      for (const host of [this.content, this.layer]) {
        host.addEventListener('click', (e) => this.tap(e));
        host.addEventListener('pointerdown', (e) => this.press(e));
      }
      // The view under a finger must not be replaced: the browser would drop the click. The new screen is drawn after the click.
      for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => { clearTimeout(this.longTimer); if (this.holding) setTimeout(() => this.release()); });
      this.$('.ph-paused').addEventListener('click', (e) => {
        const a = e.target.closest('[data-a]');
        if (!a || !this.paused) return;
        if (a.dataset.a === 'resume') api('debug', { id: this.ws.project.id, op: 'resume' }).catch(() => {});
        else { const w = this.where(this.pausedAt()); this.goTo(w.path, w.line); }
      });
      this.bar.addEventListener('click', (e) => {
        const m = e.target.closest('[data-m]');
        if (m) this.send({ type: 'menu', id: Number(m.dataset.m) });
        else if (e.target.closest('[data-o]')) this.overflow(e.target.closest('[data-o]'));
      });
      new ResizeObserver(() => this.fit()).observe(this.$('.ph-stage'));
      setInterval(() => this.clock(), 20000);
      this.clock();
      this.applyPrefs();
      this.idle();
    }
    clock() { this.$('.ph-clock').textContent = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); }

    applyPrefs() {
      const p = prefs.phone;
      const d = window.StudioDevices.find(x => x.id === p.device) || window.StudioDevices[0];
      this.w = p.landscape ? d.h : d.w;
      this.h = p.landscape ? d.w : d.h;
      this.dev.style.width = this.w + 'px';
      this.dev.style.height = this.h + 'px';
      this.dev.classList.toggle('dev-dark', p.dark);
      this.actions.querySelector('[data-a=dark]').classList.toggle('st-on', p.dark);
      this.fit();
      if (this.screen) this.draw(this.screen);
    }
    fit() {
      const s = this.$('.ph-stage');
      if (!s.clientWidth) return;
      const scale = prefs.phone.zoom === 'fit' ? Math.max(.2, Math.min(1.2, (s.clientWidth - 28) / this.w, (s.clientHeight - 28) / this.h)) : prefs.phone.zoom;
      this.dev.style.transform = `scale(${scale})`;
      this.$('.ph-frame').style.width = this.w * scale + 'px';
      this.$('.ph-frame').style.height = this.h * scale + 'px';
    }

    action(a, btn) {
      const p = prefs.phone;
      const redo = () => { savePrefs(); this.applyPrefs(); if (this.paused) this.recreate = true; else if (this.running) this.send({ type: 'recreate' }); };
      if (a === 'run') this.run();
      if (a === 'debug') this.startDebug();
      if (a === 'stop') this.stop();
      if (a === 'rotate') { p.landscape = !p.landscape; redo(); }
      if (a === 'dark') { p.dark = !p.dark; redo(); }
      if (a === 'back') this.send({ type: 'back' });
      if (a === 'home' && this.running && !this.paused) { this.send({ type: 'home' }); this.homeScreen(true); }
      if (a === 'recents' && this.running && !this.paused) this.resume();
      if (a === 'more') {
        const set = (k, v) => () => { p[k] = v; savePrefs(); this.applyPrefs(); };
        menu(0, 0, [
          { label: L('Cihaz', 'Device'), items: window.StudioDevices.map(d => ({ label: `${d.name}  ${d.w}×${d.h}`, checked: d.id === p.device, run: set('device', d.id) })) },
          { label: L('Yazı boyutu', 'Font size'), items: [0.85, 1, 1.15, 1.3, 1.5].map(v => ({ label: `${Math.round(v * 100)}%`, checked: p.fontScale === v, run: set('fontScale', v) })) },
          { label: L('Yakınlık', 'Zoom'), items: [['fit', L('Sığdır', 'Fit')], [0.5, '50%'], [0.75, '75%'], [1, '100%']].map(([v, label]) => ({ label, checked: p.zoom === v, run: set('zoom', v) })) }, '-',
          { label: L('Activity’yi yeniden oluştur', 'Recreate the activity'), disabled: !this.running, run: () => this.send({ type: 'recreate' }) },
          { label: L('Uygulama verisini temizle', 'Clear app data'), run: async () => { await api('clearData', { id: this.ws.project.id }).catch(() => {}); this.setRunning(false); this.idle(); } }
        ], { anchor: btn });
      }
    }

    setRunning(on) { this.running = on; this.actions.querySelector('[data-a=run] .ic').outerHTML = icon(on ? 'refresh' : 'run'); this.actions.querySelector('[data-a=stop]').disabled = !on; this.onState(on); }

    /** Resolves with whether the app started. A debug run waits for a start that is under way. */
    async run(activity, { debug = false } = {}) {
      while (debug && this.starting) await this.starting;
      if (this.starting || !this.ws.project) return false;
      this.starting = this.start(activity, debug);
      try { return await this.starting; } finally { this.starting = null; }
    }
    async start(activity, debug) {
      this.mode = debug;
      const id = this.ws.project.id;
      this.message(`<i class="av-spinner"></i><p>${L('Derleniyor ve başlatılıyor…', 'Compiling and starting…')}</p>`);
      try {
        if (!(await this.beforeRun())) { this.idle(); return false; }
        const r = await api('run', { id, activity, debug });
        if (!this.ws.project || this.ws.project.id !== id) return false;
        if (!r.ok) {
          this.setRunning(false);
          if (r.onlyOnDevice) {
            const first = r.diagnostics.find(d => d.severity === 'error');
            this.message(`<b class="ph-bad">${L('Bu uygulama gerçek cihaz istiyor', 'This app needs a real device')}</b><p>${L('Kodda hata yok, ama sanal telefon kullandığın bir kütüphaneyi tanımıyor. APK derleyip telefonda veya emülatörde çalıştır.', 'The code is fine, but the virtual phone does not know one of its libraries. Build the APK and run it on a phone or an emulator.')}</p><p><small>${esc(first ? first.message : '')}</small></p><button type="button" class="st-btn" data-p>${L('APK derle', 'Build APK')}</button>`);
            this.layer.querySelector('[data-p]').addEventListener('click', () => this.onBuild());
            return false;
          }
          const n = r.diagnostics.filter(d => d.severity === 'error').length;
          this.message(`<b class="ph-bad">${L(`${n} derleme hatası`, `${n} compile error${n === 1 ? '' : 's'}`)}</b><p>${esc(r.diagnostics[0] ? r.diagnostics[0].message : '')}</p><button type="button" class="st-btn" data-p>${L('Hatalara git', 'Show problems')}</button>`);
          this.layer.querySelector('[data-p]').addEventListener('click', () => this.onCompileError(r.diagnostics));
          this.onCompileError(r.diagnostics);
          return false;
        }
        this.pending.clear();
        this.sent.clear();
        this.screen = null;
        this.setRunning(true);
        this.onLogs([{ level: 'I', tag: 'Studio', message: (debug ? L('Hata ayıklama ile başlatıldı', 'Started in the debugger') : L('Başlatıldı', 'Started')) + ` (${r.ms} ms)`, time: Date.now() }], true);
        this.apply(r.screen);
        return true;
      } catch (e) {
        this.setRunning(false);
        this.message(`<b class="ph-bad">${L('Başlatılamadı', 'Could not start')}</b><p>${esc(errorText(e))}</p>`);
        return false;
      }
    }
    async stop() { if (!this.running) return; this.setRunning(false); this.idle(); await api('stop', { id: this.ws.project.id }).catch(() => {}); }
    /** Follows the debugger: a paused app shows where it is paused and takes no touches. */
    debug({ state, ...info }) {
      if (!['running', 'paused', 'ended'].includes(state)) return;
      clearTimeout(this.pauseTimer);
      const box = this.$('.ph-paused');
      this.debugging = state !== 'ended';
      this.paused = state === 'paused' ? info : null;
      if (this.paused) {
        const f = this.pausedAt();
        const w = f && f.user ? this.where(f) : null;
        box.innerHTML = `<div>${icon('pause', 20)}<b>${L('Uygulama duraklatıldı', 'The app is paused')}</b>${info.exception ? `<p>${esc(info.exception.message)}</p>` : ''}${w ? `<button type="button" class="ph-at" data-a="line">${esc(w.path.split('/').pop())}:${w.line}</button>` : ''}<button type="button" class="st-btn st-primary" data-a="resume">${icon('resume', 14)}${L('Devam et', 'Continue')}</button></div>`;
        box.hidden = false;
        if (document.activeElement && this.dev.contains(document.activeElement)) document.activeElement.blur();
        return;
      }
      // A step only takes a moment: hiding the notice at once would make the phone flicker.
      this.pauseTimer = setTimeout(() => { box.hidden = true; }, this.debugging ? 180 : 0);
      if (!this.debugging) { this.recreate = false; return; }
      this.flushText();
      if (this.recreate) { this.recreate = false; this.send({ type: 'recreate' }); }
    }
    pausedAt() { return this.paused.frames.find(f => f.index === this.paused.frame) || this.paused.frames[0]; }
    /** Shows the state of a freshly opened project. */
    attach(screen, debug) {
      this.debug(debug || { state: 'ended' });
      this.pending.clear();
      this.screen = null;
      this.dev.querySelector('.ph-toasts').replaceChildren();
      if (screen && screen.alive) { this.setRunning(true); this.apply(screen); } else { this.setRunning(false); this.idle(); }
    }
    resume() { this.layer.replaceChildren(); this.layer.className = 'ph-layer'; this.send({ type: 'resume' }); }

    message(html) {
      this.layer.className = 'ph-layer ph-msg';
      this.layer.innerHTML = html;
    }
    idle() {
      this.content.replaceChildren();
      this.bar.replaceChildren();
      this.bar.hidden = true;
      this.screen = null;
      this.homeScreen(false);
    }
    homeScreen(paused) {
      const name = this.ws.project ? this.ws.project.name : '';
      this.layer.className = 'ph-layer ph-home';
      this.layer.innerHTML = `<div class="ph-time">${esc(this.$('.ph-clock').textContent)}</div><button type="button" class="ph-icon" data-launch><span>${esc((name || 'A')[0].toUpperCase())}</span><small>${esc(name)}</small></button><p>${paused ? L('Uygulama arka planda. Dönmek için simgeye dokun.', 'The app is in the background. Tap the icon to return.') : L('Çalıştırmak için simgeye dokun (Shift+F10)', 'Tap the icon to run the app (Shift+F10)')}</p>`;
      this.layer.querySelector('[data-launch]').addEventListener('click', (e) => { e.stopPropagation(); if (paused && this.running) this.resume(); else this.run(); });
    }

    /* ---------- events to the app ---------- */
    send(ev) {
      if (!this.running) return this.queue;
      if (ev.type === 'text') {
        this.pending.set(ev.key, ev.value);
        clearTimeout(this.textTimer);
        this.textTimer = setTimeout(() => this.flushText(), 120);
        return this.queue;
      }
      if (ev.type === 'progress') {
        // Only the newest slider position matters.
        const busy = this.progress;
        this.progress = ev;
        if (!busy) this.queue = this.queue.then(() => { const p = this.progress; this.progress = null; return this.dispatch(p); });
        return this.queue;
      }
      if (this.paused) return this.queue;
      this.flushText();
      this.queue = this.queue.then(() => this.dispatch(ev));
      return this.queue;
    }
    flushText() {
      clearTimeout(this.textTimer);
      if (this.paused) return; // sent when the app goes on
      for (const [key, value] of this.pending) {
        if (this.sent.get(key) === value) continue;
        this.sent.set(key, value);
        this.queue = this.queue.then(async () => {
          await this.dispatch({ type: 'text', key, value }, () => { if (this.pending.get(key) === value) this.pending.delete(key); if (this.sent.get(key) === value) this.sent.delete(key); });
        });
      }
    }
    async dispatch(event, done = () => {}) {
      if (!this.running) return;
      const id = this.ws.project.id;
      try {
        const r = await api('dispatch', { id, event });
        done();
        // At a breakpoint the answer is only the old screen; the new one follows as an event.
        if (this.ws.project && this.ws.project.id === id && !r.paused) this.apply(r.screen);
      } catch (e) {
        done();
        if (!this.running) return;
        this.setRunning(false);
        this.message(`<b class="ph-bad">${L('Uygulama durdu', 'The app stopped')}</b><p>${esc(errorText(e))}</p>`);
      }
    }

    release() {
      this.holding = false;
      const s = this.held;
      this.held = null;
      if (s && this.running) this.draw(s);
    }
    press(e) {
      // An open drop-down list swallows the pointerup event.
      this.holding = !e.target.closest('select');
      if (e.target.matches('input[type=range]')) return;
      const t = this.target(e.target);
      clearTimeout(this.longTimer);
      this.suppress = false;
      if (!t) return;
      t.el.classList.add('av-down');
      setTimeout(() => t.el.classList.remove('av-down'), 180);
      if (t.ev.type === 'click' || t.ev.type === 'itemClick') this.longTimer = setTimeout(() => { this.suppress = true; this.release(); this.send({ ...t.ev, type: t.ev.type === 'click' ? 'longClick' : 'itemLongClick' }); }, 550);
    }
    /** Android gives a touch to the deepest clickable view, then to the list row around it. */
    target(from) {
      for (let x = from; x && x !== this.content && x !== this.layer; x = x.parentElement) {
        if (x.dataset.list !== undefined) { const n = this.find(x.dataset.list); return n && { el: x, ev: { type: 'itemClick', key: n.node.key, position: Number(x.dataset.pos) } }; }
        if (!x.classList.contains('av')) continue;
        if (x.classList.contains('av-disabled')) return null;
        const n = this.find(x.dataset.key);
        if (!n) continue;
        if (x.classList.contains('av-checkable')) { const on = n.node.attrs['android:checked'] === 'true'; return { el: x, ev: { type: 'toggle', key: n.node.key, checked: /Radio/.test(n.node.tag) ? true : !on } }; }
        if (x.classList.contains('av-click')) return { el: x, ev: { type: 'click', key: n.node.key } };
      }
      return null;
    }
    find(key) { for (const r of [this.dialogRenderer, this.renderer]) { const n = r && r.nodes.get(String(key)); if (n) return n; } return null; }
    tap(e) {
      if (this.suppress) { this.suppress = false; return; }
      if (e.target.closest('input,select,textarea') && !e.target.closest('.av-checkable')) return;
      const t = this.target(e.target);
      if (t) this.send(t.ev);
    }

    /* ---------- screens from the app ---------- */
    apply(screen) {
      if (this.screen && screen.seq != null && this.screen.seq != null && screen.seq < this.screen.seq) { this.side(screen); return; }
      this.side(screen);
      if (screen.crashed) { this.crash(screen); return; }
      if (!screen.alive) { this.setRunning(false); this.idle(); return; }
      if (!this.running) return;
      this.draw(screen);
    }
    /** Toasts, logs and warnings are delivered once, so they are handled even for an old screen. */
    side(screen) {
      const c = screen.crashed;
      const logs = (screen.logs || []).map(l => (c && l.tag === 'AndroidRuntime' ? { ...l, file: c.file, line: c.line } : l));
      if (c && !logs.some(l => l.level === 'E' && /^(AndroidRuntime|ActivityManager)$/.test(l.tag))) logs.push({ level: 'E', tag: 'AndroidRuntime', message: 'FATAL EXCEPTION: main\n' + (c.stack || c.message), time: Date.now(), file: c.file, line: c.line });
      for (const w of screen.warnings || []) logs.push({ level: 'W', tag: 'Studio', message: w, time: Date.now() });
      if (screen.external) { this.toast(L('Dış uygulama açılırdı: ', 'Would open another app: ') + [screen.external.action, screen.external.data].filter(Boolean).join(' '), 3500); logs.push({ level: 'I', tag: 'Intent', message: `${screen.external.action} ${screen.external.data || ''}`, time: Date.now() }); }
      if (logs.length) this.onLogs(logs);
      for (const t of screen.toasts || []) this.toast(t.text, t.duration === 'long' ? 3500 : 2000);
    }
    toast(text, ms) {
      const host = this.$('.ph-toasts');
      const t = el(`<div class="ph-toast">${esc(text)}</div>`);
      host.appendChild(t);
      while (host.children.length > 3) host.firstElementChild.remove();
      setTimeout(() => t.remove(), ms);
    }
    crash(screen) {
      const c = screen.crashed;
      this.setRunning(false);
      this.message(`<b class="ph-bad">${L(`${esc(this.ws.project.name)} durdu`, `${esc(this.ws.project.name)} has stopped`)}</b><p class="ph-ex">${esc(c.message)}</p>${c.file ? `<button type="button" class="st-btn st-primary" data-g>${esc(c.file.split('/').pop())}:${c.line}</button>` : ''}<button type="button" class="st-btn" data-r>${L('Yeniden başlat', 'Restart')}</button>`);
      const g = this.layer.querySelector('[data-g]');
      if (g) g.addEventListener('click', () => this.goTo(c.file, c.line));
      this.layer.querySelector('[data-r]').addEventListener('click', () => { if (this.mode) this.startDebug(); else this.run(); });
    }

    draw(screen) {
      if (this.holding) { this.held = screen; return; }
      const same = this.screen && this.screen.activity === screen.activity && this.screen.stackDepth === screen.stackDepth;
      this.screen = screen;
      const res = this.ws.res;
      const p = prefs.phone;
      const scrolls = new Map([...this.el.querySelectorAll('.av-scroll')].map(x => [x.dataset.key, [x.scrollTop, x.scrollLeft]]));
      const act = document.activeElement;
      const field = act && this.el.contains(act) && act.closest('.av') ? { key: act.closest('.av').dataset.key, s: act.selectionStart, e: act.selectionEnd, tag: act.tagName } : null;

      const make = () => new Renderer({ res, dark: p.dark, fontScale: p.fontScale, pending: this.pending, L, onEvent: (ev) => this.send(ev) });
      this.dev.style.setProperty('--accent-a', res.theme.accent);
      this.$('.dev-status').style.background = res.theme.primaryDark;
      this.drawBar(screen, res);
      this.renderer = make();
      if (screen.tree) {
        const root = this.renderer.render(screen.tree);
        this.content.replaceChildren(root);
        this.renderer.solve(root);
        if (!same) { root.classList.add('ph-enter'); }
      } else { this.content.replaceChildren(); }
      this.drawDialog(screen.dialog, make);

      for (const [k, [t, l]] of scrolls) { const x = this.el.querySelector(`.av-scroll[data-key="${k}"]`); if (x && same) { x.scrollTop = t; x.scrollLeft = l; } }
      if (field) {
        const x = this.el.querySelector(`.av[data-key="${field.key}"] :is(input,textarea,select)`);
        if (x) { x.focus({ preventScroll: true }); if (field.s != null && x.setSelectionRange && /text|password|TEXTAREA/i.test(x.type || x.tagName)) x.setSelectionRange(Math.min(field.s, x.value.length), Math.min(field.e, x.value.length)); }
      }
    }
    drawBar(screen, res) {
      this.bar.hidden = !res.theme.actionBar || screen.actionBar === false;
      this.bar.style.background = res.theme.primary;
      const items = screen.menu || [];
      const shown = items.filter(i => /always|ifRoom/.test(i.showAsAction || '')).slice(0, 3);
      this.more = items.filter(i => !shown.includes(i));
      this.bar.innerHTML = `<span class="ph-title">${esc(screen.title || '')}</span>${shown.map(i => { const d = i.icon && res.drawable(i.icon); return `<button type="button" data-m="${i.id}" title="${esc(i.title)}">${d && d.svg ? d.svg : d && d.url ? `<img src="${esc(d.url)}" alt="">` : esc(i.title)}</button>`; }).join('')}${this.more.length ? '<button type="button" data-o aria-label="Menu">⋮</button>' : ''}`;
    }
    overflow(anchor) {
      const conv = (i) => ({ label: i.title, disabled: i.enabled === false, items: i.items && i.items.length ? i.items.map(conv) : undefined, run: () => this.send({ type: 'menu', id: i.id }) });
      menu(0, 0, this.more.map(conv), { anchor });
    }
    drawDialog(d, make) {
      this.layer.replaceChildren();
      this.layer.className = 'ph-layer' + (d ? ' ph-dim' : '');
      this.dialogRenderer = null;
      if (!d) return;
      const box = el(`<div class="ph-dlg" role="dialog">${d.title ? `<h3>${esc(d.title)}</h3>` : ''}${d.message ? `<p>${esc(d.message)}</p>` : ''}<div class="ph-dview"></div>${(d.items || []).length ? `<div class="ph-ditems">${d.items.map((t, i) => { const on = (d.checked || []).includes(i); return `<button type="button" data-i="${i}">${d.choice === 'single' ? `<i class="av-radio${on ? ' av-on' : ''}"></i>` : d.choice === 'multi' ? `<i class="av-check${on ? ' av-on' : ''}"></i>` : ''}${esc(t)}</button>`; }).join('')}</div>` : ''}<footer>${d.neutral ? `<button type="button" data-b="neutral">${esc(d.neutral)}</button><span></span>` : ''}${d.negative ? `<button type="button" data-b="negative">${esc(d.negative)}</button>` : ''}${d.positive ? `<button type="button" data-b="positive">${esc(d.positive)}</button>` : ''}</footer></div>`);
      this.layer.appendChild(box);
      if (d.view) {
        this.dialogRenderer = make();
        const root = this.dialogRenderer.render(d.view);
        box.querySelector('.ph-dview').appendChild(root);
        this.dialogRenderer.solve(root);
      }
      box.addEventListener('click', (e) => {
        const b = e.target.closest('[data-b]');
        const i = e.target.closest('[data-i]');
        if (b) this.send({ type: 'dialog', button: b.dataset.b });
        else if (i) this.send({ type: 'dialog', button: 'item', index: Number(i.dataset.i) });
      });
      this.layer.onclick = (e) => { if (e.target === this.layer && d.cancelable !== false && this.layer.classList.contains('ph-dim')) this.send({ type: 'dialog', button: 'cancel' }); };
    }
  }
  window.StudioPhone = Phone;
})();
