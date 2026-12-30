/*
 * Virtual phone: shows the screens of the app session that runs on the server
 * and sends touches, text and system buttons back to it.
 */
(function () {
  'use strict';
  const { Renderer } = window.StudioRender;
  const { Painter } = window.StudioPaint;
  const { icon, el, menu, esc } = window.StudioUI;
  const { api, errorText, prefs, savePrefs, L } = window.StudioCore;

  /** Pixels of a 420 dpi screen; the default phone is exactly 1080 x 2400 (see LabFormat). */
  const pixels = (dp) => { const px = Math.round(dp * 2.625); return [1080, 2400].find(n => Math.abs(n - px) < 4) || px; };

  class Phone {
    /** hooks: { ws, beforeRun(): Promise<bool>, onCompileError(diags), onLogs(list), goTo(file, line), onState(running), startDebug(), onBuild(), where(frame) -> { path, line } } */
    constructor(hooks) {
      Object.assign(this, hooks);
      this.pending = new Map();
      this.sent = new Map();
      this.queue = Promise.resolve();
      this.bitmaps = new Map(); // '@bitmap/id.version' -> data URL, or a promise for it
      this.boxes = new Map(); // places of the views the app already knows
      this.touches = [];
      this.painter = new Painter((ref) => this.bitmap(ref));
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
      this.shade = new window.StudioShade(this);
      this.actions.addEventListener('click', (e) => { const x = e.target.closest('[data-a]'); if (x) this.action(x.dataset.a, x); });
      this.$('.dev-nav').addEventListener('click', (e) => { const x = e.target.closest('[data-a]'); if (x) this.action(x.dataset.a, x); });
      for (const host of [this.content, this.layer]) {
        host.addEventListener('click', (e) => this.tap(e));
        host.addEventListener('pointerdown', (e) => this.press(e));
      }
      // The view under a finger must not be replaced: the browser would drop the click. The new screen is drawn after the click.
      for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, (e) => { clearTimeout(this.longTimer); this.drop(e); if (this.holding) setTimeout(() => this.release()); });
      this.$('.ph-paused').addEventListener('click', (e) => {
        const a = e.target.closest('[data-a]');
        if (!a || !this.paused) return;
        if (a.dataset.a === 'resume') api('debug', { id: this.ws.project.id, op: 'resume' }).catch(() => {});
        else { const w = this.where(this.pausedAt()); this.goTo(w.path, w.line); }
      });
      this.bar.addEventListener('click', (e) => {
        const x = e.target.closest('[data-ev],[data-more]');
        if (x) this.part(x);
      });
      window.addEventListener('pointermove', (e) => this.drag(e));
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
      if (this.screen) this.draw(this.screen, true);
    }
    display() { return { w: pixels(Math.min(this.w, this.h)) / 2.625, h: pixels(Math.max(this.w, this.h)) / 2.625, ...(this.w > this.h ? { w: pixels(this.w) / 2.625, h: pixels(this.h) / 2.625 } : {}) }; }
    /** Pixels of the app for one CSS pixel. */
    get density() { return pixels(this.w) / this.w; }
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
      const redo = () => { savePrefs(); this.applyPrefs(); if (this.paused) this.recreate = true; else if (this.running) this.send({ type: 'recreate', orientation: p.landscape ? 'landscape' : 'portrait', display: this.display() }); };
      if (a === 'run') this.run();
      if (a === 'debug') this.startDebug();
      if (a === 'stop') this.stop();
      if (a === 'rotate') { p.landscape = !p.landscape; redo(); }
      if (a === 'dark') { p.dark = !p.dark; redo(); }
      const open = !this.shade.box.hidden;
      if (a === 'back' || a === 'home' || a === 'recents') this.shade.toggle(false);
      if (a === 'back' && !open) this.send({ type: 'back' });
      if (a === 'home' && this.running && !this.paused) { this.send({ type: 'home' }); this.homeScreen(true); }
      if (a === 'recents' && this.running && !this.paused) this.resume();
      if (a === 'more') {
        const set = (k, v) => () => { p[k] = v; savePrefs(); this.applyPrefs(); };
        menu(0, 0, [
          { label: L('Cihaz', 'Device'), items: window.StudioDevices.map(d => ({ label: `${d.name}  ${d.w}×${d.h}`, checked: d.id === p.device, run: set('device', d.id) })) },
          { label: L('Yazı boyutu', 'Font size'), items: [0.85, 1, 1.15, 1.3, 1.5].map(v => ({ label: `${Math.round(v * 100)}%`, checked: p.fontScale === v, run: set('fontScale', v) })) },
          { label: L('Yakınlık', 'Zoom'), items: [['fit', L('Sığdır', 'Fit')], [0.5, '50%'], [0.75, '75%'], [1, '100%']].map(([v, label]) => ({ label, checked: p.zoom === v, run: set('zoom', v) })) }, '-',
          { label: L('Activity’yi yeniden oluştur', 'Recreate the activity'), disabled: !this.running, run: () => this.send({ type: 'recreate' }) },
          { label: L('Sistem olayı gönder', 'Send a system event'), disabled: !this.running || Boolean(this.paused), items: this.events() },
          { label: L('Uygulama verisini temizle', 'Clear app data'), run: async () => { await api('clearData', { id: this.ws.project.id }).catch(() => {}); this.setRunning(false); this.idle(); } }
        ], { anchor: btn });
      }
    }

    /** What the system tells apps with a broadcast. */
    events() {
      const send = (action, more) => () => this.send({ type: 'system', action: 'android.intent.action.' + action, ...more });
      const pair = (tr, en, action) => [{ label: L(tr, en) + L(': açık', ': on'), run: send(action, { on: true }) }, { label: L(tr, en) + L(': kapalı', ': off'), run: send(action, { on: false }) }];
      return [
        { label: L('Pil', 'Battery'), items: [100, 50, 15, 5].map(level => ({ label: level + '%', run: send('BATTERY_CHANGED', { level }) })) },
        { label: L('Şarj aleti takıldı', 'Charger connected'), run: send('BATTERY_CHANGED', { on: true }) }, { label: L('Şarj aleti çıkarıldı', 'Charger disconnected'), run: send('BATTERY_CHANGED', { on: false }) }, '-',
        ...pair('Uçak modu', 'Airplane mode', 'AIRPLANE_MODE'), '-', { label: L('Kulaklık takıldı', 'Headset plugged in'), run: send('HEADSET_PLUG', { on: true }) }, { label: L('Kulaklık çıkarıldı', 'Headset unplugged'), run: send('HEADSET_PLUG', { on: false }) }, '-',
        { label: L('Ekran kapandı', 'Screen off'), run: send('SCREEN_OFF') }, { label: L('Ekran açıldı', 'Screen on'), run: send('SCREEN_ON') }, '-',
        { label: L('Telefon açıldı (boot)', 'Phone started (boot)'), run: send('BOOT_COMPLETED') }, { label: L('Saat değiştirildi', 'Time changed'), run: send('TIME_SET') }
      ];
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
      this.message(`<i class="av-spinner"></i><p>${L('Derleniyor ve başlatılıyor…', 'Compiling and starting…')}</p><small class="ph-line"></small>`);
      try {
        if (!(await this.beforeRun())) { this.idle(); return false; }
        const r = await api('run', { id, activity, debug, display: this.display() });
        if (!this.ws.project || this.ws.project.id !== id) return false;
        if (!r.ok) {
          this.setRunning(false);
          if (r.onlyOnDevice) {
            const first = r.diagnostics.find(d => d.severity === 'error');
            this.message(`<b class="ph-bad">${L('Bu uygulama gerçek cihaz istiyor', 'This app needs a real device')}</b><p>${L('Kodda hata yok, ama sanal telefon kullandığın bir kütüphaneyi tanımıyor. APK derleyip telefonda veya emülatörde çalıştır.', 'The code is fine, but the virtual phone does not know one of its libraries. Build the APK and run it on a phone or an emulator.')}</p>${(r.left || []).length ? `<p>${esc(r.left.join(', '))}</p>` : ''}<p><small>${esc(first ? first.message : '')}</small></p><button type="button" class="st-btn" data-p>${L('APK derle', 'Build APK')}</button>`);
            this.layer.querySelector('[data-p]').addEventListener('click', () => this.onBuild());
            return false;
          }
          const n = r.diagnostics.filter(d => d.severity === 'error').length;
          this.message(`<b class="ph-bad">${L(`${n} derleme hatası`, `${n} compile error${n === 1 ? '' : 's'}`)}</b><p>${esc((r.diagnostics.find(d => d.severity === 'error') || { message: '' }).message)}</p><button type="button" class="st-btn" data-p>${L('Hatalara git', 'Show problems')}</button>`);
          this.layer.querySelector('[data-p]').addEventListener('click', () => this.onCompileError(r.diagnostics));
          this.onCompileError(r.diagnostics);
          return false;
        }
        this.fresh();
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
    /** What happens while the app is being prepared. */
    preparing(line) { const x = this.layer.querySelector('.ph-line'); if (x) x.textContent = line; }
    /** Forgets everything about the last run. */
    fresh() {
      for (const m of [this.pending, this.sent, this.bitmaps, this.boxes]) m.clear();
      this.painter.clear();
      this.touches = [];
      this.screen = null;
      this.next = null;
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
      this.fresh();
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
      this.next = null;
      this.shade.update(null);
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
      if (s && this.running && !this.next) this.draw(s);
    }
    press(e) {
      // An open drop-down list swallows the pointerup event.
      this.holding = !e.target.closest('select');
      this.gesture = null;
      if (e.target.matches('input[type=range]')) return;
      if (this.running && !this.paused && e.button === 0 && this.finger(e)) return;
      this.gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, from: e.target };
      const t = this.target(e.target);
      clearTimeout(this.longTimer);
      this.suppress = false;
      if (!t) return;
      t.el.classList.add('av-down');
      setTimeout(() => t.el.classList.remove('av-down'), 180);
      if (t.ev.type === 'click' || t.ev.type === 'itemClick') this.longTimer = setTimeout(() => { this.suppress = true; this.release(); this.send({ ...t.ev, type: t.ev.type === 'click' ? 'longClick' : 'itemLongClick' }); }, 550);
    }
    /* ---------- the finger itself, for views and activities that handle touches ---------- */
    finger(e) {
      let key = null;
      let wanted = false;
      for (let x = e.target; x && x !== this.content && x !== this.layer; x = x.parentElement) {
        if (x.matches('input,textarea,select,button,[data-ev],[data-more],[data-list]')) return false;
        if (!x.classList.contains('av')) continue;
        if (key == null) key = Number(x.dataset.key);
        const n = this.find(x.dataset.key);
        if (n && n.node.touch) { wanted = true; break; }
        if (x.classList.contains('av-click') || x.classList.contains('av-checkable')) return false;
      }
      if (key == null && this.screen && this.screen.tree && this.content.contains(e.target)) key = this.screen.tree.key;
      if (key == null || !wanted && !(this.screen && this.screen.touch && !this.screen.dialog)) return false;
      this.holding = false;
      this.suppress = true;
      clearTimeout(this.longTimer);
      this.gesture = { id: e.pointerId, x: e.clientX, y: e.clientY, from: e.target, finger: key };
      try { this.dev.setPointerCapture(e.pointerId); } catch (_) { /* the pointer is gone already */ }
      const origins = {};
      for (let n = this.find(key); n; ) {
        const b = n.el.getBoundingClientRect();
        origins[n.node.key] = this.point({ clientX: b.left, clientY: b.top });
        const up = n.el.parentElement && n.el.parentElement.closest('.av');
        n = up && this.dev.contains(up) ? this.find(up.dataset.key) : null;
      }
      this.touch(0, [e], { key, origins });
      return true;
    }
    /** A place on the page in pixels of the phone. */
    point(e) {
      const b = this.dev.getBoundingClientRect();
      const k = this.density * this.dev.offsetWidth / b.width;
      return [Math.round((e.clientX - b.left) * k * 10) / 10, Math.round((e.clientY - b.top) * k * 10) / 10];
    }
    /** Everything that happens while an answer is on its way is sent together. */
    touch(action, events, more = {}) {
      const points = events.map(x => [...this.point(x), Math.round(x.timeStamp)]);
      const last = this.touches[this.touches.length - 1];
      if (action === 2 && last && last.action === 2) last.points.push(...points);
      else this.touches.push({ type: 'touch', action, points, ...more });
      if (this.touching) return;
      this.touching = true;
      this.queue = this.queue.then(async () => {
        try { while (this.touches.length && this.running) await this.dispatch(this.touches.shift()); } finally { this.touching = false; }
      });
    }

    /** A button of a toolbar, a tab, an entry of a menu ... */
    part(x) {
      if (x.dataset.more) this.overflow(x, JSON.parse(x.dataset.more));
      else this.send({ ...JSON.parse(x.dataset.ev), key: x.closest('.av') ? Number(x.closest('.av').dataset.key) : undefined });
    }

    /* ---------- swiping: pagers, side menus, sheets, pull to refresh ---------- */
    drag(e) {
      const g = this.gesture;
      if (!g || e.pointerId !== g.id || !this.running || this.paused) return;
      const k = this.dev.getBoundingClientRect().width / this.dev.offsetWidth || 1;
      const dx = (e.clientX - g.x) / k;
      const dy = (e.clientY - g.y) / k;
      if (g.finger != null) {
        if (!g.kept && Math.max(Math.abs(dx), Math.abs(dy)) >= 10) {
          g.kept = true;
          // A pager or a side menu around the view takes the finger over, unless the view has asked it not to.
          const act = this.screen && this.screen.keep ? null : this.swipe(g.from, Math.abs(dx) > Math.abs(dy) ? 'x' : 'y', dx, dy);
          if (act) { this.touch(3, [e]); g.finger = null; g.act = act; }
        }
        if (g.finger != null) { const all = e.getCoalescedEvents ? e.getCoalescedEvents() : []; this.touch(2, all.length ? all : [e]); return; }
      }
      if (!g.act) {
        if (g.done || Math.max(Math.abs(dx), Math.abs(dy)) < 10) return;
        g.act = this.swipe(g.from, Math.abs(dx) > Math.abs(dy) ? 'x' : 'y', dx, dy);
        if (!g.act) { g.done = true; return; }
        clearTimeout(this.longTimer);
        this.suppress = true;
      }
      g.move = g.act.axis === 'x' ? dx : dy;
      g.act.show(g.move);
    }
    drop(e) {
      const g = this.gesture;
      if (g && e.pointerId !== g.id) return;
      this.gesture = null;
      if (g && g.finger != null) { this.touch(e.type === 'pointerup' ? 1 : 3, [e]); return; }
      if (!g || !g.act) return;
      if (e.type === 'pointerup') g.act.end(g.move);
      else g.act.show(0);
    }
    /** The nearest view around the finger that moves in this direction. */
    swipe(from, axis, dx, dy) {
      for (let x = from; x && x !== this.content && x !== this.layer; x = x.parentElement) {
        if (!x.classList || !x.classList.contains('av')) continue;
        const entry = this.find(x.dataset.key);
        if (!entry) continue;
        const { node } = entry;
        const key = node.key;
        if (x.scrollWidth > x.clientWidth + 1 && axis === 'x' && x.classList.contains('av-scroll')) return null;
        if (x.dataset.swipe === axis) {
          const next = (d) => node.page + (d < 0 ? 1 : -1);
          const ok = (d) => next(d) >= 0 && next(d) < node.pages;
          const slide = (px) => { for (const c of x.children) c.style.transform = px ? `translate${axis.toUpperCase()}(${px}px)` : ''; };
          if (!ok(axis === 'x' ? dx : dy)) continue;
          return { axis, show: (d) => slide(ok(d) ? d : 0), end: (d) => { if (Math.abs(d) > 50 && ok(d)) this.send({ type: 'page', key, position: next(d) }); else slide(0); } };
        }
        if (x.dataset.sides && axis === 'x' && !x.dataset.locked) {
          const left = this.gesture.x - x.getBoundingClientRect().left;
          const edge = 32 * (x.getBoundingClientRect().width / x.offsetWidth);
          const right = x.getBoundingClientRect().width - left;
          const to = node.open === 'start' ? (dx < 0 ? '' : null) : node.open === 'end' ? (dx > 0 ? '' : null) : dx > 0 && left < edge && x.dataset.sides.includes('start') ? 'start' : dx < 0 && right < edge && x.dataset.sides.includes('end') ? 'end' : null;
          if (to !== null) return { axis, show() {}, end: (d) => { if (Math.abs(d) > 40) this.send({ type: 'drawer', key, open: to }); } };
        }
        if (x.dataset.sheet && axis === 'y') return { axis, show() {}, end: (d) => { if (Math.abs(d) > 40) this.send({ type: 'sheet', key, state: d < 0 ? 'expanded' : 'collapsed' }); } };
        if (x.dataset.refresh && axis === 'y' && dy > 0 && !node.refreshing) {
          let top = true;
          for (let s = from; s && s !== x; s = s.parentElement) if (s.scrollTop > 0) top = false;
          if (top) return { axis, show: (d) => { if (x.firstElementChild) x.firstElementChild.style.transform = d ? `translateY(${Math.min(60, d / 2)}px)` : ''; }, end: (d) => { if (x.firstElementChild) x.firstElementChild.style.transform = ''; if (d > 60) this.send({ type: 'refresh', key }); } };
        }
      }
      return null;
    }

    /** Android gives a touch to the deepest clickable view, then to the list row around it. */
    target(from) {
      for (let x = from; x && x !== this.content && x !== this.layer; x = x.parentElement) {
        if (x.dataset.ev || x.dataset.more) return { el: x, part: x, ev: {} };
        if (x.dataset.list !== undefined) { const n = this.find(x.dataset.list); return n && { el: x, ev: { type: 'itemClick', key: n.node.key, position: Number(x.dataset.pos) } }; }
        if (!x.classList.contains('av')) continue;
        if (x.classList.contains('av-disabled')) return null;
        const n = this.find(x.dataset.key);
        if (!n) continue;
        if (x.classList.contains('av-checkable')) { const on = n.node.attrs['android:checked'] === 'true'; return { el: x, ev: { type: 'toggle', key: n.node.key, checked: /Radio/.test(n.node.base || n.node.tag) ? true : !on } }; }
        if (x.classList.contains('av-click')) return { el: x, ev: { type: 'click', key: n.node.key } };
      }
      return null;
    }
    find(key) { for (const r of [this.dialogRenderer, this.renderer]) { const n = r && r.nodes.get(String(key)); if (n) return n; } return null; }
    tap(e) {
      if (this.suppress) { this.suppress = false; return; }
      if (e.target.closest('input,select,textarea') && !e.target.closest('.av-checkable')) return;
      const t = this.target(e.target);
      if (t && t.part) this.part(t.part);
      else if (t) this.send(t.ev);
    }

    /* ---------- screens from the app ---------- */
    apply(screen) {
      for (const [ref, data] of Object.entries(screen.bitmaps || {})) this.bitmaps.set(ref, data);
      const shown = this.next || this.screen;
      this.side(screen);
      if (shown && screen.seq != null && shown.seq != null && screen.seq < shown.seq) return;
      if (screen.crashed) { this.crash(screen); return; }
      if (!screen.alive) { this.setRunning(false); this.idle(); return; }
      if (!this.running) return;
      this.shade.update(screen);
      // Fast animations: at most one picture for every frame of the browser.
      this.next = screen;
      if (this.frame) return;
      if (document.hidden || performance.now() - (this.drawnAt || 0) > 14) { this.drawNext(); return; }
      this.frame = requestAnimationFrame(() => { this.frame = 0; this.drawNext(); });
    }
    drawNext() {
      const s = this.next;
      this.next = null;
      if (s && this.running) { this.draw(s); this.drawnAt = performance.now(); }
    }
    /** The data of a picture; asked from the server when this window has not seen it. */
    bitmap(ref) {
      if (!this.bitmaps.has(ref)) this.bitmaps.set(ref, api('bitmap', { id: this.ws.project.id, ref }).then(r => r.data, () => ''));
      const id = ref.slice(0, ref.lastIndexOf('.') + 1);
      for (const old of [...this.bitmaps.keys()].filter(k => k.startsWith(id)).slice(0, -3)) if (old !== ref) this.bitmaps.delete(old);
      return this.bitmaps.get(ref);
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
      this.shade.update(null);
      this.message(`<b class="ph-bad">${L(`${esc(this.ws.project.name)} durdu`, `${esc(this.ws.project.name)} has stopped`)}</b><p class="ph-ex">${esc(c.message)}</p>${c.file ? `<button type="button" class="st-btn st-primary" data-g>${esc(c.file.split('/').pop())}:${c.line}</button>` : ''}<button type="button" class="st-btn" data-r>${L('Yeniden başlat', 'Restart')}</button>`);
      const g = this.layer.querySelector('[data-g]');
      if (g) g.addEventListener('click', () => this.goTo(c.file, c.line));
      this.layer.querySelector('[data-r]').addEventListener('click', () => { if (this.mode) this.startDebug(); else this.run(); });
    }

    /** Tells the app where its views are: getWidth(), onSizeChanged(), onDraw() need it. */
    measure() {
      if (!this.running || this.paused || !this.dev.offsetWidth) return;
      const k = this.density;
      const list = {};
      let any = false;
      for (const r of [this.renderer, this.dialogRenderer]) for (const [key, { el: x }] of (r ? r.nodes : [])) {
        if (!x.isConnected || !x.offsetParent && !x.offsetWidth) continue;
        let l = x.offsetLeft;
        let t = x.offsetTop;
        for (let p = x.offsetParent; p && p !== this.content && !p.classList.contains('av') && p !== this.layer; p = p.offsetParent) { l += p.offsetLeft; t += p.offsetTop; }
        const box = [l * k, t * k, x.offsetWidth * k, x.offsetHeight * k].map(Math.round);
        const s = box.join();
        if (this.boxes.get(key) === s) continue;
        this.boxes.set(key, s);
        list[key] = box;
        any = true;
      }
      if (!any) return;
      for (const key of [...this.boxes.keys()]) if (!this.find(key)) this.boxes.delete(key);
      const b = this.content.getBoundingClientRect();
      this.queue = this.queue.then(() => this.dispatch({ type: 'bounds', list, origin: this.point({ clientX: b.left, clientY: b.top }).map(Math.round), display: this.display() }));
    }
    /** Changes the tree on the screen where that is enough; false when it has to be drawn again. */
    update(screen, res) {
      const old = this.screen;
      if (!old || !this.renderer || this.renderer.res !== res || !old.tree || !screen.tree || !old.dialog !== !screen.dialog) return false;
      const rest = (s) => { const { tree, dialog, seq, logs, toasts, stdout, warnings, external, bitmaps, navigated, touch, keep, notifications, ...other } = s; const { view, ...box } = dialog || {}; return JSON.stringify([other, box, !view]); };
      if (rest(old) !== rest(screen)) return false;
      const parts = [[this.renderer, old.tree, screen.tree], ...(screen.dialog && screen.dialog.view ? [[this.dialogRenderer, old.dialog.view, screen.dialog.view]] : [])];
      for (const [r, a, b] of parts) {
        const level = r.patch(a, b);
        if (!level) return false;
        if (level === 2) { r.settle(r.nodes.get(String(b.key)).el); this.moved = true; }
      }
      return true;
    }

    draw(screen, all = false) {
      if (this.holding) { this.held = screen; return; }
      this.ws.res.bitmap = (ref) => this.bitmap(ref);
      this.moved = false;
      if (!all && this.update(screen, this.ws.res)) {
        this.screen = screen;
        if (this.moved) this.measure();
        return;
      }
      const same = this.screen && this.screen.activity === screen.activity && this.screen.stackDepth === screen.stackDepth;
      this.screen = screen;
      const res = this.ws.res;
      const p = prefs.phone;
      const scrolls = new Map([...this.el.querySelectorAll('.av-scroll')].map(x => [x.dataset.key, [x.scrollTop, x.scrollLeft]]));
      const act = document.activeElement;
      const field = act && this.el.contains(act) && act.closest('.av') ? { key: act.closest('.av').dataset.key, s: act.selectionStart, e: act.selectionEnd, tag: act.tagName } : null;

      const make = () => new Renderer({ res, dark: p.dark, fontScale: p.fontScale, pending: this.pending, painter: this.painter, L, onEvent: (ev) => this.send(ev) });
      this.renderer = make();
      window.StudioTheme.apply(this.dev, res.theme);
      this.$('.dev-status').style.background = res.theme.primaryDark;
      this.drawBar(screen, res);
      if (screen.tree) {
        const root = this.renderer.render(screen.tree);
        this.content.replaceChildren(root);
        this.renderer.solve(root);
        if (!same) { root.classList.add('ph-enter'); }
      } else { this.content.replaceChildren(); }
      this.drawDialog(screen.dialog, make);
      if (screen.background) this.homeScreen(true);
      this.slide(same);

      for (const [k, [t, l]] of scrolls) { const x = this.el.querySelector(`.av-scroll[data-key="${k}"]`); if (x && same) { x.scrollTop = t; x.scrollLeft = l; } }
      if (field) {
        const x = this.el.querySelector(`.av[data-key="${field.key}"] :is(input,textarea,select)`);
        if (x) { x.focus({ preventScroll: true }); if (field.s != null && x.setSelectionRange && /text|password|TEXTAREA/i.test(x.type || x.tagName)) x.setSelectionRange(Math.min(field.s, x.value.length), Math.min(field.e, x.value.length)); }
      }
      this.measure();
    }
    /** Pages and side menus that changed since the last screen move in or out. */
    slide(same) {
      const before = same && this.places || new Map();
      this.places = new Map();
      for (const r of [this.renderer, this.dialogRenderer]) for (const [key, { node, el: x }] of (r ? r.nodes : [])) {
        if (node.pages !== undefined) {
          const old = before.get(key);
          this.places.set(key, node.page);
          if (old !== undefined && old !== node.page) x.classList.add(node.swipe === 'y' ? (node.page > old ? 'ph-up' : 'ph-dn') : node.page > old ? 'ph-next' : 'ph-prev');
        }
        if (node.open !== undefined && x.dataset.sides !== undefined) {
          const old = before.get(key);
          this.places.set(key, node.open);
          if (old === undefined || old === node.open) continue;
          const d = x.querySelector(`:scope > .nv-${node.open || old}`);
          if (d) d.classList.add(node.open ? 'ph-open' : 'ph-close', 'ph-' + (node.open || old));
        }
      }
    }
    drawBar(screen, res) {
      const b = screen.actionBar || {};
      this.bar.hidden = !res.theme.actionBar || b.visible === false || b.toolbar != null;
      this.bar.style.background = res.color(b.background) || res.theme.bar.background;
      this.bar.style.color = res.theme.bar.color;
      const items = b.toolbar != null ? [] : screen.menu || [];
      this.bar.innerHTML = `${b.homeAsUp ? `<button type="button" class="nv-nav" data-ev="${esc(JSON.stringify({ type: 'menu', id: 16908332 }))}" aria-label="${L('Yukarı git', 'Navigate up')}">${this.renderer.glyph(b.homeIcon || '@lab/back', true)}</button>` : ''}<span class="ph-title">${b.hideTitle ? '' : esc(screen.title || '')}${b.subtitle ? `<small>${esc(b.subtitle)}</small>` : ''}</span>${this.renderer.actionButtons(items)}`;
    }
    overflow(anchor, items) {
      const conv = (i) => ({ label: i.title, disabled: i.enabled === false, checked: i.checkable ? Boolean(i.checked) : undefined, items: i.items && i.items.length ? i.items.map(conv) : undefined, run: () => this.send({ type: 'menu', id: i.id }) });
      menu(0, 0, items.map(conv), { anchor });
    }
    drawDialog(d, make) {
      this.layer.replaceChildren();
      this.layer.className = 'ph-layer' + (d ? ' ph-dim' : '') + (d && d.sheet ? ' ph-bottom' : '');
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
