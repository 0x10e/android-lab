/* Contents of the tool windows. Each class exposes { el, actions } for the dock. */
(function () {
  'use strict';
  const X = window.StudioXml;
  const { icon, el, menu, esc, dialog, toast, prompt, confirm } = window.StudioUI;
  const { L, prefs, api, errorText, lineIndex } = window.StudioCore;
  const base = (p) => p.split('/').pop();
  const dirOf = (p) => p.split('/').slice(0, -1).join('/');
  const fileIcon = (path, ws) => (/AndroidManifest\.xml$/.test(path) ? 'manifest' : path.endsWith('.java') ? 'java' : ws && ws.kind(path) === 'layout' ? 'design' : path.endsWith('.xml') ? 'xml' : /\.(png|jpe?g|webp|gif|svg)$/i.test(path) ? 'image' : 'file');
  const btn = (a, ic, title) => `<button type="button" class="st-ib" data-a="${a}" title="${esc(title)}" aria-label="${esc(title)}">${icon(ic, 14)}</button>`;

  /* ---------- project tree ---------- */
  class ProjectTree {
    constructor(app) {
      this.app = app;
      this.open = new Set(['g:manifests', 'g:java', 'g:res']);
      this.sel = null;
      this.el = el(`<div class="tw"><label class="tw-search">${icon('search', 13)}<input type="search" placeholder="${L('Dosya süz', 'Filter files')}" aria-label="${L('Dosya süz', 'Filter files')}"></label><div class="tree" role="tree" tabindex="0" aria-label="${L('Proje dosyaları', 'Project files')}"></div></div>`);
      this.actions = el(`<span><select class="tw-select" aria-label="${L('Görünüm', 'View')}"><option value="android">Android</option><option value="project">${L('Klasörler', 'Project')}</option></select>${btn('new', 'plus', L('Yeni…', 'New…'))}${btn('reveal', 'eye', L('Açık dosyayı göster', 'Select opened file'))}${btn('collapse', 'up', L('Tümünü daralt', 'Collapse all'))}</span>`);
      this.box = this.el.querySelector('.tree');
      this.filter = this.el.querySelector('input');
      this.view = this.actions.querySelector('select');
      this.view.value = prefs.treeView || 'android';
      this.view.addEventListener('change', () => { prefs.treeView = this.view.value; window.StudioCore.savePrefs(); this.render(); });
      this.filter.addEventListener('input', () => this.render());
      this.actions.addEventListener('click', (e) => {
        const a = e.target.closest('[data-a]');
        if (!a) return;
        if (a.dataset.a === 'new') app.newMenu(a, this.folder());
        if (a.dataset.a === 'reveal') this.reveal(app.activePath);
        if (a.dataset.a === 'collapse') { this.open.clear(); this.render(); }
      });
      this.box.addEventListener('click', (e) => {
        const r = e.target.closest('[data-k]');
        if (!r) return;
        this.select(r.dataset.k);
        if (r.dataset.file === undefined) this.toggle(r.dataset.k);
        else app.open(r.dataset.file, { focus: false });
      });
      this.box.addEventListener('dblclick', (e) => { const r = e.target.closest('[data-file]'); if (r) app.open(r.dataset.file); });
      this.box.addEventListener('contextmenu', (e) => { e.preventDefault(); const r = e.target.closest('[data-k]'); if (r) this.select(r.dataset.k); this.contextMenu(e.clientX, e.clientY, r); });
      this.box.addEventListener('keydown', (e) => this.keys(e));
      this.box.addEventListener('dragover', (e) => { if (!e.dataTransfer.types.includes('Files')) return; e.preventDefault(); this.box.classList.add('tree-drop'); });
      this.box.addEventListener('dragleave', () => this.box.classList.remove('tree-drop'));
      this.box.addEventListener('drop', (e) => { e.preventDefault(); this.box.classList.remove('tree-drop'); app.importFiles([...e.dataTransfer.files]); });
      this.box.addEventListener('pointerdown', (e) => this.startMove(e));
    }
    build() {
      const ws = this.app.ws;
      const p = ws.project;
      const paths = [...ws.files.keys()];
      const node = (key, name, ic, extra = {}) => ({ key, name, ic, kids: [], ...extra });
      const file = (path, extra) => node('f:' + path, base(path), fileIcon(path, ws), { file: path, ...extra });
      if (this.view.value === 'project') {
        const root = node('d:', p.name, 'folder', { dir: '' });
        const map = new Map([['', root]]);
        const dir = (d) => { if (!map.has(d)) { const n = node('d:' + d, base(d), 'folder', { dir: d }); map.set(d, n); dir(dirOf(d)).kids.push(n); } return map.get(d); };
        ws.dirs.forEach(dir);
        paths.forEach(f => dir(dirOf(f)).kids.push(file(f)));
        const sort = (n) => { n.kids.sort((a, b) => Number(Boolean(a.file)) - Number(Boolean(b.file)) || a.name.localeCompare(b.name)); n.kids.forEach(sort); };
        sort(root);
        return root.kids;
      }
      const man = node('g:manifests', 'manifests', 'folder');
      const java = node('g:java', 'java', 'folder', { dir: p.srcPrefix.replace(/\/$/, '') });
      const res = node('g:res', 'res', 'folder', { dir: p.resPrefix.replace(/\/$/, '') });
      const other = node('g:other', L('Diğer dosyalar', 'Other files'), 'folder');
      const pk = new Map();
      const pack = (d) => { if (!pk.has(d)) { const n = node('d:' + d, d.slice(p.srcPrefix.length).split('/').join('.') || '(default)', 'folder', { dir: d }); pk.set(d, n); java.kids.push(n); } return pk.get(d); };
      const rt = new Map();
      for (const d of ws.dirs) {
        if (d.startsWith(p.srcPrefix) && d !== p.srcPrefix.slice(0, -1) && !ws.dirs.some(x => x.startsWith(d + '/')) && !paths.some(f => dirOf(f) === d)) pack(d);
      }
      for (const f of paths) {
        if (f === p.manifest) man.kids.push(file(f));
        else if (f.startsWith(p.srcPrefix)) pack(dirOf(f)).kids.push(file(f));
        else if (f.startsWith(p.resPrefix) && f.slice(p.resPrefix.length).includes('/')) {
          const folder = f.slice(p.resPrefix.length).split('/')[0];
          const type = folder.split('-')[0];
          if (!rt.has(type)) { const n = node('r:' + type, type, 'folder', { dir: p.resPrefix + type }); rt.set(type, n); res.kids.push(n); }
          rt.get(type).kids.push(file(f, { note: folder === type ? '' : folder.slice(type.length + 1) }));
        } else other.kids.push(file(f, { note: dirOf(f) }));
      }
      res.kids.sort((a, b) => a.name.localeCompare(b.name));
      return [man, java, res, other].filter(n => n.kids.length);
    }
    render() {
      const ws = this.app.ws;
      if (!ws.project) { this.box.innerHTML = ''; return; }
      const q = this.filter.value.trim().toLowerCase();
      if (!this.seeded || this.seeded !== ws.project.id) { this.seeded = ws.project.id; for (const d of ws.dirs) if (ws.project.srcPrefix.startsWith(d + '/') || d.startsWith(ws.project.srcPrefix)) this.open.add('d:' + d); this.open.add('r:layout'); this.open.add('r:values'); }
      const sev = new Map();
      for (const [p, l] of ws.diags) sev.set(p, l.some(d => d.severity === 'error') ? 'error' : 'warning');
      const match = (n) => !q || (n.file ? n.name.toLowerCase().includes(q) : n.kids.some(match));
      const errIn = (n) => (n.file ? sev.get(n.file) === 'error' : n.kids.some(errIn));
      const out = [];
      const walk = (n, depth) => {
        if (!match(n)) return;
        const isOpen = q || this.open.has(n.key);
        const f = n.file;
        out.push(`<div class="tree-row${n.key === this.sel ? ' tree-sel' : ''}${errIn(n) ? ' tree-err' : ''}${f === this.app.activePath ? ' tree-now' : ''}" role="treeitem" ${f ? '' : `aria-expanded="${Boolean(isOpen)}"`} data-k="${esc(n.key)}" ${f ? `data-file="${esc(f)}"` : ''} ${n.dir !== undefined ? `data-dir="${esc(n.dir)}"` : ''} style="--d:${depth}" title="${esc(f || n.dir || n.name)}"><span class="tree-tw">${f ? '' : icon(isOpen ? 'down' : 'chevron', 11)}</span><span class="tree-ic tree-i-${n.ic}">${icon(n.ic, 15)}</span><span class="tree-name">${esc(n.name)}</span>${n.note ? `<small>${esc(n.note)}</small>` : ''}${f && ws.isDirty(f) ? '<i class="tree-dirty"></i>' : ''}</div>`);
        if (isOpen) n.kids.forEach(k => walk(k, depth + 1));
      };
      this.nodes = this.build();
      this.nodes.forEach(n => walk(n, 0));
      this.box.innerHTML = out.join('') || `<p class="tw-empty">${L('Eşleşen dosya yok', 'No matching files')}</p>`;
    }
    select(key) { this.sel = key; this.box.querySelectorAll('.tree-sel').forEach(r => r.classList.remove('tree-sel')); const r = this.row(key); if (r) r.classList.add('tree-sel'); }
    row(key) { return this.box.querySelector(`[data-k="${CSS.escape(key)}"]`); }
    toggle(key) { this.open.has(key) ? this.open.delete(key) : this.open.add(key); this.render(); }
    folder() { const r = this.sel && this.row(this.sel); return r ? (r.dataset.file ? dirOf(r.dataset.file) : r.dataset.dir || '') : ''; }
    reveal(path) {
      if (!path) return;
      const find = (n, trail) => { if (n.file === path) { trail.forEach(k => this.open.add(k)); return true; } return n.kids.some(k => find(k, [...trail, n.key])); };
      (this.nodes || this.build()).some(n => find(n, []));
      this.sel = 'f:' + path;
      this.render();
      const r = this.row(this.sel);
      if (r) r.scrollIntoView({ block: 'nearest' });
    }
    keys(e) {
      const rows = [...this.box.querySelectorAll('[data-k]')];
      const i = rows.findIndex(r => r.dataset.k === this.sel);
      const r = rows[i];
      const go = (n) => { if (n) { this.select(n.dataset.k); n.scrollIntoView({ block: 'nearest' }); } };
      const stop = () => { e.preventDefault(); e.stopPropagation(); };
      if (e.key === 'ArrowDown') { stop(); go(rows[i + 1] || rows[0]); } else if (e.key === 'ArrowUp') { stop(); go(rows[i - 1]); } else if (r && e.key === 'ArrowRight') { stop(); if (!r.dataset.file && !this.open.has(this.sel)) this.toggle(this.sel); else go(rows[i + 1]); } else if (r && e.key === 'ArrowLeft') { stop(); if (!r.dataset.file && this.open.has(this.sel)) this.toggle(this.sel); else go(rows.slice(0, i).reverse().find(x => Number(x.style.getPropertyValue('--d')) < Number(r.style.getPropertyValue('--d')))); } else if (r && e.key === 'Enter') { stop(); if (r.dataset.file) this.app.open(r.dataset.file); else this.toggle(this.sel); } else if (r && e.key === 'Delete') { stop(); this.app.removePath(r.dataset.file || r.dataset.dir); } else if (r && (e.key === 'F2' || (e.key === 'F6' && e.shiftKey))) { stop(); this.app.renamePath(r.dataset.file || r.dataset.dir); }
    }
    contextMenu(x, y, r) {
      const app = this.app;
      const f = r && r.dataset.file;
      const d = r && r.dataset.dir;
      const path = f || d;
      menu(x, y, [
        { label: L('Yeni', 'New'), icon: 'plus', items: app.newItems(this.folder()) },
        f && { label: L('Aç', 'Open'), run: () => app.open(f) }, '-',
        path && { label: L('Yeniden adlandır…', 'Rename…'), key: 'F2', run: () => app.renamePath(path) },
        path && { label: L('Sil', 'Delete'), key: 'Del', danger: true, run: () => app.removePath(path) }, '-',
        f && /\.java$/.test(f) && /Activity\.java$/.test(f) && { label: L('Bu ekranla çalıştır', 'Run this activity'), icon: 'run', run: () => app.phone.run(app.fqName(f)) },
        f && app.ws.text(f) != null && { label: L('Yerel geçmiş…', 'Local history…'), icon: 'history', run: () => app.history(f) },
        f && { label: L('Yolu kopyala', 'Copy path'), run: () => navigator.clipboard.writeText(f) },
        { label: L('Klasörde ara…', 'Find in folder…'), icon: 'find', run: () => app.findInFiles('', this.folder()) }, '-',
        { label: L('Resim içe aktar…', 'Import images…'), icon: 'image', run: () => app.pickImages() },
        { label: L('Diskten yenile', 'Reload from disk'), icon: 'refresh', run: () => app.ws.sync() }
      ]);
    }
    /** Drag a file onto a folder to move it. */
    startMove(e) {
      const r = e.target.closest('[data-file]');
      if (!r || e.button) return;
      const sx = e.clientX; const sy = e.clientY;
      let ghost = null; let target = null;
      const move = (ev) => {
        if (!ghost) {
          if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
          ghost = el(`<div class="ds-ghost">${esc(base(r.dataset.file))}</div>`);
          document.body.appendChild(ghost);
          document.body.classList.add('ds-dragging');
        }
        ghost.style.transform = `translate(${ev.clientX + 12}px,${ev.clientY + 10}px)`;
        const o = document.elementFromPoint(ev.clientX, ev.clientY);
        const t = o && o.closest('.tree-row');
        this.box.querySelectorAll('.tree-over').forEach(q => q.classList.remove('tree-over'));
        const d = t && (t.dataset.dir !== undefined ? t.dataset.dir : dirOf(t.dataset.file || ''));
        target = t && d !== dirOf(r.dataset.file) ? d : null;
        if (target != null) t.classList.add('tree-over');
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        if (!ghost) return;
        ghost.remove();
        document.body.classList.remove('ds-dragging');
        this.box.querySelectorAll('.tree-over').forEach(q => q.classList.remove('tree-over'));
        if (target != null) this.app.moveFile(r.dataset.file, (target ? target + '/' : '') + base(r.dataset.file));
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up, { once: true });
    }
  }

  /* ---------- structure ---------- */
  class Structure {
    constructor(app) {
      this.app = app;
      this.el = el('<div class="tw"><div class="tree tree-flat"></div></div>');
      this.box = this.el.firstElementChild;
      this.box.addEventListener('click', (e) => { const r = e.target.closest('[data-s]'); if (r) app.open(this.path, { start: Number(r.dataset.s), end: Number(r.dataset.e) }); });
    }
    refresh() { clearTimeout(this.timer); this.timer = setTimeout(() => this.render(), 250); }
    async render() {
      const path = this.app.activePath;
      this.path = path;
      if (!path || !this.el.isConnected) { this.box.innerHTML = `<p class="tw-empty">${L('Açık dosya yok', 'No open file')}</p>`; return; }
      const items = [];
      if (path.endsWith('.xml')) {
        const { root } = X.parse(this.app.ws.text(path));
        const walk = (n, d) => { items.push({ d, k: 'tag', name: n.tag.split('.').pop(), detail: (X.getAttr(n, 'android:id') || X.getAttr(n, 'name') || X.getAttr(n, 'android:name') || '').replace(/^@\+?id\//, ''), s: n.nameStart, e: n.nameEnd }); n.children.forEach(c => walk(c, d + 1)); };
        if (root) walk(root, 0);
      } else if (path.endsWith('.java')) {
        const list = await this.app.ws.lang('outline', { path }).catch(() => []);
        if (this.path !== path) return;
        const walk = (n, d) => { items.push({ d, k: n.kind, name: n.name, detail: n.detail, s: n.nameStart, e: n.nameEnd, priv: n.modifiers.includes('private') }); n.children.forEach(c => walk(c, d + 1)); };
        (list || []).forEach(n => walk(n, 0));
      }
      const K = { class: 'C', interface: 'I', enum: 'E', method: 'm', constructor: 'c', field: 'f', tag: '‹›' };
      this.box.innerHTML = items.map(i => `<div class="tree-row" data-s="${i.s}" data-e="${i.e}" style="--d:${i.d}"><i class="ce-kind ce-k-${i.k === 'constructor' ? 'method' : i.k}">${K[i.k] || '·'}</i><span class="tree-name">${esc(i.name)}</span><small>${esc(i.detail || '')}</small></div>`).join('') || `<p class="tw-empty">${L('Gösterilecek yapı yok', 'Nothing to show')}</p>`;
    }
  }

  /* ---------- problems ---------- */
  class Problems {
    constructor(app) {
      this.app = app;
      this.el = el('<div class="tw"><div class="tree tree-flat pr"></div></div>');
      this.actions = el(`<span class="tw-seg"><button type="button" data-f="all">${L('Tüm proje', 'Project')}</button><button type="button" data-f="file">${L('Bu dosya', 'This file')}</button><button type="button" data-f="error">${L('Yalnız hatalar', 'Errors only')}</button></span>`);
      this.mode = 'all';
      this.actions.addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (b) { this.mode = b.dataset.f; this.render(); } });
      this.box = this.el.firstElementChild;
      this.box.addEventListener('click', (e) => {
        const r = e.target.closest('[data-p]');
        if (!r) return;
        const d = this.items[Number(r.dataset.p)];
        if (d) app.open(d.path, { start: d.start, end: d.start, line: d.line, col: d.col, mode: 'code', fixes: Boolean(e.target.closest('[data-fix]')) });
        else app.open(r.dataset.path);
      });
    }
    render() {
      this.actions.querySelectorAll('button').forEach(b => b.classList.toggle('st-on', b.dataset.f === this.mode));
      const ws = this.app.ws;
      this.items = [];
      const html = [];
      const paths = [...ws.diags.keys()].filter(p => this.mode !== 'file' || p === this.app.activePath).sort((a, b) => Number(ws.diags.get(b).some(d => d.severity === 'error')) - Number(ws.diags.get(a).some(d => d.severity === 'error')) || a.localeCompare(b));
      for (const p of paths) {
        const list = ws.diags.get(p).filter(d => this.mode !== 'error' || d.severity === 'error').sort((a, b) => Number(b.severity === 'error') - Number(a.severity === 'error') || a.line - b.line);
        if (!list.length) continue;
        html.push(`<div class="tree-row pr-file" data-p="x" data-path="${esc(p)}">${icon(fileIcon(p, ws), 14)}<span class="tree-name">${esc(base(p))}</span><small>${list.length}</small></div>`);
        for (const d of list.slice(0, 100)) {
          const fixable = this.app.fixesFor(d).length > 0;
          html.push(`<div class="tree-row pr-${d.severity}" data-p="${this.items.length}" style="--d:1"><i class="pr-dot"></i><span class="pr-msg">${esc(d.message)}${d.hint ? `<em>${esc(d.hint)}</em>` : ''}</span><small>${d.line}:${d.col}</small>${fixable ? `<button type="button" data-fix title="Alt+Enter">${L('Düzelt', 'Fix')}</button>` : ''}</div>`);
          this.items.push(d);
        }
      }
      if (ws.javaError) html.unshift(`<p class="tw-note">${esc(errorText(ws.javaError))}</p>`);
      this.box.innerHTML = html.join('') || `<p class="tw-empty">${L('Sorun yok', 'No problems')}</p>`;
    }
  }

  /* ---------- logcat ---------- */
  class Logcat {
    constructor(app) {
      this.app = app;
      this.lines = [];
      this.source = 'phone';
      this.el = el('<div class="tw"><div class="log" tabindex="0" role="log"></div></div>');
      this.actions = el(`<span class="tw-row"><select class="tw-select" data-k="source" aria-label="${L('Kaynak', 'Source')}"></select><select class="tw-select" data-k="level" aria-label="${L('Düzey', 'Level')}">${[['V', 'Verbose'], ['D', 'Debug'], ['I', 'Info'], ['W', 'Warn'], ['E', 'Error']].map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select><input type="search" class="tw-in" placeholder="${L('Süz: tag veya metin', 'Filter: tag or text')}" aria-label="${L('Süz', 'Filter')}">${btn('clear', 'trash', L('Temizle', 'Clear'))}</span>`);
      this.box = this.el.firstElementChild;
      this.actions.addEventListener('change', (e) => { if (e.target.dataset.k === 'source') this.setSource(e.target.value); this.render(); });
      this.actions.querySelector('input').addEventListener('input', () => this.render());
      this.actions.querySelector('[data-a=clear]').addEventListener('click', () => { this.lines = []; this.render(); });
      this.box.addEventListener('click', (e) => { const a = e.target.closest('[data-src]'); if (a) app.openSource(a.dataset.src, Number(a.dataset.line)); });
      this.setDevices([]);
    }
    setDevices(list) {
      const s = this.actions.querySelector('[data-k=source]');
      s.innerHTML = `<option value="phone">${L('Sanal telefon', 'Virtual phone')}</option>` + list.filter(d => d.state === 'device').map(d => `<option value="${esc(d.serial)}">${esc(d.name || d.model || d.serial)}</option>`).join('');
      s.value = [...s.options].some(o => o.value === this.source) ? this.source : 'phone';
      if (s.value !== this.source) this.setSource('phone');
    }
    async setSource(v) {
      this.source = v;
      this.actions.querySelector('[data-k=source]').value = v;
      this.lines = [];
      this.render();
      try { await api('logcat', { id: this.app.ws.project.id, serial: v === 'phone' ? '' : v }); } catch (e) { toast(errorText(e), 'error'); }
    }
    /** adb "brief" format: "D/Tag( 1234): message" */
    device(line) {
      const m = /^([VDIWEF])\/(.*?)\s*\(\s*\d+\):\s?(.*)$/.exec(line);
      this.add([m ? { time: Date.now(), level: m[1] === 'F' ? 'E' : m[1], tag: m[2], message: m[3] } : { time: '', level: 'I', tag: '', message: line }]);
    }
    add(list, clear) {
      if (clear) this.lines = [];
      for (const l of list) this.lines.push({ ...l, time: typeof l.time === 'number' ? new Date(l.time).toLocaleTimeString('tr-TR') + '.' + String(l.time % 1000).padStart(3, '0') : l.time });
      if (this.lines.length > 3000) this.lines.splice(0, this.lines.length - 3000);
      if (!this.queued) { this.queued = true; requestAnimationFrame(() => { this.queued = false; this.render(); }); }
    }
    render() {
      if (!this.el.isConnected) return;
      const min = 'VDIWE'.indexOf(this.actions.querySelector('[data-k=level]').value);
      const q = this.actions.querySelector('input').value.toLowerCase();
      const stick = this.box.scrollTop + this.box.clientHeight >= this.box.scrollHeight - 30;
      const shown = this.lines.filter(l => 'VDIWE'.indexOf(l.level) >= min && (!q || (l.tag + ' ' + l.message).toLowerCase().includes(q))).slice(-1200);
      const link = (s) => esc(s).replace(/\(([\w$]+\.java):(\d+)\)/g, '(<a data-src="$1" data-line="$2">$1:$2</a>)');
      this.box.innerHTML = shown.map(l => `<div class="log-${l.level}"><time>${esc(l.time)}</time><b>${l.level}</b><i>${esc(l.tag)}</i><span>${link(l.message)}</span></div>`).join('') || `<p class="tw-empty">${L('Log.d("ETIKET", "mesaj") ve System.out.println çıktıları burada görünür', 'Log.d("TAG", "message") and System.out.println output appears here')}</p>`;
      if (stick) this.box.scrollTop = this.box.scrollHeight;
    }
  }

  /* ---------- build ---------- */
  class Build {
    constructor(app) {
      this.app = app;
      this.el = el('<div class="tw"><div class="bd-head"></div><div class="log bd" role="log"></div></div>');
      this.actions = el(`<span>${btn('build', 'build', L('APK derle', 'Build APK'))}${btn('zip', 'folder', L('Projeyi ZIP indir', 'Download project ZIP'))}</span>`);
      this.box = this.el.querySelector('.log');
      this.head = this.el.querySelector('.bd-head');
      this.actions.addEventListener('click', (e) => { const a = e.target.closest('[data-a]'); if (a) app.run(a.dataset.a === 'zip' ? 'file.zip' : 'build.apk'); });
      this.el.addEventListener('click', (e) => { const a = e.target.closest('[data-path]'); if (a) app.open(a.dataset.path, { line: Number(a.dataset.line), mode: 'code' }); });
      this.idle();
    }
    idle() { const p = this.app.ws.project; this.head.innerHTML = p && p.hasApk ? this.ready(p.apkSize) : `<p class="tw-empty">${L('APK derlemek için Ctrl+F9', 'Press Ctrl+F9 to build an APK')}</p>`; }
    ready(size) { return `<div class="bd-ok">${icon('apk', 18)}<span>${L('APK hazır', 'APK ready')} · ${(size / 1024).toFixed(0)} KB</span><a class="st-btn st-primary" href="/api/studio/apk?id=${this.app.ws.project.id}" download>${L('APK indir', 'Download APK')}</a></div>`; }
    start() { this.box.innerHTML = ''; this.head.innerHTML = `<div class="bd-run"><i class="av-spinner"></i><span>${L('Derleniyor…', 'Building…')}</span></div>`; }
    line(t) { const d = document.createElement('div'); d.textContent = t; this.box.appendChild(d); this.box.scrollTop = this.box.scrollHeight; }
    done(r) {
      if (r.ok) { this.head.innerHTML = this.ready(r.size); this.line(`BUILD SUCCESSFUL ${(r.ms / 1000).toFixed(1)}s`); return; }
      this.head.innerHTML = `<div class="bd-bad">${icon('problems', 18)}<span>${L('Derleme başarısız', 'Build failed')} (${esc(r.stage || '')})</span></div>`;
      for (const d of [...(r.diagnostics || []), ...(r.resourceErrors || [])].slice(0, 60)) this.box.appendChild(el(`<div class="log-${d.severity === 'error' ? 'E' : 'W'}"><a data-path="${esc(d.path)}" data-line="${d.line}">${esc(base(d.path))}:${d.line}</a> <span>${esc(d.message)}</span></div>`));
      if (r.error && !(r.diagnostics || []).length) this.line(r.error);
      this.box.scrollTop = this.box.scrollHeight;
    }
  }

  /* ---------- find in files ---------- */
  class Find {
    constructor(app) {
      this.app = app;
      this.el = el(`<div class="tw fd"><div class="fd-bar"><div class="fd-row"><input type="text" class="tw-in" data-k="q" spellcheck="false" placeholder="${L('Dosyalarda ara', 'Find in files')}" aria-label="${L('Dosyalarda ara', 'Find in files')}"><button type="button" class="tw-opt" data-o="case" title="${L('Büyük/küçük harf', 'Match case')}">Aa</button><button type="button" class="tw-opt" data-o="word" title="${L('Tam kelime', 'Whole word')}">W</button><button type="button" class="tw-opt" data-o="regex" title="Regex">.*</button></div>
        <div class="fd-row"><input type="text" class="tw-in" data-k="r" spellcheck="false" placeholder="${L('Yerine yaz', 'Replace with')}" aria-label="${L('Yerine yaz', 'Replace with')}"><input type="text" class="tw-in fd-mask" data-k="mask" spellcheck="false" placeholder="*.java, res/layout" aria-label="${L('Dosya süzgeci', 'File mask')}"><button type="button" class="st-btn" data-a="all">${L('Tümünü değiştir', 'Replace all')}</button></div></div><div class="fd-info"></div><div class="tree tree-flat"></div></div>`);
      this.box = this.el.querySelector('.tree');
      this.info = this.el.querySelector('.fd-info');
      this.opts = { case: false, word: false, regex: false };
      this.off = new Set();
      this.el.addEventListener('input', (e) => { if (e.target.dataset.k !== 'r') { clearTimeout(this.t); this.t = setTimeout(() => this.search(), 160); } });
      this.el.addEventListener('click', (e) => {
        const o = e.target.closest('[data-o]');
        if (o) { this.opts[o.dataset.o] = !this.opts[o.dataset.o]; o.classList.toggle('st-on', this.opts[o.dataset.o]); this.search(); return; }
        if (e.target.closest('[data-a=all]')) { this.replaceAll(); return; }
        const f = e.target.closest('[data-g]');
        if (f) { this.off.has(f.dataset.g) ? this.off.delete(f.dataset.g) : this.off.add(f.dataset.g); this.draw(); return; }
        const r = e.target.closest('[data-i]');
        if (r) { const i = this.items[Number(r.dataset.i)]; app.open(i.path, { start: i.start, end: i.end, mode: 'code' }); }
      });
    }
    in(k) { return this.el.querySelector(`[data-k="${k}"]`); }
    open(q, folder) {
      this.fixed = null;
      if (q) this.in('q').value = q;
      if (folder !== undefined) this.in('mask').value = folder;
      this.in('q').focus();
      this.in('q').select();
      this.search();
    }
    /** Shows a fixed list such as "find usages" results. */
    show(title, items) { this.fixed = title; this.items = items; this.off.clear(); this.draw(); }
    regex() {
      const q = this.in('q').value;
      if (!q) return null;
      let s = this.opts.regex ? q : q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (this.opts.word) s = `(?<![\\p{L}\\d_$])(?:${s})(?![\\p{L}\\d_$])`;
      try { return new RegExp(s, 'gmu' + (this.opts.case ? '' : 'i')); } catch (_) { return undefined; }
    }
    search() {
      this.fixed = null;
      const re = this.regex();
      this.items = [];
      this.info.textContent = re === undefined ? L('Geçersiz regex', 'Invalid regex') : '';
      const masks = this.in('mask').value.split(',').map(s => s.trim()).filter(Boolean).map(m => (/[*?]/.test(m) ? new RegExp('^' + m.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i') : m.toLowerCase()));
      const ok = (p) => !masks.length || masks.some(m => (m instanceof RegExp ? m.test(base(p)) || m.test(p) : p.toLowerCase().includes(m)));
      if (re) for (const f of this.app.ws.files.values()) {
        if (f.text == null || !ok(f.path)) continue;
        for (const m of f.text.matchAll(re)) { if (!m[0]) continue; this.items.push({ path: f.path, start: m.index, end: m.index + m[0].length }); if (this.items.length >= 2000) break; }
      }
      this.draw();
    }
    draw() {
      const html = [];
      const by = new Map();
      this.items.forEach((it, i) => { if (!by.has(it.path)) by.set(it.path, []); by.get(it.path).push([it, i]); });
      for (const [p, list] of by) {
        html.push(`<div class="tree-row pr-file" data-g="${esc(p)}">${icon(this.off.has(p) ? 'chevron' : 'down', 11)}${icon(fileIcon(p, this.app.ws), 14)}<span class="tree-name">${esc(base(p))}</span><small>${esc(dirOf(p))} · ${list.length}</small></div>`);
        if (this.off.has(p)) continue;
        const text = this.app.ws.text(p) || '';
        const at = lineIndex(text);
        for (const [it, i] of list.slice(0, 300)) {
          const { line } = at(it.start);
          const a = text.lastIndexOf('\n', it.start - 1) + 1;
          const nl = text.indexOf('\n', it.start);
          const b = nl === -1 ? text.length : nl;
          const from = Math.max(a, it.start - 60);
          html.push(`<div class="tree-row fd-hit" data-i="${i}" style="--d:1"><small>${line}</small><code>${esc(text.slice(from, it.start).trimStart())}<mark>${esc(text.slice(it.start, Math.min(it.end, b)))}</mark>${esc(text.slice(Math.min(it.end, b), Math.min(b, it.end + 120)))}</code>${it.isDefinition ? `<em>${L('tanım', 'definition')}</em>` : ''}</div>`);
        }
      }
      if (this.fixed || this.items.length) this.info.textContent = `${this.fixed ? this.fixed + ': ' : ''}${L(`${this.items.length} sonuç, ${by.size} dosya`, `${this.items.length} results in ${by.size} files`)}`;
      this.box.innerHTML = html.join('') || `<p class="tw-empty">${this.in('q').value ? L('Sonuç yok', 'No results') : L('Aramak için yaz', 'Type to search')}</p>`;
    }
    async replaceAll() {
      const re = this.regex();
      if (!re || !this.items.length || this.fixed) return;
      const files = [...new Set(this.items.map(i => i.path))];
      if (!(await confirm({ title: L('Tümünü değiştir', 'Replace all'), text: L(`${files.length} dosyada ${this.items.length} yer değişecek. Her dosyada Ctrl+Z ile geri alabilirsin.`, `${this.items.length} places in ${files.length} files will change. You can undo in each file with Ctrl+Z.`), ok: L('Değiştir', 'Replace'), cancel: L('Vazgeç', 'Cancel') }))) return;
      const r = this.in('r').value;
      for (const p of files) this.app.ws.setText(p, this.opts.regex ? this.app.ws.text(p).replace(re, r) : this.app.ws.text(p).replace(re, () => r), 'tool');
      this.search();
    }
  }

  /* ---------- TODO ---------- */
  class Todo {
    constructor(app) {
      this.app = app;
      this.el = el('<div class="tw"><div class="tree tree-flat"></div></div>');
      this.box = this.el.firstElementChild;
      this.box.addEventListener('click', (e) => { const r = e.target.closest('[data-i]'); if (r) { const i = this.items[Number(r.dataset.i)]; app.open(i.path, { start: i.start, end: i.end, mode: 'code' }); } });
    }
    render() {
      this.items = [];
      for (const f of this.app.ws.files.values()) {
        if (f.text == null || !/\.(java|xml|gradle|kts)$/.test(f.path)) continue;
        const at = lineIndex(f.text);
        for (const m of f.text.matchAll(/(?:\/\/|\/\*|\*|<!--)[^\n]*?\b(TODO|FIXME|YAPILACAK)\b:?[ \t]*([^\n]*)/g)) { const s = m.index + m[0].search(/TODO|FIXME|YAPILACAK/); this.items.push({ path: f.path, start: s, end: s + m[1].length, tag: m[1], text: m[2].replace(/-->|\*\//g, '').trim(), line: at(s).line }); }
      }
      this.app.dock.badge('todo', this.items.length ? String(this.items.length) : '');
      this.box.innerHTML = this.items.map((t, i) => `<div class="tree-row" data-i="${i}"><b class="td-${t.tag}">${t.tag}</b><span class="tree-name">${esc(t.text || '…')}</span><small>${esc(base(t.path))}:${t.line}</small></div>`).join('') || `<p class="tw-empty">${L('Kodda // TODO: yazdığın notlar burada listelenir', 'Notes written as // TODO: are listed here')}</p>`;
    }
  }

  /* ---------- resource manager ---------- */
  class ResourceManager {
    constructor(app) {
      this.app = app;
      this.tab = 'drawable';
      const tabs = [['drawable', L('Çizimler', 'Drawables')], ['color', L('Renkler', 'Colors')], ['string', L('Metinler', 'Strings')], ['layout', L('Layoutlar', 'Layouts')], ['dimen', L('Ölçüler', 'Dimensions')], ['other', L('Diğer', 'Other')]];
      this.el = el(`<div class="tw rs"><div class="rs-tabs" role="tablist">${tabs.map(([id, n]) => `<button type="button" role="tab" data-t="${id}">${n}</button>`).join('')}</div><label class="tw-search">${icon('search', 13)}<input type="search" placeholder="${L('Kaynak ara', 'Search resources')}" aria-label="${L('Kaynak ara', 'Search resources')}"></label><div class="rs-body"></div></div>`);
      this.actions = el(`<span>${btn('add', 'plus', L('Kaynak ekle', 'Add resource'))}${btn('import', 'image', L('Resim içe aktar', 'Import images'))}</span>`);
      this.box = this.el.querySelector('.rs-body');
      this.el.querySelector('.rs-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) { this.tab = b.dataset.t; this.render(); } });
      this.el.querySelector('input').addEventListener('input', () => this.render());
      this.actions.addEventListener('click', (e) => { const a = e.target.closest('[data-a]'); if (!a) return; if (a.dataset.a === 'import') app.pickImages(); else this.add(a); });
      this.box.addEventListener('click', (e) => {
        const r = e.target.closest('[data-n]');
        if (!r || e.target.closest('input')) return;
        app.openResource(r.dataset.ty, r.dataset.n);
      });
      this.box.addEventListener('contextmenu', (e) => {
        const r = e.target.closest('[data-n]');
        if (!r) return;
        e.preventDefault();
        const { n, ty } = r.dataset;
        menu(e.clientX, e.clientY, [
          { label: L('Tanıma git', 'Go to definition'), run: () => app.openResource(ty, n) }, { label: L('Kullanımlarını bul', 'Find usages'), run: () => app.usagesOfResource(ty, n) },
          { label: L('Yeniden adlandır…', 'Rename…'), run: () => app.renameResource(ty, n) }, { label: L('Başvuruyu kopyala', 'Copy reference'), run: () => navigator.clipboard.writeText(`@${ty}/${n}`) }, '-',
          { label: L('Sil', 'Delete'), danger: true, run: () => app.removeResource(ty, n) }
        ]);
      });
      this.box.addEventListener('change', (e) => {
        const r = e.target.closest('[data-n]');
        if (r) app.ws.setValue(r.dataset.ty, r.dataset.n, e.target.type === 'color' ? e.target.value.toUpperCase() : e.target.value).catch(x => toast(errorText(x), 'error'));
      });
    }
    add(anchor) {
      const t = this.tab;
      if (['color', 'string', 'dimen'].includes(t)) { this.app.newValue(t); return; }
      menu(0, 0, this.app.newItems('').filter(i => i && i.group === 'res'), { anchor });
    }
    render() {
      if (!this.app.ws.project) return;
      this.el.querySelectorAll('[data-t]').forEach(b => { b.classList.toggle('st-on', b.dataset.t === this.tab); b.setAttribute('aria-selected', String(b.dataset.t === this.tab)); });
      if (this.box.contains(document.activeElement)) return;
      const res = this.app.ws.res;
      const q = this.el.querySelector('input').value.toLowerCase();
      const names = (t) => [...res.names[t]].filter(n => n.toLowerCase().includes(q)).sort();
      const T = this.tab;
      const row = (ty, n, inner) => `<div class="rs-row" data-ty="${ty}" data-n="${esc(n)}">${inner}</div>`;
      let html = '';
      if (T === 'drawable') html = ['drawable', 'mipmap'].flatMap(ty => names(ty).map(n => { const d = res.drawable(`@${ty}/${n}`); return `<button type="button" class="rs-card" data-ty="${ty}" data-n="${esc(n)}"><span class="rs-prev">${d && d.svg ? d.svg : d && d.url ? `<img src="${esc(d.url)}" alt="" loading="lazy">` : d && d.css ? `<i style="${esc(Object.entries(d.css).map(([k, v]) => k.replace(/[A-Z]/g, c => '-' + c.toLowerCase()) + ':' + v).join(';'))}"></i>` : ''}</span><small>${esc(n)}</small></button>`; })).join('');
      if (T === 'layout') html = names('layout').map(n => row('layout', n, `${icon('design', 15)}<b>${esc(n)}</b>`)).join('');
      if (T === 'color') html = names('color').map(n => { const c = res.color('@color/' + n); return row('color', n, `<label class="ds-sw"><i style="background:${esc(c || 'transparent')}"></i><input type="color" value="${/^#[0-9a-f]{6}/i.test(c) ? c.slice(0, 7) : '#000000'}"></label><b>${esc(n)}</b><input type="text" value="${esc(res.values.color[n] || '')}" spellcheck="false" aria-label="${esc(n)}">`); }).join('');
      if (T === 'string') html = names('string').map(n => row('string', n, `<b>${esc(n)}</b><input type="text" value="${esc(res.values.string[n] || '')}" aria-label="${esc(n)}">`)).join('');
      if (T === 'dimen') html = names('dimen').map(n => row('dimen', n, `<b>${esc(n)}</b><input type="text" value="${esc(res.values.dimen[n] || '')}" spellcheck="false" aria-label="${esc(n)}">`)).join('');
      if (T === 'other') html = ['menu', 'array', 'style', 'integer', 'bool', 'id'].map(ty => { const l = names(ty); return l.length ? `<h4>${ty}</h4>` + l.map(n => row(ty, n, `<b>${esc(n)}</b>`)).join('') : ''; }).join('');
      this.box.className = 'rs-body' + (T === 'drawable' ? ' rs-grid' : '');
      this.box.innerHTML = html || `<p class="tw-empty">${L('Kaynak yok. + ile ekle.', 'No resources. Add one with +.')}</p>`;
    }
  }

  /* ---------- devices ---------- */
  class Devices {
    constructor(app) {
      this.app = app;
      this.list = [];
      this.el = el('<div class="tw dv"><div class="dv-list"></div></div>');
      this.actions = el(`<span>${btn('refresh', 'refresh', L('Yenile', 'Refresh'))}${btn('wifi', 'wifi', L('Wi-Fi ile bağlan', 'Connect over Wi-Fi'))}</span>`);
      this.box = this.el.firstElementChild;
      this.actions.addEventListener('click', (e) => { const a = e.target.closest('[data-a]'); if (!a) return; if (a.dataset.a === 'refresh') this.refresh(true); else this.wifi(); });
      this.box.addEventListener('click', (e) => { const b = e.target.closest('[data-d]'); if (b) this.act(b.dataset.d, b.dataset.s, b); });
    }
    async refresh(loud) {
      if (!this.app.tools.adb) { this.box.innerHTML = `<p class="tw-empty">${L('adb bulunamadı. Gerçek telefona yüklemek için Android SDK Platform-Tools gerekir; sanal telefon onsuz da çalışır.', 'adb was not found. Installing on a real phone needs Android SDK Platform-Tools; the virtual phone works without it.')}</p>`; return; }
      if (loud || !this.list.length) this.box.innerHTML = `<div class="bd-run"><i class="av-spinner"></i><span>${L('Cihazlar aranıyor…', 'Looking for devices…')}</span></div>`;
      try { const r = await api('devices'); this.list = r.devices; this.avds = r.avds; } catch (e) { this.box.innerHTML = `<p class="tw-note">${esc(errorText(e))}</p>`; return; }
      this.app.logcat.setDevices(this.list);
      this.render();
    }
    render() {
      const S = { device: L('bağlı', 'connected'), unauthorized: L('izin bekliyor', 'unauthorized'), offline: L('çevrimdışı', 'offline') };
      const dev = this.list.map(d => `<div class="dv-card"><div>${icon('phone', 18)}<span><b>${esc(d.name || d.model || d.serial)}</b><small>${esc(d.serial)} · ${esc(S[d.state] || d.state)}</small></span></div>${d.state === 'device' ? `<div class="dv-act"><button type="button" class="st-btn st-primary" data-d="deploy" data-s="${esc(d.serial)}">${L('Yükle ve çalıştır', 'Install and run')}</button><button type="button" class="st-btn" data-d="log" data-s="${esc(d.serial)}">Logcat</button><button type="button" class="st-ib" data-d="shot" data-s="${esc(d.serial)}" title="${L('Ekran görüntüsü', 'Screenshot')}">${icon('camera')}</button><button type="button" class="st-ib" data-d="uninstall" data-s="${esc(d.serial)}" title="${L('Uygulamayı kaldır', 'Uninstall the app')}">${icon('trash')}</button></div>` : d.state === 'unauthorized' ? `<small>${L('Telefon ekranındaki USB hata ayıklama iznini onayla', 'Accept the USB debugging prompt on the phone')}</small>` : ''}</div>`).join('');
      const avd = (this.avds || []).map(a => `<div class="dv-card"><div>${icon('devices', 18)}<span><b>${esc(a.replace(/_/g, ' '))}</b><small>${L('emülatör', 'emulator')}</small></span></div><div class="dv-act"><button type="button" class="st-btn" data-d="avd" data-s="${esc(a)}">${L('Başlat', 'Start')}</button></div></div>`).join('');
      this.box.innerHTML = (dev || `<p class="tw-empty">${L('Bağlı cihaz yok. Telefonda USB hata ayıklamayı aç ve kabloyla bağla, ya da bir emülatör başlat.', 'No device connected. Turn on USB debugging and plug in a phone, or start an emulator.')}</p>`) + avd;
    }
    async act(a, s, b) {
      const app = this.app;
      const id = app.ws.project.id;
      b.disabled = true;
      try {
        if (a === 'deploy') await app.deploy(s);
        if (a === 'log') { app.dock.show('logcat'); app.logcat.setSource(s); }
        if (a === 'avd') { await api('startAvd', { name: s }); toast(L('Emülatör açılıyor; hazır olunca listede görünür', 'The emulator is starting and will appear in the list')); this.watch(); }
        if (a === 'uninstall' && await confirm({ title: L('Uygulamayı kaldır', 'Uninstall'), text: app.ws.project.packageName, ok: L('Kaldır', 'Uninstall'), cancel: L('Vazgeç', 'Cancel'), danger: true })) { const r = await api('uninstall', { id, serial: s }); toast(r.ok ? L('Kaldırıldı', 'Uninstalled') : r.message || r.error, r.ok ? '' : 'error'); }
        if (a === 'shot') {
          const r = await api('screenshot', { serial: s });
          const url = 'data:image/png;base64,' + r.png;
          dialog({ title: L('Ekran görüntüsü', 'Screenshot'), body: `<img class="dv-shot" src="${url}" alt="">`, actions: [{ label: L('İndir', 'Download'), primary: true, run: () => { const x = document.createElement('a'); x.href = url; x.download = 'ekran.png'; x.click(); } }] });
        }
      } catch (e) { toast(errorText(e), 'error'); }
      b.disabled = false;
    }
    watch() { let n = 0; clearInterval(this.timer); this.timer = setInterval(() => { if (++n > 24) clearInterval(this.timer); else this.refresh(); }, 5000); }
    async wifi() {
      const v = await prompt({ title: L('Wi-Fi ile bağlan', 'Connect over Wi-Fi'), label: L('Telefonun IP adresi ve portu', 'Phone IP address and port'), value: prefs.lastWifi || '192.168.1.', ok: L('Bağlan', 'Connect'), cancel: L('Vazgeç', 'Cancel'), hint: L('Geliştirici seçenekleri > Kablosuz hata ayıklama ekranında yazar', 'Shown in Developer options > Wireless debugging') });
      if (!v) return;
      prefs.lastWifi = v;
      window.StudioCore.savePrefs();
      try { const r = await api('connect', { target: v }); toast(r.message); this.refresh(); } catch (e) { toast(errorText(e), 'error'); }
    }
  }

  window.StudioTools = { ProjectTree, Structure, Problems, Logcat, Build, Find, Todo, ResourceManager, Devices, fileIcon, base, dirOf };
})();
