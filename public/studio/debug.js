/*
 * Debugger window: breakpoints in the editors, call stack, variables and watches of the app on the
 * virtual phone. The app itself is controlled by studio/debug on the server.
 */
(function () {
  'use strict';
  const { prefs, savePrefs, L, api, errorText } = window.StudioCore;
  const { icon, el, menu, prompt, toast, esc } = window.StudioUI;
  const { base } = window.StudioTools;
  const { tokenizeJava, highlight } = window.StudioSyntax;
  const short = (s, n) => (s.length > n ? s.slice(0, n) + '…' : s);

  /** Where the lines of one text are in another text: line -> line, or 0 for a line that is gone. */
  function lineMap(from, to) {
    if (from === to) return (l) => l;
    const A = from.split('\n');
    const B = to.split('\n');
    let s = 0;
    while (s < A.length && s < B.length && A[s] === B[s]) s++;
    let e = 0;
    while (e < A.length - s && e < B.length - s && A[A.length - 1 - e] === B[B.length - 1 - e]) e++;
    const x = A.slice(s, A.length - e).map(t => t.trim());
    const y = B.slice(s, B.length - e).map(t => t.trim());
    const place = new Array(x.length).fill(0);
    // Lines that only changed stay in order between the lines that are still the same.
    const pair = (i0, i1, j0, j1) => {
      for (let i = i0; i < i1; i++) {
        const j = j0 + i - i0;
        if (j < j1) place[i] = s + j + 1; else if (j1 > j0 && x[i] && y[j1 - 1].includes(x[i])) place[i] = s + j1;
      }
    };
    if (x.length * y.length > 4e6) pair(0, x.length, 0, y.length);
    else if (x.length && y.length) {
      const w = y.length + 1;
      const m = new Uint32Array((x.length + 1) * w);
      for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) m[i * w + j] = x[i] === y[j] ? m[(i + 1) * w + j + 1] + 1 : Math.max(m[(i + 1) * w + j], m[i * w + j + 1]);
      let i = 0; let j = 0; let i0 = 0; let j0 = 0;
      while (i < x.length && j < y.length) {
        if (x[i] === y[j]) { pair(i0, i, j0, j); place[i] = s + j + 1; i0 = ++i; j0 = ++j; } else if (m[(i + 1) * w + j] >= m[i * w + j + 1]) i++; else j++;
      }
      pair(i0, x.length, j0, y.length);
    }
    return (l) => (l <= s ? l : l > A.length - e ? l + B.length - A.length : place[l - s - 1]);
  }

  /** The lines of a Java file that can hold a breakpoint. */
  function codeLines(text) {
    const lines = text.split('\n');
    const out = new Set();
    let at = 0;
    let line = 1;
    for (const t of tokenizeJava(text)) {
      for (; at < t.start; at++) if (text[at] === '\n') line++;
      if (t.cls !== 'cmt' && !/^\s*(import|package)\b/.test(lines[line - 1]) && !/^\s*(@[\w.]+|\{)\s*$/.test(lines[line - 1])) out.add(line);
    }
    return out;
  }

  /** Values to show at the ends of the lines of the running method, up to the line where it stopped. */
  function inlineValues(text, line, values) {
    const out = new Map();
    const tokens = tokenizeJava(text);
    const starts = [0];
    for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
    const end = line < starts.length ? starts[line] : text.length;
    // The body starts at the innermost open brace that belongs to a method or a lambda.
    let depth = 0;
    let from = -1;
    for (let i = tokens.findLastIndex(t => t.start < starts[line - 1]); i >= 0 && from < 0; i--) {
      const c = tokens[i].cls === 'punc' ? text[tokens[i].start] : '';
      if (c === '}') depth++;
      if (c !== '{' || depth-- > 0) continue;
      depth = 0;
      let k = i - 1;
      while (k >= 0 && !/^[){};]$|^->$/.test(text.slice(tokens[k].start, tokens[k].end))) k--;
      if (k >= 0 && text.startsWith('->', tokens[k].start)) from = tokens[k].start;
      if (k < 0 || text[tokens[k].start] !== ')') continue;
      for (let open = 1; k > 0 && open;) { k--; const p = tokens[k].cls === 'punc' ? text[tokens[k].start] : ''; if (p === ')') open++; if (p === '(') open--; }
      const word = k > 0 ? text.slice(tokens[k - 1].start, tokens[k - 1].end) : '';
      if (!/^(if|for|while|switch|catch|synchronized|try)$/.test(word)) from = tokens[k].start;
    }
    if (from < 0) return out;
    let l = 0;
    tokens.forEach((t, i) => {
      if (t.start < from || t.start >= end || !['id', 'const', 'type'].includes(t.cls)) return;
      const name = text.slice(t.start, t.end);
      const before = i && text[tokens[i - 1].start] === '.' ? text.slice(tokens[i - 2] ? tokens[i - 2].start : 0, tokens[i - 1].start) : '';
      if (!values.has(name) || (before && before !== 'this')) return;
      while (l + 1 < starts.length && starts[l + 1] <= t.start) l++;
      if (!out.has(l + 1)) out.set(l + 1, new Map());
      out.get(l + 1).set(name, values.get(name));
    });
    for (const [k, m] of out) out.set(k, [...m].slice(0, 4).map(([n, v]) => `${n}: ${short(v, 40)}`).join('   '));
    return out;
  }

  class DebugView {
    constructor(app) {
      this.app = app;
      this.ws = app.ws;
      this.reset();
      this.expanded = new Set(['this']);
      this.el = el(`<div class="tw dbg"><div class="dbg-cols">
        <section class="dbg-frames" aria-label="${L('Çağrı yığını', 'Call stack')}"><div class="dbg-why" role="status"></div><div class="dbg-list" role="listbox" tabindex="0"></div></section>
        <section class="dbg-vars"><label class="dbg-add">${icon('eye', 14)}<input type="text" class="tw-in" spellcheck="false" autocomplete="off" placeholder="${L('İzlenecek ifade: sayac + 1 (Enter)', 'Watch an expression: count + 1 (Enter)')}" aria-label="${L('İzlenecek ifade', 'Watch an expression')}"></label><div class="dbg-tree tree-flat" role="tree" tabindex="0" aria-label="${L('Değişkenler', 'Variables')}"></div></section>
        <section class="dbg-points"><header><b>${L('Kesme noktaları', 'Breakpoints')}</b><select class="tw-select" title="${L('İstisna oluşunca', 'When an exception is thrown')}" aria-label="${L('İstisna oluşunca', 'When an exception is thrown')}"><option value="uncaught">${L('Uygulamayı çökerten hatada dur', 'Pause on crashes')}</option><option value="all">${L('Her istisnada dur', 'Pause on every exception')}</option><option value="none">${L('İstisnada durma', 'Ignore exceptions')}</option></select></header><div class="dbg-list" role="listbox" tabindex="0"></div></section>
      </div></div>`);
      this.actions = el('<span class="dbg-tools"></span>');
      const $ = (s) => this.el.querySelector(s);
      this.why = $('.dbg-why');
      this.frameBox = $('.dbg-frames .dbg-list');
      this.tree = $('.dbg-tree');
      this.pointBox = $('.dbg-points .dbg-list');
      this.input = $('.dbg-add input');
      this.mode = $('.dbg-points select');
      this.actions.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) app.run(b.dataset.c); });
      this.mode.addEventListener('change', () => { this.data.exceptions = this.mode.value; this.changed(); });
      this.input.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || !this.input.value.trim()) return;
        e.preventDefault();
        this.addWatch(this.input.value.trim());
        this.input.value = '';
      });
      this.frameBox.addEventListener('click', (e) => {
        const r = e.target.closest('[data-f]');
        if (e.target.closest('[data-all]')) { this.allFrames = true; this.drawFrames(); } else if (r) this.selectFrame(Number(r.dataset.f));
      });
      this.frameBox.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const rows = [...this.frameBox.querySelectorAll('[data-f]')];
        const next = rows[rows.findIndex(r => Number(r.dataset.f) === this.frame) + (e.key === 'ArrowDown' ? 1 : -1)];
        if (next) this.selectFrame(Number(next.dataset.f));
      });
      this.tree.addEventListener('click', (e) => this.treeClick(e));
      this.tree.addEventListener('dblclick', (e) => { const n = this.nodeOf(e); if (n && !e.target.closest('.tree-tw')) this.edit(n); });
      this.tree.addEventListener('contextmenu', (e) => { e.preventDefault(); const n = this.nodeOf(e); if (n) { this.pick(n); this.treeMenu(e.clientX, e.clientY, n); } });
      this.tree.addEventListener('keydown', (e) => this.treeKey(e));
      this.pointBox.addEventListener('click', (e) => this.pointClick(e));
      this.pointBox.addEventListener('contextmenu', (e) => { e.preventDefault(); const b = this.pointOf(e); if (b) this.pointMenu(e.clientX, e.clientY, b.path, b.line); });
      this.pointBox.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' || e.target.closest('input')) return;
        e.preventDefault();
        const rows = [...this.pointBox.querySelectorAll('.dbg-go')];
        const i = rows.indexOf(document.activeElement);
        (rows[i + (e.key === 'ArrowDown' ? 1 : -1)] || rows[0] || this.pointBox).focus();
      });
    }

    reset() {
      clearTimeout(this.later);
      this.state = ''; // "", "running" or "paused"
      this.info = null;
      this.frame = 0;
      this.nodes = [];
      this.values = new Map();
      this.seen = new Map();
      this.verified = new Map();
      this.compiled = new Map();
      this.maps = new Map();
      this.loading = (this.loading || 0) + 1;
    }

    /* ---------- breakpoints ---------- */
    /** What is kept for the open project: { list: [{ id, path, line, code, enabled, condition }], exceptions, muted, watches }. */
    get data() {
      const id = this.ws.project.id;
      if (!prefs.breakpoints[id]) prefs.breakpoints[id] = { list: [], exceptions: 'uncaught', muted: false, watches: [] };
      return prefs.breakpoints[id];
    }
    at(path, line) { return this.data.list.find(b => b.path === path && b.line === line); }
    lineText(path, line) { return ((this.ws.text(path) || '').split('\n')[line - 1] || '').trim(); }

    /** A project was opened. running: the state of its app, texts: sources that changed since that app was compiled. */
    attach(running, texts = {}) {
      const d = this.data;
      this.texts = new Map(this.ws.javaFiles().map(f => [f.path, f.text]));
      d.list = d.list.filter(b => this.ws.text(b.path) != null);
      for (const b of d.list) {
        // The file may have been changed by another program: look for the line around the old place.
        if (!b.code || this.lineText(b.path, b.line) === b.code) continue;
        const lines = this.ws.text(b.path).split('\n').map(t => t.trim());
        const best = lines.map((t, i) => (t === b.code ? i + 1 : 0)).filter(Boolean).sort((x, y) => Math.abs(x - b.line) - Math.abs(y - b.line))[0];
        if (best) b.line = best; else b.line = Math.min(b.line, lines.length);
      }
      this.unique();
      this.mode.value = d.exceptions;
      if (running && running.state !== 'ended') {
        this.compiled = new Map([...this.texts].map(([p, t]) => [p, texts[p] == null ? t : texts[p]]));
        this.state = 'running';
        this.event(running);
      } else this.draw();
    }
    unique() { const all = new Set(); this.data.list = this.data.list.filter(b => !all.has(b.path + ':' + b.line) && all.add(b.path + ':' + b.line)); }

    toggle(path, line) {
      const old = this.at(path, line);
      if (old) { this.remove(old); return; }
      this.add(path, line);
    }
    add(path, line, more = {}) {
      const can = codeLines(this.ws.text(path));
      const total = this.ws.text(path).split('\n').length;
      let l = line;
      while (l <= total && !can.has(l)) l++;
      if (l > total) { toast(L('Bu satırda çalışan kod yok', 'There is no code to run on this line')); return null; }
      const old = this.at(path, l);
      if (old) { Object.assign(old, more); this.changed(); return old; }
      const b = { id: Math.random().toString(36).slice(2, 9), path, line: l, code: this.lineText(path, l), enabled: true, condition: '', ...more };
      this.data.list.push(b);
      this.data.list.sort((x, y) => x.path.localeCompare(y.path) || x.line - y.line);
      this.changed();
      return b;
    }
    remove(b) { this.data.list = this.data.list.filter(x => x !== b); this.changed(); }
    removeAll() { this.data.list = []; this.changed(); }
    setMuted(on) { this.data.muted = on; this.changed(); }
    async askCondition(path, line) {
      const old = this.at(path, line);
      const v = await prompt({ title: L('Koşullu kesme noktası', 'Conditional breakpoint'), label: L('Yalnız bu koşul true olunca dur', 'Pause only when this is true'), value: old ? old.condition : '', hint: L('Örnek: sayac > 5 && ad.equals("Ali"). Boş bırakılırsa her zaman durur.', 'Example: count > 5 && name.equals("Ali"). Leave it empty to pause every time.'), ok: L('Tamam', 'OK'), cancel: L('Vazgeç', 'Cancel'), validate: () => '' });
      if (v == null) return;
      if (old) { old.condition = v; this.changed(); } else this.add(path, line, { condition: v });
    }
    pointMenu(x, y, path, line) {
      const b = this.at(path, line);
      const problem = (this.ws.diags.get(path) || []).find(d => d.line === line);
      menu(x, y, [
        !b && { label: L('Kesme noktası ekle', 'Add breakpoint'), icon: 'dot', key: this.app.keyOf('debug.toggle'), run: () => this.add(path, line) },
        b && { label: L('Etkin', 'Enabled'), checked: b.enabled, run: () => { b.enabled = !b.enabled; this.changed(); } },
        { label: b && b.condition ? L('Koşulu değiştir…', 'Edit condition…') : L('Koşul ekle…', 'Add condition…'), run: () => this.askCondition(path, line) },
        b && { label: L('Kaldır', 'Remove'), icon: 'trash', key: this.app.keyOf('debug.toggle'), run: () => this.remove(b) }, '-',
        { label: L('Bu satıra kadar çalıştır', 'Run to this line'), icon: 'toCursor', disabled: this.state !== 'paused', run: () => this.runTo(path, line) },
        problem && { label: L('Düzeltmeleri göster', 'Show fixes'), icon: 'wand', run: () => this.app.open(path, { start: problem.start, end: problem.start, mode: 'code', fixes: true }) }
      ]);
    }
    /** Breakpoints were changed in this window. */
    changed() {
      savePrefs();
      if (this.state) this.push().catch(e => toast(errorText(e), 'error'));
      this.draw();
    }
    /** Sends the breakpoints to the running app, or keeps them ready for the next start. */
    push() {
      const d = this.data;
      const there = (b) => (this.state ? this.toCompiled(b.path, b.line) : b.line);
      return api('debug', { id: this.ws.project.id, op: 'breakpoints', breakpoints: d.list.filter(b => b.enabled).map(b => ({ id: b.id, path: b.path, line: there(b), condition: b.condition })), exceptions: d.exceptions, muted: d.muted, lang: prefs.lang });
    }
    /** The app tells where the breakpoints really are: a line without code moves to the next one with code. */
    placed(list) {
      for (const p of list || []) {
        const b = this.data.list.find(x => x.id === p.id);
        if (!b) continue;
        this.verified.set(b.id, p.verified);
        const line = p.verified && this.toCompiled(b.path, b.line) !== p.line ? this.toCurrent(b.path, p.line) : 0;
        if (line) { b.line = line; b.code = this.lineText(b.path, line); }
      }
      this.unique();
      savePrefs();
      this.draw();
    }

    /* ---------- text changes ---------- */
    /** The text of a file changed: its breakpoints stay on their lines. */
    textChanged(path) {
      if (!this.texts || !path.endsWith('.java')) return;
      const now = this.ws.text(path);
      const old = this.texts.get(path);
      this.texts.set(path, now);
      const mine = this.data.list.filter(b => b.path === path);
      if (mine.length && old != null) {
        const to = lineMap(old, now);
        for (const b of mine) { b.line = to(b.line); if (b.line) b.code = this.lineText(path, b.line); }
        this.data.list = this.data.list.filter(b => b.line);
        this.unique();
        clearTimeout(this.saver);
        this.saver = setTimeout(savePrefs, 500);
      }
      if (mine.length || this.info) this.draw();
      if (this.state === 'paused') this.app.phone.debug(this.info);
    }
    fileRemoved(path) { if (!this.data.list.some(b => b.path === path)) return; this.data.list = this.data.list.filter(b => b.path !== path); this.changed(); }
    fileMoved(to) { for (const b of this.data.list) b.path = to(b.path); savePrefs(); }
    mapper(path, back) {
      const now = this.ws.text(path);
      const was = this.compiled.get(path);
      if (was == null || now == null) return (l) => l;
      const m = this.maps.get(path);
      const fresh = m && m.now === now ? m : { now, to: lineMap(was, now), from: lineMap(now, was) };
      this.maps.set(path, fresh);
      return back ? fresh.from : fresh.to;
    }
    /** The running app knows the lines of the text it was compiled from. */
    toCurrent(path, line) { return this.mapper(path, false)(line); }
    toCompiled(path, line) { return this.mapper(path, true)(line); }

    /* ---------- the running app ---------- */
    event(s) {
      if (s.state === 'breakpoints') { this.placed(s.breakpoints); return; }
      clearTimeout(this.later);
      if (s.state === 'ended') {
        if (!this.state) return;
        this.reset();
        this.app.dock.badge('debug', '');
        this.draw();
        this.app.drawRun();
        return;
      }
      if (s.state === 'running') {
        if (!this.state) this.compiled = new Map(this.ws.javaFiles().map(f => [f.path, f.saved]));
        this.state = 'running';
        this.loading++;
        // A step only takes a moment: clearing the window at once would make it flicker.
        this.later = setTimeout(() => { this.info = null; this.nodes = []; this.values = new Map(); this.app.dock.badge('debug', ''); this.draw(); }, 180);
        this.app.drawRun();
        return;
      }
      this.state = 'paused';
      this.info = s;
      this.allFrames = false;
      this.app.dock.badge('debug', 'II', 'dk-pause');
      this.app.dock.show('debug');
      this.app.drawRun();
      if (s.error) toast(s.error, 'error');
      this.selectFrame(s.frame);
    }
    command(op, extra = {}) {
      if (op === 'pause' ? this.state !== 'running' : this.state !== 'paused') return;
      api('debug', { id: this.ws.project.id, op, ...extra }).catch((e) => { if (e.code !== 'not-paused') toast(errorText(e), 'error'); });
    }
    runTo(path, line) { this.command('runTo', { path, line: this.toCompiled(path, line) || line }); }

    /** Where a frame is in the text of the editor. */
    where(f) { return { path: f.path, line: this.toCurrent(f.path, f.line) || f.line }; }
    get current() { return this.info && (this.info.frames.find(f => f.index === this.frame) || this.info.frames[0]); }
    selectFrame(index, { show = true } = {}) {
      this.frame = index;
      const f = this.current;
      if (f && f.user && show) this.reveal(f);
      this.draw();
      this.loadValues();
    }
    /** Opens the line of a frame; the text only scrolls when the line is not in view. */
    reveal(f) {
      const { path, line } = this.where(f);
      const { app } = this;
      const typing = this.el.contains(document.activeElement);
      const same = app.activePath === path && app.active.mode !== 'design';
      const t = app.open(path, { mode: 'code', focus: !typing });
      if (!t || !t.editor) return;
      if (t.mode === 'design') app.setMode(path, 'split');
      requestAnimationFrame(() => {
        if (!app.tabs.has(path)) return;
        if (!same) t.editor.layout();
        const at = t.editor.offsetAt(line);
        t.editor.setSelection(at, at, { center: !same, focus: !typing });
      });
    }

    /* ---------- variables ---------- */
    ask(op, more) { return api('debug', { id: this.ws.project.id, op, frame: this.frame, ...more }); }
    async loadValues() {
      const run = ++this.loading;
      const f = this.current;
      if (!f) return;
      const scope = f.className + '.' + f.method;
      try {
        const nodes = [];
        for (const w of this.data.watches) nodes.push({ key: 'w:' + w, watch: w, row: (await this.ask('evaluate', { text: w })).result, depth: 0 });
        for (const row of (await this.ask('variables')).items) nodes.push({ key: row.name, row, depth: 0 });
        await this.expand(nodes, run);
        if (run !== this.loading) return;
        const before = this.scope === scope ? this.seen : new Map();
        const now = new Map();
        this.walk(nodes, (n) => { now.set(n.key, n.row.value); n.changed = before.has(n.key) && before.get(n.key) !== n.row.value; });
        this.scope = scope;
        this.seen = now;
        this.nodes = nodes;
        this.values = new Map();
        this.walk(nodes, (n) => { const r = n.row; if (!n.watch && r.value && !r.error && (r.kind === 'local' || (r.kind === 'field' && n.depth === 1) || r.kind === 'static') && !this.values.has(r.name)) this.values.set(r.name, r.value); });
        this.drawTree();
        this.mark();
      } catch (e) { if (run === this.loading && !['not-paused', 'not-debugging'].includes(e.code)) toast(errorText(e), 'error'); }
    }
    walk(nodes, visit) { for (const n of nodes) { visit(n); if (n.kids) this.walk(n.kids, visit); } }
    /** Opens the values again that were open at the last stop. */
    async expand(nodes, run) {
      for (const n of nodes) {
        if (!n.row.ref || !this.expanded.has(n.key) || n.depth > 12 || run !== this.loading) continue;
        await this.loadKids(n);
        await this.expand(n.kids, run);
      }
    }
    async loadKids(n) {
      const r = await this.ask('children', { ref: n.row.ref, start: n.next || 0 });
      const used = new Map();
      n.kids = (n.kids || []).concat(r.items.map((row) => {
        const i = used.get(row.name) || 0;
        used.set(row.name, i + 1);
        return { key: `${n.key}/${row.name}${i ? '#' + i : ''}`, row, depth: n.depth + 1, parent: n };
      }));
      n.next = r.next;
    }
    async open(n, on) {
      if (!n.row.ref || this.state !== 'paused') return;
      if (on) this.expanded.add(n.key); else this.expanded.delete(n.key);
      if (on && !n.kids) { try { await this.loadKids(n); await this.expand(n.kids, this.loading); } catch (e) { if (e.code !== 'not-paused') toast(errorText(e), 'error'); return; } }
      this.drawTree();
    }
    isOpen(n) { return Boolean(n.kids) && this.expanded.has(n.key); }

    addWatch(text) {
      const d = this.data;
      if (!d.watches.includes(text)) { d.watches.push(text); savePrefs(); }
      if (this.state === 'paused') this.loadValues(); else this.drawTree();
    }
    removeWatch(text) { const d = this.data; d.watches = d.watches.filter(w => w !== text); savePrefs(); this.nodes = this.nodes.filter(n => n.watch !== text); this.drawTree(); }
    async editWatch(text) {
      const v = await prompt({ title: L('İzlenen ifade', 'Watch'), label: L('Java ifadesi', 'Java expression'), value: text, ok: L('Tamam', 'OK'), cancel: L('Vazgeç', 'Cancel') });
      if (!v || v === text) return;
      const d = this.data;
      d.watches = d.watches.map(w => (w === text ? v : w)).filter((w, i, all) => all.indexOf(w) === i);
      savePrefs();
      if (this.state === 'paused') this.loadValues(); else this.drawTree();
    }

    nodeOf(e) { const r = e.target.closest('[data-i]'); return r ? this.shown[Number(r.dataset.i)] : null; }
    pick(n) { this.picked = n.key; this.tree.querySelectorAll('[data-i]').forEach(r => { const on = this.shown[Number(r.dataset.i)] === n; r.classList.toggle('tree-sel', on); r.setAttribute('aria-selected', String(on)); if (on) r.scrollIntoView({ block: 'nearest' }); }); }
    treeClick(e) {
      const more = e.target.closest('[data-more]');
      if (more) { const n = this.shown[Number(more.dataset.more)]; this.loadKids(n).then(() => this.drawTree()).catch(() => {}); return; }
      const n = this.nodeOf(e);
      if (!n) return;
      if (e.target.closest('[data-x]')) { this.removeWatch(n.watch); return; }
      if (e.target.closest('input')) return;
      this.pick(n);
      if (e.target.closest('.tree-tw')) this.open(n, !this.isOpen(n));
    }
    treeKey(e) {
      if (e.target.closest('input') || !this.shown.length) return;
      const i = this.shown.findIndex(n => n.key === this.picked);
      const n = this.shown[i];
      const keys = {
        ArrowDown: () => this.pick(this.shown[Math.min(this.shown.length - 1, i + 1)]), ArrowUp: () => this.pick(this.shown[Math.max(0, i - 1)]),
        ArrowRight: () => n && (this.isOpen(n) ? this.pick(this.shown[i + 1] || n) : this.open(n, true)), ArrowLeft: () => n && (this.isOpen(n) ? this.open(n, false) : n.parent && this.pick(n.parent)),
        Enter: () => n && this.open(n, !this.isOpen(n)), F2: () => n && this.edit(n), Delete: () => n && n.watch && this.removeWatch(n.watch)
      };
      if (!keys[e.key] || e.ctrlKey || e.altKey || e.shiftKey) return;
      e.preventDefault();
      e.stopPropagation();
      keys[e.key]();
    }
    treeMenu(x, y, n) {
      const { row } = n;
      const path = this.expression(n);
      menu(x, y, [
        !n.watch && { label: L('Değeri değiştir…', 'Set value…'), key: 'F2', disabled: !row.edit, run: () => this.edit(n) },
        n.watch && { label: L('İfadeyi değiştir…', 'Edit expression…'), key: 'F2', run: () => this.editWatch(n.watch) },
        !n.watch && { label: L('İzlemeye ekle', 'Add to watches'), icon: 'eye', disabled: !path, run: () => this.addWatch(path) },
        { label: L('Değeri kopyala', 'Copy value'), run: () => navigator.clipboard.writeText(row.error || row.value) }, '-',
        n.watch && { label: L('İzlemeyi kaldır', 'Remove watch'), icon: 'trash', key: 'Del', run: () => this.removeWatch(n.watch) }
      ]);
    }
    /** The Java expression of a row, or "" when there is none. */
    expression(n) {
      const { row } = n;
      if (n.watch) return n.watch;
      if (!n.parent) return row.expr || '';
      if (row.kind === 'static') return row.expr;
      const up = n.parent.row.kind === 'group' ? this.expression(n.parent.parent || n.parent) : this.expression(n.parent);
      if (!up) return '';
      if (row.name.startsWith('[')) return /^(List|ArrayList|LinkedList|Vector|Stack)/.test(n.parent.row.type || '') ? `${up}.get(${row.name.slice(1, -1)})` : /\[\]$/.test(n.parent.row.type || '') ? up + row.name : '';
      return row.kind === 'field' && /^[\w$\u00c0-\u024f]+$/.test(row.name) ? (up === 'this' ? row.name : `${up}.${row.name}`) : '';
    }
    /** Changes a value in place. */
    edit(n) {
      if (n.watch) { this.editWatch(n.watch); return; }
      if (!n.row.edit || this.state !== 'paused') return;
      const box = this.tree.querySelector(`[data-i="${this.shown.indexOf(n)}"] .dbg-v`);
      if (!box) return;
      const old = n.row.value;
      box.innerHTML = '<input type="text" class="tw-in" spellcheck="false">';
      const input = box.firstElementChild;
      input.value = /…$|^[\w.]+(\[\d+\])? ?[({]|…"$/.test(old) ? '' : old;
      input.placeholder = L('Yeni değer (Java)', 'New value (Java)');
      input.focus();
      input.select();
      let done = false;
      const close = () => { if (!done) { done = true; this.drawTree(); this.tree.focus({ preventScroll: true }); } };
      input.addEventListener('keydown', async (e) => {
        e.stopPropagation();
        if (e.key === 'Escape') close();
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const text = input.value.trim();
        if (!text || text === old) { close(); return; }
        try {
          const { result } = await this.ask('assign', { ref: n.parent ? n.parent.row.ref : 0, name: n.row.name, text });
          if (result.error) { input.classList.add('dbg-wrong'); input.title = result.error; toast(result.error, 'error'); return; }
          close();
          this.loadValues();
        } catch (x) { close(); toast(errorText(x), 'error'); }
      });
      input.addEventListener('blur', () => { if (document.hasFocus()) close(); });
    }

    /** The value of the variable or field under the mouse while the app is paused, for the editor. */
    async hover(path, offset) {
      const f = this.current;
      if (this.state !== 'paused' || !f || f.path !== path) return null;
      const text = this.ws.text(path);
      const part = (c) => /[\w$\u00c0-\u024f]/.test(c || '');
      if (!part(text[offset])) return null;
      const token = tokenizeJava(text).find(t => t.start <= offset && offset < t.end);
      if (!token || ['cmt', 'str', 'num', 'ann', 'fn'].includes(token.cls)) return null;
      let start = token.start;
      while (text[start - 1] === '.' && part(text[start - 2])) { start -= 2; while (part(text[start - 1])) start--; }
      if (text[start - 1] === '.') return null;
      const expr = text.slice(start, token.end);
      if (token.cls === 'kw' && !/(^|\.)this$/.test(expr)) return null;
      const { result: r } = await this.ask('evaluate', { text: expr }).catch(() => ({ result: { error: 'x' } }));
      if (r.error) return null;
      return { start, end: token.end, html: `<div class="ce-sigline ce-on">${esc(expr)} = ${highlight(short(r.value, 300), 'java')}</div>${r.type ? `<div class="ce-owner">${esc(r.type)}</div>` : ''}` };
    }

    /* ---------- drawing ---------- */
    draw() {
      if (!this.ws.project) return;
      this.drawTools();
      this.drawFrames();
      this.drawTree();
      this.drawPoints();
      this.mark();
    }
    drawTools() {
      const { app } = this;
      const paused = this.state === 'paused';
      const b = (id, on, ic) => { const c = app.command(id); return `<button type="button" class="st-ib${id === 'debug.mute' && this.data.muted ? ' st-on' : ''}" data-c="${id}" ${on ? '' : 'disabled'} title="${esc(c.title)}${app.keyOf(id) ? ` (${esc(app.keyOf(id))})` : ''}" aria-label="${esc(c.title)}">${icon(ic || c.icon)}</button>`; };
      this.actions.innerHTML = (this.state ? paused ? b('debug.resume', true) : b('debug.pause', true) : b('run.debug', true)) + b('run.stop', Boolean(this.state)) + '<hr>' +
        b('debug.over', paused) + b('debug.into', paused) + b('debug.out', paused) + b('debug.runTo', paused) + '<hr>' + b('debug.mute', true);
    }
    reason() {
      const s = this.info;
      if (!s) return this.state ? L('Uygulama çalışıyor', 'The app is running') : '';
      if (s.reason === 'exception') return s.exception.message;
      return { breakpoint: L('Kesme noktasında durdu', 'Stopped at a breakpoint'), step: L('Adım tamamlandı', 'Step finished'), pause: L('Duraklatıldı', 'Paused') }[s.reason];
    }
    drawFrames() {
      const s = this.info;
      const bad = s && s.reason === 'exception';
      this.why.className = 'dbg-why' + (bad ? ' dbg-bad' : '');
      this.why.innerHTML = `<span>${esc(this.reason())}</span>${s && s.thread.name !== 'main' ? `<small>${L('İş parçacığı', 'Thread')}: ${esc(s.thread.name)}</small>` : ''}`;
      this.why.hidden = !this.state;
      const html = [];
      const frames = s ? s.frames : [];
      for (let i = 0; i < frames.length; i++) {
        const f = frames[i];
        if (!f.user && !this.allFrames) {
          let n = i;
          while (n + 1 < frames.length && !frames[n + 1].user) n++;
          html.push(`<button type="button" class="dbg-lib" data-all>${L(`${n - i + 1} kütüphane çağrısı`, `${n - i + 1} library call${n > i ? 's' : ''}`)}</button>`);
          i = n;
          continue;
        }
        const on = f.index === this.frame;
        html.push(`<div class="tree-row${on ? ' tree-sel' : ''}${f.user ? '' : ' dbg-dim'}" role="option" aria-selected="${on}" data-f="${f.index}" title="${esc(f.className)}.${esc(f.method)}"><span class="tree-name">${esc(f.method)}</span><small>${esc(f.user ? `${base(f.path)}:${this.where(f).line}` : f.className)}</small></div>`);
      }
      this.frameBox.innerHTML = html.join('') || (this.state ? '' : `<p class="tw-empty">${L('Kodda satır numarasına tıklayıp kesme noktası koy, sonra uygulamayı böcek düğmesiyle başlat.', 'Click a line number in the code to add a breakpoint, then start the app with the bug button.')}</p>`);
    }
    drawTree() {
      const paused = Boolean(this.info);
      const nodes = paused ? this.nodes : this.data.watches.map(w => ({ key: 'w:' + w, watch: w, row: { name: w, value: '', type: '' }, depth: 0 }));
      this.shown = [];
      const html = [];
      const draw = (list) => {
        for (const n of list) {
          const { row } = n;
          const i = this.shown.push(n) - 1;
          const open = this.isOpen(n);
          const v = row.error || row.value;
          const cls = row.error ? 'dbg-err' : /^"/.test(v) ? 'tok-str' : /^'|^-?[\d.]|^-?Infinity|^NaN/.test(v) ? 'tok-num' : /^(true|false|null)$/.test(v) ? 'tok-kw' : '';
          html.push(`<div class="tree-row${n.changed ? ' dbg-new' : ''}${n.key === this.picked ? ' tree-sel' : ''}" role="treeitem" aria-level="${n.depth + 1}" ${row.ref ? `aria-expanded="${open}"` : ''} data-i="${i}" style="--d:${n.depth}"><span class="tree-tw">${row.ref ? icon(open ? 'down' : 'chevron', 12) : ''}</span>${n.watch ? `<span class="dbg-eye">${icon('eye', 13)}</span>` : ''}<span class="dbg-n${row.kind === 'group' ? ' dbg-dim' : ''}">${esc(row.name)}</span>${v ? `<span class="dbg-v ${cls}" title="${esc(short(v, 1000))}">${esc(v)}</span>` : ''}${row.type && !/^"/.test(v) ? `<small>${esc(row.type)}</small>` : ''}${n.watch ? `<button type="button" class="st-ib" data-x aria-label="${L('İzlemeyi kaldır', 'Remove watch')}">${icon('close', 12)}</button>` : ''}</div>`);
          if (!open) continue;
          draw(n.kids);
          if (n.next) html.push(`<button type="button" class="dbg-lib" data-more="${i}" style="--d:${n.depth + 1}">${L('Devamını göster', 'Show more')}</button>`);
        }
      };
      draw(nodes);
      this.tree.innerHTML = html.join('') || (this.state ? `<p class="tw-empty">${paused ? '' : L('Değişkenler uygulama durunca burada görünür.', 'Variables appear here when the app is paused.')}</p>` : '');
    }
    drawPoints() {
      const d = this.data;
      this.mode.value = d.exceptions;
      this.pointBox.classList.toggle('dbg-muted', d.muted);
      this.pointBox.innerHTML = d.list.map((b) => {
        const missing = this.state && b.enabled && this.verified.get(b.id) === false;
        return `<div class="tree-row" data-b="${b.id}"><input type="checkbox" ${b.enabled ? 'checked' : ''} aria-label="${L('Etkin', 'Enabled')}"><button type="button" class="dbg-go" title="${esc(b.path)}"><b>${esc(base(b.path))}:${b.line}</b>${b.condition ? `<em>${esc(b.condition)}</em>` : `<code>${esc(b.code)}</code>`}${missing ? `<small>${L('Bu satırda kod yok', 'No code here')}</small>` : ''}</button><button type="button" class="st-ib" data-e title="${L('Koşul…', 'Condition…')}" aria-label="${L('Koşul…', 'Condition…')}">${icon('condition', 14)}</button><button type="button" class="st-ib" data-x title="${L('Kaldır', 'Remove')}" aria-label="${L('Kaldır', 'Remove')}">${icon('close', 12)}</button></div>`;
      }).join('') || `<p class="tw-empty">${L('Henüz kesme noktası yok', 'No breakpoints yet')}</p>`;
    }
    pointOf(e) { const r = e.target.closest('[data-b]'); return r && this.data.list.find(b => b.id === r.dataset.b); }
    pointClick(e) {
      const b = this.pointOf(e);
      if (!b) return;
      if (e.target.matches('input')) { b.enabled = e.target.checked; this.changed(); } else if (e.target.closest('[data-e]')) this.askCondition(b.path, b.line);
      else if (e.target.closest('[data-x]')) this.remove(b);
      else this.app.open(b.path, { line: b.line, mode: 'code' });
    }

    /** Draws breakpoints, the paused line and the values into the open editors. */
    mark() { for (const t of this.app.tabs.values()) this.markTab(t); }
    markTab(t) {
      if (!t.editor || !t.path.endsWith('.java') || !this.ws.project) return;
      const d = this.data;
      const points = new Map();
      for (const b of d.list) {
        if (b.path !== t.path) continue;
        const missing = this.state && b.enabled && this.verified.get(b.id) === false;
        points.set(b.line, { cls: (b.enabled && !d.muted ? 'ce-bp-on' : 'ce-bp-off') + (b.condition ? ' ce-bp-cond' : '') + (missing ? ' ce-bp-bad' : ''), title: missing ? L('Uygulama bu satırda duramaz: burada çalışan kod yok', 'The app cannot stop here: there is no code on this line') : b.condition ? L('Koşul: ', 'Condition: ') + b.condition : '' });
      }
      const f = this.info && this.current;
      const here = f && f.user && f.path === t.path ? this.where(f).line : 0;
      const exec = here ? { line: here, cls: this.info.reason === 'exception' ? 'ce-exec ce-exec-bad' : f.index === this.info.frame ? 'ce-exec' : 'ce-exec ce-exec-up' } : null;
      t.editor.setDebug({ points, exec, inline: here && this.values.size ? inlineValues(t.editor.getText(), here, this.values) : new Map() });
    }
  }

  window.StudioDebug = DebugView;
  window.StudioDebugText = { lineMap, codeLines, inlineValues };
})();
