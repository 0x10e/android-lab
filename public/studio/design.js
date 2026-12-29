/*
 * Visual layout editor: palette, component tree, design surface and attributes.
 * Every action is a text patch on the layout XML (see xml.js), so the code tab
 * and the design tab are always the same document.
 */
(function () {
  'use strict';
  const X = window.StudioXml;
  const A = window.StudioAndroid;
  const { Renderer, CHECK_TAGS, EDIT_TAGS } = window.StudioRender;
  const { icon, el, menu, popover, esc, dialog } = window.StudioUI;
  const short = A.short;

  const DEVICES = [
    { id: 'medium', name: 'Medium Phone', w: 412, h: 915 }, { id: 'small', name: 'Small Phone', w: 360, h: 640 },
    { id: 'pixel', name: 'Pixel 9 Pro', w: 410, h: 914 }, { id: 'fold', name: 'Foldable', w: 673, h: 841 },
    { id: 'tablet', name: 'Medium Tablet', w: 800, h: 1280 }
  ];
  const ICONS = { TextView: 'Ab', EditText: 'I', Button: 'OK', ImageView: 'image', ImageButton: 'image', LinearLayout: 'structure', ListView: 'logcat' };
  const tagIcon = (tag) => {
    const v = ICONS[short(tag)];
    if (v && v.length > 2) return icon(v, 14);
    if (A.isContainer(tag)) return icon('design', 14);
    return `<b class="ds-ti">${esc(v || short(tag).replace(/[^A-Z]/g, '').slice(0, 2) || short(tag)[0])}</b>`;
  };
  const same = (a, b) => a && b && a.length === b.length && a.every((v, i) => v === b[i]);
  const idOf = (n) => (X.getAttr(n, 'android:id') || '').replace(/^@\+?id\//, '');

  class LayoutEditor {
    /**
     * host: element. api: { getText(), setText(text), context() -> { res, lint, androidx, methods }, L(tr,en), prefs, savePrefs(),
     *   createMethod(name), goToCode(node), goToMethod(name), pickResource(types, current) -> Promise, setString(name, value), extractString(value) -> Promise<ref>, renameId(old, new), title }
     */
    constructor(host, api) {
      this.api = api;
      this.L = api.L;
      this.path = [];
      this.hover = null;
      this.build(host);
      this.refresh();
    }

    get prefs() { return this.api.prefs; }

    build(host) {
      const L = this.L;
      const p = this.prefs;
      host.innerHTML = `
        <div class="ds">
          <div class="ds-side">
            <section class="ds-palette"><header><span>${L('Palet', 'Palette')}</span><label class="ds-search">${icon('search', 13)}<input type="search" placeholder="${L('Bileşen ara', 'Search')}" aria-label="${L('Bileşen ara', 'Search components')}"></label></header>
              <div class="ds-pbody"><nav class="ds-cats" role="tablist"></nav><div class="ds-items"></div></div></section>
            <div class="ds-hsplit" data-split="palette"></div>
            <section class="ds-tree"><header><span>${L('Bileşen Ağacı', 'Component Tree')}</span></header><div class="ds-tbody" role="tree" tabindex="0"></div></section>
          </div>
          <div class="ds-vsplit" data-split="side"></div>
          <div class="ds-main">
            <div class="ds-bar">
              <button class="st-ib" data-a="side" title="${L('Palet ve ağacı aç/kapat', 'Toggle palette and tree')}">${icon('split')}</button>
              <span class="ds-gap"></span>
              <button class="st-tb" data-a="device"><span class="ds-devname"></span>${icon('down', 12)}</button>
              <button class="st-ib" data-a="rotate" title="${L('Yatay/Dikey', 'Orientation')}">${icon('rotate')}</button>
              <button class="st-ib" data-a="dark" title="${L('Koyu tema', 'Night mode')}">${icon('moon')}</button>
              <button class="st-tb" data-a="surface" title="${L('Tasarım / Şema', 'Design / Blueprint')}"><span class="ds-surfname"></span>${icon('down', 12)}</button>
              <span class="ds-ctxbar"></span>
              <span class="ds-fill"></span>
              <button class="st-ib" data-a="zout" title="${L('Uzaklaştır', 'Zoom out')}">−</button>
              <button class="st-tb ds-zoom" data-a="zfit" title="${L('Sığdır', 'Zoom to fit')}">100%</button>
              <button class="st-ib" data-a="zin" title="${L('Yakınlaştır', 'Zoom in')}">+</button>
              <button class="st-ib" data-a="props" title="${L('Özellikleri aç/kapat', 'Toggle attributes')}">${icon('settings')}</button>
            </div>
            <div class="ds-canvas" tabindex="0" aria-label="${L('Tasarım yüzeyi', 'Design surface')}"><div class="ds-surfaces"></div></div>
          </div>
          <div class="ds-vsplit" data-split="props"></div>
          <aside class="ds-props"><header><span>${L('Özellikler', 'Attributes')}</span><label class="ds-search">${icon('search', 13)}<input type="search" placeholder="${L('Özellik ara', 'Search')}" aria-label="${L('Özellik ara', 'Search attributes')}"></label></header><div class="ds-prbody"></div></aside>
        </div>`;
      this.root = host.firstElementChild;
      const $ = (s) => this.root.querySelector(s);
      this.$ = $;
      this.canvas = $('.ds-canvas');
      this.surfaces = $('.ds-surfaces');
      this.treeEl = $('.ds-tbody');
      this.propsEl = $('.ds-prbody');
      this.cat = 'common';

      // Palette
      $('.ds-cats').innerHTML = A.CATS.map(([id, tr, en]) => `<button type="button" role="tab" data-c="${id}">${L(tr, en)}</button>`).join('');
      $('.ds-cats').addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) { this.cat = b.dataset.c; $('.ds-palette input').value = ''; this.renderPalette(); } });
      $('.ds-palette input').addEventListener('input', () => this.renderPalette());
      $('.ds-items').addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-p]'); if (b) this.startDrag(e, { item: A.PALETTE[Number(b.dataset.p)] }); });
      $('.ds-items').addEventListener('keydown', (e) => { const b = e.target.closest('[data-p]'); if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.addItem(A.PALETTE[Number(b.dataset.p)]); } });

      // Toolbar
      $('.ds-bar').addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b) this.action(b.dataset.a, b); });

      // Canvas
      this.canvas.addEventListener('pointerdown', (e) => this.canvasDown(e));
      this.canvas.addEventListener('dblclick', (e) => { const v = this.viewAt(e); if (v) this.editText(v); });
      this.canvas.addEventListener('contextmenu', (e) => { e.preventDefault(); const v = this.viewAt(e); if (v) this.select(v); this.contextMenu(e.clientX, e.clientY); });
      this.canvas.addEventListener('pointermove', (e) => { if (!this.drag) this.setHover(e.target.closest('.ds-frame') ? this.viewAt(e) : null); });
      this.canvas.addEventListener('pointerleave', () => this.setHover(null));
      this.canvas.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); this.zoomBy(e.deltaY < 0 ? 1.1 : 1 / 1.1); } }, { passive: false });
      this.canvas.addEventListener('keydown', (e) => this.keys(e));

      // Tree
      this.treeEl.addEventListener('pointerdown', (e) => {
        const r = e.target.closest('[data-path]');
        if (!r || e.button) return;
        const path = JSON.parse(r.dataset.path);
        if (e.target.closest('.ds-tw')) { this.collapsed.has(r.dataset.path) ? this.collapsed.delete(r.dataset.path) : this.collapsed.add(r.dataset.path); this.renderTree(); return; }
        this.select(path);
        if (path.length) this.startDrag(e, { path });
      });
      this.treeEl.addEventListener('dblclick', (e) => { const r = e.target.closest('[data-path]'); if (r) this.api.goToCode(this.node(JSON.parse(r.dataset.path))); });
      this.treeEl.addEventListener('contextmenu', (e) => { e.preventDefault(); const r = e.target.closest('[data-path]'); if (r) this.select(JSON.parse(r.dataset.path)); this.contextMenu(e.clientX, e.clientY); });
      this.treeEl.addEventListener('pointerover', (e) => { const r = e.target.closest('[data-path]'); this.setHover(r ? JSON.parse(r.dataset.path) : null); });
      this.treeEl.addEventListener('keydown', (e) => this.keys(e));
      this.collapsed = new Set();

      $('.ds-props input[type=search]').addEventListener('input', () => this.renderProps());

      // Internal splitters
      this.root.querySelectorAll('[data-split]').forEach(s => s.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        s.setPointerCapture(e.pointerId);
        const kind = s.dataset.split;
        const startX = e.clientX;
        const startY = e.clientY;
        const from = { side: p.sideW, props: p.propsW, palette: p.paletteH }[kind];
        const total = $('.ds-side').offsetHeight;
        const move = (ev) => {
          if (kind === 'side') p.sideW = Math.max(170, Math.min(460, from + ev.clientX - startX));
          if (kind === 'props') p.propsW = Math.max(210, Math.min(520, from - ev.clientX + startX));
          if (kind === 'palette') p.paletteH = Math.max(15, Math.min(80, from + ((ev.clientY - startY) / total) * 100));
          this.applyPrefs();
        };
        s.addEventListener('pointermove', move);
        s.addEventListener('pointerup', () => { s.removeEventListener('pointermove', move); this.api.savePrefs(); this.fit(); }, { once: true });
      }));
      this.resize = new ResizeObserver(() => {
        // Views measured while the tab was hidden have no size yet.
        if (this.unmeasured && this.canvas.clientWidth) this.renderCanvas();
        if (p.zoom === 'fit') this.applyZoom();
        this.overlay();
      });
      this.resize.observe(this.canvas);
      // Text gets another width when its font arrives.
      this.fontsDone = () => { if (this.frames && !this.drag) this.renderCanvas(); };
      document.fonts.addEventListener('loadingdone', this.fontsDone);
      this.applyPrefs();
      this.renderPalette();
    }
    destroy() { this.resize.disconnect(); document.fonts.removeEventListener('loadingdone', this.fontsDone); }

    applyPrefs() {
      const p = this.prefs;
      const r = this.root;
      r.style.setProperty('--ds-side', p.sideW + 'px');
      r.style.setProperty('--ds-props', p.propsW + 'px');
      r.style.setProperty('--ds-pal', p.paletteH + '%');
      r.classList.toggle('ds-noside', !p.showSide);
      r.classList.toggle('ds-noprops', !p.showProps);
    }

    action(a, btn) {
      const p = this.prefs;
      const L = this.L;
      const save = () => { this.api.savePrefs(); this.applyPrefs(); this.renderCanvas(); };
      if (a === 'side') { p.showSide = !p.showSide; save(); }
      if (a === 'props') { p.showProps = !p.showProps; save(); }
      if (a === 'rotate') { p.landscape = !p.landscape; save(); }
      if (a === 'dark') { p.dark = !p.dark; save(); }
      if (a === 'device') menu(0, 0, DEVICES.map(d => ({ label: `${d.name}  ${d.w}×${d.h}`, checked: d.id === p.device, run: () => { p.device = d.id; save(); } })), { anchor: btn });
      if (a === 'surface') menu(0, 0, [['design', L('Tasarım', 'Design')], ['blueprint', L('Şema', 'Blueprint')], ['both', L('İkisi birlikte', 'Design + Blueprint')]].map(([id, label]) => ({ label, checked: p.surface === id, run: () => { p.surface = id; save(); } })), { anchor: btn });
      if (a === 'zin') this.zoomBy(1.15);
      if (a === 'zout') this.zoomBy(1 / 1.15);
      if (a === 'zfit') { p.zoom = 'fit'; this.api.savePrefs(); this.applyZoom(); this.overlay(); }
    }

    /* ---------- model ---------- */
    refresh() {
      const text = this.api.getText();
      this.parsed = X.parse(text);
      this.tree = this.parsed.root;
      while (this.path.length && !this.node()) this.path = this.path.slice(0, -1);
      this.renderCanvas();
      this.renderTree();
      this.renderProps();
    }
    node(path = this.path) { return this.tree ? X.nodeAt(this.tree, path) : null; }
    /** Applies new text; `path` selects the node after the change. */
    commit(text, path) {
      if (text == null) return;
      if (path) this.path = path;
      if (text !== this.api.getText()) this.api.setText(text);
      else this.refresh();
    }
    setAttrs(changes, path = this.path) { this.commit(X.setAttrs(this.api.getText(), path, changes), this.path); }
    ids() { const s = new Set(); X.walk(this.tree, n => { const i = idOf(n); if (i) s.add(i); }); return s; }

    select(path, { reveal = true } = {}) {
      const changed = !same(path, this.path);
      this.path = path;
      this.overlay();
      if (changed) this.renderProps();
      this.treeEl.querySelectorAll('.ds-sel').forEach(r => r.classList.remove('ds-sel'));
      const row = this.treeEl.querySelector(`[data-path="${JSON.stringify(path)}"]`);
      if (row) { row.classList.add('ds-sel'); if (reveal) row.scrollIntoView({ block: 'nearest' }); }
      if (this.api.onSelect) this.api.onSelect(this.node());
    }
    setHover(path) { if (JSON.stringify(path) === JSON.stringify(this.hover)) return; this.hover = path; this.overlay(); }

    /* ---------- palette ---------- */
    renderPalette() {
      const q = this.$('.ds-palette input').value.trim().toLowerCase();
      const androidx = this.api.context().androidx;
      this.$('.ds-cats').querySelectorAll('button').forEach(b => { b.classList.toggle('ds-on', !q && b.dataset.c === this.cat); b.setAttribute('aria-selected', String(!q && b.dataset.c === this.cat)); });
      const items = A.PALETTE.map((p, i) => ({ p, i })).filter(({ p }) => (q ? (p.label + p.tag).toLowerCase().includes(q) : this.cat === 'common' ? p.common : p.cat === this.cat));
      this.$('.ds-items').innerHTML = items.map(({ p, i }) => `<button type="button" data-p="${i}" title="${esc(p.tag)}${p.androidx && !androidx ? ' · ' + this.L('APK için Gradle gerekir', 'APK needs Gradle') : ''}">${tagIcon(p.tag)}<span>${esc(p.label)}</span>${p.androidx && !androidx ? '<em>X</em>' : ''}</button>`).join('') || `<p class="ds-empty">${this.L('Sonuç yok', 'No results')}</p>`;
    }
    addItem(item) {
      let target = this.node() || this.tree;
      if (!target) { this.commit('<?xml version="1.0" encoding="utf-8"?>\n<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"\n    android:layout_width="match_parent"\n    android:layout_height="match_parent"\n    android:orientation="vertical">\n\n</LinearLayout>\n', []); target = this.tree; }
      if (!A.isContainer(target.tag) && !this.path.length) { window.StudioUI.toast(this.L('Kök bileşen bir kapsayıcı değil: önce sağ tıkla > İçine al', 'The root view is not a container: right-click > Wrap in first'), 'error'); return; }
      let index = target.children.length;
      if (!A.isContainer(target.tag)) { index = target.parent.children.indexOf(target) + 1; target = target.parent; }
      this.insert(item, X.pathOf(target), index, null);
    }
    insert(item, parentPath, index, extra) {
      let text = this.api.getText();
      const parent = this.node(parentPath);
      if (A.SINGLE_CHILD.has(short(parent.tag)) && parent.children.length) {
        if (A.isContainer(parent.children[0].tag)) return this.insert(item, [...parentPath, 0], parent.children[0].children.length, null);
        window.StudioUI.toast(this.L(`${short(parent.tag)} yalnızca bir çocuk alabilir`, `${short(parent.tag)} can host only one child`), 'error');
        return;
      }
      text = X.insertChild(text, parent, index, A.blockFor(item, this.ids()));
      const path = [...parentPath, Math.min(index, parent.children.length)];
      text = X.setAttrs(text, path, { ...this.defaultsFor(parent, item), ...(extra || {}) });
      text = this.bindNamespaces(text);
      this.commit(text, path);
      this.canvas.focus({ preventScroll: true });
    }
    defaultsFor(parent, item) {
      const t = short(parent.tag);
      if (t === 'ConstraintLayout') return { 'app:layout_constraintTop_toTopOf': 'parent', 'app:layout_constraintStart_toStartOf': 'parent' };
      if (t === 'LinearLayout' && !/orientation="vertical"/.test(this.api.getText().slice(parent.start, parent.openEnd)) && item.w === 'match_parent') return { 'android:layout_width': '0dp', 'android:layout_weight': '1' };
      return {};
    }
    bindNamespaces(text) {
      const root = X.parse(text).root;
      if (/\sapp:/.test(text) && X.getAttr(root, 'xmlns:app') == null) text = X.setAttr(text, X.parse(text).root, 'xmlns:app', 'http://schemas.android.com/apk/res-auto');
      if (/\stools:/.test(text) && X.getAttr(X.parse(text).root, 'xmlns:tools') == null) text = X.setAttr(text, X.parse(text).root, 'xmlns:tools', 'http://schemas.android.com/tools');
      return text;
    }

    /* ---------- component tree ---------- */
    renderTree() {
      if (!this.tree) { this.treeEl.innerHTML = `<p class="ds-empty">${this.L('XML okunamadı', 'Cannot read the XML')}</p>`; return; }
      const lint = this.api.context().lint || [];
      const html = [];
      const walk = (n, path) => {
        const key = JSON.stringify(path);
        const own = (d) => d.start >= n.start && d.start < n.openEnd;
        const issue = lint.find(d => own(d) && d.severity === 'error') || lint.find(own);
        const shut = this.collapsed.has(key);
        const text = X.getAttr(n, 'android:text') || X.getAttr(n, 'android:hint') || '';
        html.push(`<div class="ds-row${same(path, this.path) ? ' ds-sel' : ''}" role="treeitem" data-path="${esc(key)}" style="--d:${path.length}">
          <span class="ds-tw">${n.children.length ? icon(shut ? 'chevron' : 'down', 11) : ''}</span>${tagIcon(n.tag)}<span class="ds-name">${esc(idOf(n) || short(n.tag))}</span><small>${esc(text ? `"${this.api.context().res.string(text)}"` : idOf(n) ? short(n.tag) : '')}</small>${issue ? `<i class="ds-issue ds-${issue.severity}" title="${esc(issue.message)}">!</i>` : ''}</div>`);
        if (!shut) n.children.forEach((c, i) => walk(c, [...path, i]));
      };
      walk(this.tree, []);
      this.treeEl.innerHTML = html.join('');
    }

    /* ---------- surface ---------- */
    toView(n, path) {
      const layoutOf = (name) => { const c = this.api.context(); return c.layout ? c.layout(name) : null; };
      let src = n;
      if (n.tag === 'include') {
        const inc = layoutOf((X.getAttr(n, 'layout') || '').replace('@layout/', ''));
        if (inc) { const plain = X.toPlain(inc, layoutOf); Object.assign(plain.attrs, Object.fromEntries(n.attrs.filter(a => a.name.startsWith('android:')).map(a => [a.name, a.value]))); return this.keyPlain(plain, JSON.stringify(path)); }
      }
      return { key: JSON.stringify(path), tag: src.tag, attrs: X.attrsObject(src), children: src.children.filter(c => c.tag !== 'requestFocus').map(c => this.toView(c, [...path, src.children.indexOf(c)])) };
    }
    keyPlain(p, key) { let i = 0; const walk = (x, top) => ({ key: top ? key : `${key}#${i++}`, tag: x.tag, attrs: x.attrs, children: x.children.map(c => walk(c, false)) }); return walk(p, true); }

    renderCanvas() {
      const p = this.prefs;
      const L = this.L;
      const d = DEVICES.find(x => x.id === p.device) || DEVICES[0];
      this.$('.ds-devname').textContent = d.name;
      this.$('.ds-surfname').textContent = { design: L('Tasarım', 'Design'), blueprint: L('Şema', 'Blueprint'), both: L('İkisi', 'Both') }[p.surface];
      this.root.querySelector('[data-a=dark]').classList.toggle('st-on', p.dark);
      const w = p.landscape ? d.h : d.w;
      const h = p.landscape ? d.w : d.h;
      this.size = { w, h };
      const kinds = p.surface === 'both' ? ['design', 'blueprint'] : [p.surface];
      this.surfaces.innerHTML = '';
      this.frames = [];
      if (!this.tree) { this.surfaces.innerHTML = `<p class="ds-empty">${L('Önizleme için XML hatalarını düzelt', 'Fix the XML errors to see the preview')}</p>`; return; }
      const ctx = this.api.context();
      for (const kind of kinds) {
        const frame = el(`<div class="ds-frame ds-${kind}"><div class="ds-screen dev${p.dark ? ' dev-dark' : ''}" style="width:${w}px;height:${h}px">
          <div class="dev-status" style="background:${ctx.res.theme.primaryDark}"><span>9:30</span></div>
          ${ctx.res.theme.actionBar ? `<div class="dev-bar" style="background:${ctx.res.theme.primary}">${esc(this.api.title())}</div>` : ''}
          <div class="dev-content" style="--accent-a:${ctx.res.theme.accent}"></div><div class="dev-nav"><i></i></div></div><div class="ds-over"></div></div>`);
        this.surfaces.appendChild(frame);
        const r = new Renderer({ res: ctx.res, design: true, dark: p.dark, L });
        frame.querySelector('.dev-content').appendChild(r.render(this.toView(this.tree, [])));
        this.frames.push({ frame, renderer: r, screen: frame.querySelector('.ds-screen'), over: frame.querySelector('.ds-over') });
      }
      this.applyZoom();
      this.unmeasured = !this.canvas.clientWidth;
      for (const f of this.frames) f.renderer.solve(f.frame.querySelector('.av-root'));
      this.overlay();
    }
    fit() { if (this.prefs.zoom === 'fit') this.applyZoom(); this.overlay(); }
    applyZoom() {
      if (!this.frames || !this.size) return;
      const n = this.frames.length;
      const cw = this.canvas.clientWidth - 48 - (n - 1) * 32;
      const ch = this.canvas.clientHeight - 48;
      this.scale = this.prefs.zoom === 'fit' ? Math.max(0.15, Math.min(1.5, cw / n / this.size.w, ch / this.size.h)) : this.prefs.zoom;
      for (const f of this.frames) {
        f.frame.style.width = this.size.w * this.scale + 'px';
        f.frame.style.height = this.size.h * this.scale + 'px';
        f.screen.style.transform = `scale(${this.scale})`;
      }
      this.$('.ds-zoom').textContent = Math.round(this.scale * 100) + '%';
    }
    zoomBy(k) { this.prefs.zoom = Math.max(0.15, Math.min(3, this.scale * k)); this.api.savePrefs(); this.applyZoom(); this.overlay(); }

    elOf(path, frame = this.frames[0]) { const e = frame && frame.renderer.nodes.get(JSON.stringify(path)); return e ? e.el : null; }
    /** Rectangle in dp relative to the device frame. */
    rect(path, frame = this.frames[0]) {
      const e = this.elOf(path, frame);
      if (!e) return null;
      const a = e.getBoundingClientRect();
      const b = frame.frame.getBoundingClientRect();
      const s = this.scale || 1;
      return { x: (a.left - b.left) / s, y: (a.top - b.top) / s, w: a.width / s, h: a.height / s };
    }
    overlay() {
      if (!this.frames || !this.frames.length) return;
      const s = this.scale;
      const box = (r, cls, inner = '') => (r ? `<div class="${cls}" style="left:${r.x * s}px;top:${r.y * s}px;width:${r.w * s}px;height:${r.h * s}px">${inner}</div>` : '');
      const n = this.node();
      for (const f of this.frames) {
        let html = '';
        if (f.frame.classList.contains('ds-blueprint') || this.drag) X.walk(this.tree, c => { const pth = X.pathOf(c); html += box(this.rect(pth, f), 'ds-out'); });
        if (this.hover && !same(this.hover, this.path)) { const h = this.node(this.hover); html += box(this.rect(this.hover, f), 'ds-hov', h ? `<em>${esc(idOf(h) || short(h.tag))}</em>` : ''); }
        const r = this.rect(this.path, f);
        if (n && r) {
          const inC = n.parent && short(n.parent.tag) === 'ConstraintLayout';
          const handles = this.path.length ? '<b class="ds-h ds-he" data-h="e"></b><b class="ds-h ds-hs" data-h="s"></b><b class="ds-h ds-hse" data-h="se"></b>' + (inC ? ['Top', 'Bottom', 'Start', 'End'].map(k => `<b class="ds-anchor ds-a${k}${n.attrs.some(a => a.name.startsWith(`app:layout_constraint${k}_`)) ? ' ds-set' : ''}" data-anchor="${k}"></b>`).join('') : '') : '';
          if (inC) html += this.constraintLines(n, f, s);
          html += box(r, 'ds-selbox', `<em>${esc(short(n.tag))} · ${Math.round(r.w)}×${Math.round(r.h)}</em>${handles}`);
        }
        f.over.innerHTML = html;
      }
      this.contextBar(n);
    }
    constraintLines(n, f, s) {
      const r = this.rect(this.path, f);
      const parentPath = this.path.slice(0, -1);
      const pr = this.rect(parentPath, f);
      let html = '';
      for (const a of n.attrs) {
        const m = /^app:layout_constraint(Top|Bottom|Start|End|Left|Right)_to(Top|Bottom|Start|End|Left|Right)Of$/.exec(a.name);
        if (!m) continue;
        const norm = (x) => ({ Left: 'Start', Right: 'End' }[x] || x);
        const from = norm(m[1]);
        const to = norm(m[2]);
        let t = pr;
        if (a.value !== 'parent') { const i = n.parent.children.findIndex(c => idOf(c) === a.value.replace(/^@\+?id\//, '')); if (i < 0) continue; t = this.rect([...parentPath, i], f); }
        if (!t) continue;
        const vert = from === 'Top' || from === 'Bottom';
        const pos = (q, side) => (side === 'Top' ? q.y : side === 'Bottom' ? q.y + q.h : side === 'Start' ? q.x : q.x + q.w);
        const p1 = pos(r, from);
        const p2 = pos(t, to);
        const mid = vert ? r.x + r.w / 2 : r.y + r.h / 2;
        const lo = Math.min(p1, p2) * s;
        const len = Math.abs(p1 - p2) * s;
        html += vert ? `<i class="ds-cl ds-clv" style="left:${mid * s}px;top:${lo}px;height:${len}px"></i>` : `<i class="ds-cl ds-clh" style="top:${mid * s}px;left:${lo}px;width:${len}px"></i>`;
      }
      return html;
    }

    /** Quick actions that depend on the selected view, like the Android Studio layout toolbar. */
    contextBar(n) {
      const host = this.$('.ds-ctxbar');
      const L = this.L;
      const key = n ? n.tag + (n.parent ? n.parent.tag : '') + (X.getAttr(n, 'android:orientation') || '') : '';
      if (host.dataset.key === key) return;
      host.dataset.key = key;
      host.innerHTML = '';
      if (!n) return;
      const add = (label, title, run) => { const b = el(`<button type="button" class="st-tb" title="${esc(title)}">${label}</button>`); b.addEventListener('click', run); host.appendChild(b); };
      const t = short(n.tag);
      const pt = n.parent && n.parent.tag !== '#doc' ? short(n.parent.tag) : '';
      if (t === 'LinearLayout') {
        const v = X.getAttr(n, 'android:orientation') === 'vertical';
        add(v ? '↕' : '↔', L('Yönü değiştir', 'Change orientation'), () => this.setAttrs({ 'android:orientation': v ? 'horizontal' : 'vertical' }));
        add('⚖', L('Ağırlıkları eşit dağıt', 'Distribute weights evenly'), () => {
          let text = this.api.getText();
          const vertical = X.getAttr(this.node(), 'android:orientation') === 'vertical';
          this.node().children.forEach((_, i) => { text = X.setAttrs(text, [...this.path, i], { [vertical ? 'android:layout_height' : 'android:layout_width']: '0dp', 'android:layout_weight': '1' }); });
          this.commit(text, this.path);
        });
      }
      if (pt === 'ConstraintLayout') {
        add('⇔', L('Yatay ortala', 'Center horizontally'), () => this.setAttrs({ 'app:layout_constraintStart_toStartOf': 'parent', 'app:layout_constraintEnd_toEndOf': 'parent', 'android:layout_marginStart': null, 'android:layout_marginEnd': null }));
        add('⇕', L('Dikey ortala', 'Center vertically'), () => this.setAttrs({ 'app:layout_constraintTop_toTopOf': 'parent', 'app:layout_constraintBottom_toBottomOf': 'parent', 'android:layout_marginTop': null, 'android:layout_marginBottom': null }));
        add('⌫', L('Kısıtları temizle', 'Clear constraints'), () => this.setAttrs(Object.fromEntries(this.node().attrs.filter(a => a.name.startsWith('app:layout_constraint')).map(a => [a.name, null]))));
      }
      if (t === 'ConstraintLayout') add('✦', L('Kısıtları tahmin et', 'Infer constraints'), () => this.inferConstraints());
    }
    inferConstraints() {
      let text = this.api.getText();
      const n = this.node();
      const pr = this.rect(this.path);
      n.children.forEach((c, i) => {
        const r = this.rect([...this.path, i]);
        const has = (re) => c.attrs.some(a => re.test(a.name));
        const ch = {};
        if (!has(/constraint(Start|End|Left|Right)_/)) {
          const centered = Math.abs(r.x + r.w / 2 - pr.x - pr.w / 2) < 12;
          ch['app:layout_constraintStart_toStartOf'] = 'parent';
          if (centered) ch['app:layout_constraintEnd_toEndOf'] = 'parent'; else if (r.x - pr.x > 1) ch['android:layout_marginStart'] = Math.round(r.x - pr.x) + 'dp';
        }
        if (!has(/constraint(Top|Bottom|Baseline)_/)) {
          const above = n.children.map((o, k) => ({ o, k, r: this.rect([...this.path, k]) })).filter(o => o.k !== i && idOf(o.o) && o.r.y + o.r.h <= r.y + 1).sort((a, b) => b.r.y + b.r.h - a.r.y - a.r.h)[0];
          const before = !above && i > 0 && idOf(n.children[i - 1]) ? n.children[i - 1] : null;
          if (above) { ch['app:layout_constraintTop_toBottomOf'] = '@id/' + idOf(above.o); ch['android:layout_marginTop'] = Math.max(0, Math.round(r.y - above.r.y - above.r.h)) + 'dp'; } else if (before) { ch['app:layout_constraintTop_toBottomOf'] = '@id/' + idOf(before); ch['android:layout_marginTop'] = '16dp'; } else { ch['app:layout_constraintTop_toTopOf'] = 'parent'; if (r.y - pr.y > 1) ch['android:layout_marginTop'] = Math.round(r.y - pr.y) + 'dp'; }
        }
        text = X.setAttrs(text, [...this.path, i], ch);
      });
      this.commit(this.bindNamespaces(text), this.path);
    }

    /* ---------- pointer interaction ---------- */
    viewAt(e) {
      const hits = document.elementsFromPoint(e.clientX, e.clientY).map(x => x.closest && x.closest('.av[data-key]')).filter(Boolean);
      if (!hits.length || !this.canvas.contains(hits[0])) return null;
      const key = hits[0].dataset.key.split('#')[0];
      try { return JSON.parse(key); } catch (_) { return null; }
    }
    canvasDown(e) {
      if (e.button) return;
      this.canvas.focus({ preventScroll: true });
      const anchor = e.target.closest('[data-anchor]');
      if (anchor) { this.dragAnchor(e, anchor.dataset.anchor); return; }
      const handle = e.target.closest('[data-h]');
      if (handle) { this.dragSize(e, handle.dataset.h); return; }
      const v = this.viewAt(e);
      if (!v) return;
      e.preventDefault();
      this.select(v);
      if (v.length) this.startDrag(e, { path: v });
    }

    /** Drag of a palette item or an existing view. A press without movement stays a click. */
    startDrag(e, src) {
      const sx = e.clientX;
      const sy = e.clientY;
      let ghost = null;
      let target = null;
      const grab = src.path && this.elOf(src.path) && this.canvas.contains(e.target) ? (() => { const f = this.frameAt(e); const r = this.rect(src.path, f); const p = this.toDp(e, f); return { x: p.x - r.x, y: p.y - r.y }; })() : null;
      const move = (ev) => {
        if (!ghost) {
          if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
          const label = src.item ? src.item.label : idOf(this.node(src.path)) || short(this.node(src.path).tag);
          ghost = el(`<div class="ds-ghost">${esc(label)}</div>`);
          document.body.appendChild(ghost);
          this.drag = src;
          document.body.classList.add('ds-dragging');
          this.overlay();
        }
        ghost.style.transform = `translate(${ev.clientX + 12}px,${ev.clientY + 10}px)`;
        target = this.dropTarget(ev, src, grab);
        this.showDrop(target);
        ghost.classList.toggle('ds-bad', !target);
      };
      const end = (ev, cancel) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('keydown', key, true);
        if (ghost) ghost.remove();
        document.body.classList.remove('ds-dragging');
        const dragged = Boolean(this.drag);
        this.drag = null;
        this.showDrop(null);
        this.overlay();
        if (cancel) return;
        if (!dragged) { if (src.item && ev.type === 'pointerup') this.addItem(src.item); return; }
        if (target) this.drop(src, target);
      };
      const up = (ev) => end(ev, false);
      const key = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); end(ev, true); } };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('keydown', key, true);
    }
    frameAt(e) { return this.frames.find(f => { const r = f.frame.getBoundingClientRect(); return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom; }) || this.frames[0]; }
    toDp(e, f) { const r = f.frame.getBoundingClientRect(); return { x: (e.clientX - r.left) / this.scale, y: (e.clientY - r.top) / this.scale }; }

    dropTarget(e, src, grab) {
      const over = document.elementFromPoint(e.clientX, e.clientY);
      if (!over || !this.tree) return null;
      const inside = (path) => src.path && src.path.length <= path.length && src.path.every((v, i) => path[i] === v);
      const row = over.closest('.ds-row');
      if (row && this.treeEl.contains(row)) {
        const path = JSON.parse(row.dataset.path);
        if (inside(path)) return null;
        const r = row.getBoundingClientRect();
        const k = (e.clientY - r.top) / r.height;
        const n = this.node(path);
        if (A.isContainer(n.tag) && (k > 0.25 && k < 0.75 || !path.length)) return { parent: path, index: n.children.length, row, into: true };
        if (!path.length) return null;
        const i = path[path.length - 1] + (k >= 0.5 ? 1 : 0);
        return { parent: path.slice(0, -1), index: i, row, after: k >= 0.5 };
      }
      if (!over.closest('.ds-frame') || !this.canvas.contains(over)) return null;
      const f = this.frameAt(e);
      let path = this.viewAt(e) || [];
      while (inside(path) && path.length) path = path.slice(0, -1);
      while (path.length && !A.isContainer(this.node(path).tag)) path = path.slice(0, -1);
      let node = this.node(path);
      if (!A.isContainer(node.tag)) return null;
      const p = this.toDp(e, f);
      // Near the edge of a nested container: drop next to it instead of into it.
      if (path.length) {
        const r = this.rect(path, f);
        const edge = Math.min(10, r.h / 4, r.w / 4);
        if (p.y < r.y + edge || p.y > r.y + r.h - edge || p.x < r.x + edge || p.x > r.x + r.w - edge) {
          const up = this.node(path.slice(0, -1));
          if (['LinearLayout', 'RadioGroup'].includes(short(up.tag))) { path = path.slice(0, -1); node = up; }
        }
      }
      const t = short(node.tag);
      if (A.SINGLE_CHILD.has(t) && node.children.length && !(src.path && same(src.path.slice(0, -1), path))) {
        if (!A.isContainer(node.children[0].tag) || inside([...path, 0])) return null;
        path = [...path, 0];
        node = node.children[0];
      }
      const res = { parent: path, index: node.children.length, frame: f };
      const box = this.rect(path, f);
      const kids = node.children.map((_, i) => ({ i, r: this.rect([...path, i], f) })).filter(k => k.r && k.r.w + k.r.h > 0);
      const kind = short(node.tag);
      if (['LinearLayout', 'RadioGroup', 'TableRow', 'TableLayout', 'GridLayout'].includes(kind)) {
        const vertical = kind === 'TableLayout' || (kind !== 'TableRow' && kind !== 'GridLayout' && (X.getAttr(node, 'android:orientation') || (kind === 'RadioGroup' ? 'vertical' : 'horizontal')) === 'vertical');
        const before = kids.find(k => (kind === 'GridLayout' ? p.y < k.r.y + k.r.h && p.x < k.r.x + k.r.w / 2 : vertical ? p.y < k.r.y + k.r.h / 2 : p.x < k.r.x + k.r.w / 2));
        res.index = before ? before.i : node.children.length;
        const last = kids[kids.length - 1];
        if (vertical) { const y = before ? before.r.y : last ? last.r.y + last.r.h : box.y + 4; res.line = { x: box.x, y, w: box.w, h: 0 }; } else { const x = before ? before.r.x : last ? last.r.x + last.r.w : box.x + 4; const q = before || last; res.line = { x, y: q ? q.r.y : box.y, w: 0, h: q ? q.r.h : box.h }; }
        return res;
      }
      const w = src.path ? this.rect(src.path, f).w : 90;
      const h = src.path ? this.rect(src.path, f).h : 40;
      const snap = (v) => Math.max(0, Math.round(v / 4) * 4);
      let x = snap(p.x - box.x - (grab ? grab.x : w / 2));
      let y = snap(p.y - box.y - (grab ? grab.y : h / 2));
      const cx = Math.abs(x + w / 2 - box.w / 2) < 8;
      const cy = Math.abs(y + h / 2 - box.h / 2) < 8;
      if (cx) x = (box.w - w) / 2;
      if (cy) y = (box.h - h) / 2;
      res.box = { x: box.x + x, y: box.y + y, w, h };
      res.guides = { cx: cx && { x: box.x + box.w / 2, y: box.y, w: 0, h: box.h }, cy: cy && { x: box.x, y: box.y + box.h / 2, w: box.w, h: 0 } };
      const M = 'android:layout_margin';
      const clear = { [M + 'Start']: null, [M + 'Top']: null, [M + 'End']: null, [M + 'Bottom']: null, [M + 'Left']: null, [M + 'Right']: null };
      if (kind === 'RelativeLayout') {
        const rules = {};
        const prev = src.path && this.node(src.path);
        if (prev) for (const a of prev.attrs) if (/^android:layout_(align|center|above|below|to)/.test(a.name)) rules[a.name] = null;
        res.attrs = { ...clear, ...rules, ...(cx ? { 'android:layout_centerHorizontal': 'true' } : { 'android:layout_alignParentStart': 'true', [M + 'Start']: x ? x + 'dp' : null }), ...(cy ? { 'android:layout_centerVertical': 'true' } : { 'android:layout_alignParentTop': 'true', [M + 'Top']: y ? y + 'dp' : null }) };
      } else if (kind === 'ConstraintLayout') {
        const rules = {};
        const prev = src.path && this.node(src.path);
        if (prev) for (const a of prev.attrs) if (/^app:layout_constraint(Top|Bottom|Start|End|Left|Right|Baseline)_to/.test(a.name)) rules[a.name] = null;
        res.attrs = { ...clear, ...rules, 'app:layout_constraintStart_toStartOf': 'parent', 'app:layout_constraintTop_toTopOf': 'parent', ...(cx ? { 'app:layout_constraintEnd_toEndOf': 'parent' } : { [M + 'Start']: x ? x + 'dp' : null }), ...(cy ? { 'app:layout_constraintBottom_toBottomOf': 'parent' } : { [M + 'Top']: y ? y + 'dp' : null }) };
      } else {
        const gx = p.x < box.x + box.w / 3 ? 'start' : p.x > box.x + (box.w * 2) / 3 ? 'end' : 'center_horizontal';
        const gy = p.y < box.y + box.h / 3 ? 'top' : p.y > box.y + (box.h * 2) / 3 ? 'bottom' : 'center_vertical';
        const g = gx === 'center_horizontal' && gy === 'center_vertical' ? 'center' : `${gy}|${gx}`;
        if (!A.SINGLE_CHILD.has(kind)) res.attrs = { 'android:layout_gravity': g === 'top|start' ? null : g };
        res.box = { x: gx === 'start' ? box.x : gx === 'end' ? box.x + box.w - w : box.x + (box.w - w) / 2, y: gy === 'top' ? box.y : gy === 'bottom' ? box.y + box.h - h : box.y + (box.h - h) / 2, w, h };
      }
      return res;
    }
    showDrop(t) {
      this.root.querySelectorAll('.ds-drop,.ds-dropin').forEach(x => x.remove());
      this.treeEl.querySelectorAll('.ds-dinto,.ds-dafter,.ds-dbefore').forEach(r => r.classList.remove('ds-dinto', 'ds-dafter', 'ds-dbefore'));
      if (!t) return;
      if (t.row) { t.row.classList.add(t.into ? 'ds-dinto' : t.after ? 'ds-dafter' : 'ds-dbefore'); return; }
      const s = this.scale;
      const put = (r, cls) => { if (r) t.frame.over.insertAdjacentHTML('beforeend', `<div class="${cls}" style="left:${r.x * s}px;top:${r.y * s}px;width:${r.w * s}px;height:${r.h * s}px"></div>`); };
      put(this.rect(t.parent, t.frame), 'ds-dropin');
      put(t.line, 'ds-drop ds-dline');
      put(t.box, 'ds-drop ds-dbox');
      if (t.guides) { put(t.guides.cx, 'ds-drop ds-dguide'); put(t.guides.cy, 'ds-drop ds-dguide'); }
    }
    drop(src, t) {
      if (src.item) { this.insert(src.item, t.parent, t.index, t.attrs); return; }
      let text = this.api.getText();
      let path = src.path;
      const sameParent = same(src.path.slice(0, -1), t.parent);
      const parentTag = short(this.node(t.parent).tag);
      const free = Boolean(t.attrs);
      if (!(sameParent && free)) {
        const moved = X.moveNode(text, src.path, t.parent, t.index);
        if (!moved) return;
        text = moved.text;
        path = moved.path;
      }
      if (!sameParent) {
        // Rules of the previous parent have no meaning in the new one.
        const n = X.nodeAt(X.parse(text).root, path);
        const drop = {};
        for (const a of n.attrs) {
          const d = A.ATTRS[a.name];
          if (d && d.parents && !d.parents.includes(parentTag)) drop[a.name] = null;
          if ((a.name === 'android:layout_width' || a.name === 'android:layout_height') && /^0(dp|dip|px)$/.test(a.value) && parentTag !== 'ConstraintLayout') drop[a.name] = 'wrap_content';
        }
        text = X.setAttrs(text, path, drop);
      }
      if (t.attrs) text = X.setAttrs(text, path, t.attrs);
      this.commit(this.bindNamespaces(text), path);
    }

    dragSize(e, dir) {
      e.preventDefault();
      const f = this.frameAt(e);
      const r = this.rect(this.path, f);
      const pr = this.rect(this.path.slice(0, -1), f);
      const start = this.toDp(e, f);
      const elv = this.elOf(this.path, f);
      let ch = {};
      const badge = el('<div class="ds-ghost"></div>');
      document.body.appendChild(badge);
      const move = (ev) => {
        const p = this.toDp(ev, f);
        const calc = (from, delta, limit) => { const v = Math.max(1, from + delta); return Math.abs(limit - v) < 7 ? 'match_parent' : Math.max(4, Math.round(v / 4) * 4) + 'dp'; };
        ch = {};
        if (dir.includes('e')) { ch['android:layout_width'] = calc(r.w, p.x - start.x, pr.x + pr.w - r.x); elv.style.width = ch['android:layout_width'] === 'match_parent' ? pr.x + pr.w - r.x + 'px' : ch['android:layout_width'].replace('dp', 'px'); }
        if (dir.includes('s')) { ch['android:layout_height'] = calc(r.h, p.y - start.y, pr.y + pr.h - r.y); elv.style.height = ch['android:layout_height'] === 'match_parent' ? pr.y + pr.h - r.y + 'px' : ch['android:layout_height'].replace('dp', 'px'); }
        elv.style.flex = 'none';
        badge.textContent = Object.values(ch).join(' × ');
        badge.style.transform = `translate(${ev.clientX + 12}px,${ev.clientY + 10}px)`;
        this.overlay();
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        badge.remove();
        if (Object.keys(ch).length) this.setAttrs(ch);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up, { once: true });
    }

    /** Drag from a ConstraintLayout anchor to another view's edge or to the parent. */
    dragAnchor(e, side) {
      e.preventDefault();
      e.stopPropagation();
      const f = this.frameAt(e);
      const parentPath = this.path.slice(0, -1);
      const parent = this.node(parentPath);
      const r = this.rect(this.path, f);
      const pr = this.rect(parentPath, f);
      const vert = side === 'Top' || side === 'Bottom';
      const from = { x: side === 'Start' ? r.x : side === 'End' ? r.x + r.w : r.x + r.w / 2, y: side === 'Top' ? r.y : side === 'Bottom' ? r.y + r.h : r.y + r.h / 2 };
      let hit = null;
      let moved = false;
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      line.setAttribute('class', 'ds-wire');
      f.over.appendChild(line);
      const move = (ev) => {
        moved = true;
        const p = this.toDp(ev, f);
        hit = null;
        parent.children.forEach((c, i) => {
          if (i === this.path[this.path.length - 1] || !idOf(c)) return;
          const q = this.rect([...parentPath, i], f);
          if (p.x >= q.x - 6 && p.x <= q.x + q.w + 6 && p.y >= q.y - 6 && p.y <= q.y + q.h + 6) {
            const to = vert ? (p.y < q.y + q.h / 2 ? 'Top' : 'Bottom') : p.x < q.x + q.w / 2 ? 'Start' : 'End';
            hit = { value: '@id/' + idOf(c), to, r: q };
          }
        });
        if (!hit) hit = { value: 'parent', to: side, r: pr };
        const s = this.scale;
        const tx = vert ? p.x : hit.to === 'Start' ? hit.r.x : hit.r.x + hit.r.w;
        const ty = vert ? (hit.to === 'Top' ? hit.r.y : hit.r.y + hit.r.h) : p.y;
        line.innerHTML = `<line x1="${from.x * s}" y1="${from.y * s}" x2="${tx * s}" y2="${ty * s}"/><rect x="${hit.r.x * s}" y="${hit.r.y * s}" width="${hit.r.w * s}" height="${hit.r.h * s}"/>`;
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        line.remove();
        const ch = {};
        for (const a of this.node().attrs) if (a.name.startsWith(`app:layout_constraint${side}_to`)) ch[a.name] = null;
        if (moved && hit) ch[`app:layout_constraint${side}_to${hit.to}Of`] = hit.value;
        else if (!Object.keys(ch).length) return;
        this.commit(this.bindNamespaces(X.setAttrs(this.api.getText(), this.path, ch)), this.path);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up, { once: true });
    }

    editText(path) {
      const n = this.node(path);
      if (!n) return;
      const t = short(n.tag);
      const attr = EDIT_TAGS.has(t) ? 'android:hint' : 'android:text';
      if (!A.attrsFor(n.tag).includes(attr)) return;
      const e = this.elOf(path);
      const r = e.getBoundingClientRect();
      const raw = X.getAttr(n, attr) || '';
      const shown = this.api.context().res.string(raw);
      const inp = el(`<input class="ds-inline" type="text" value="${esc(shown.replace(/\n/g, '\\n'))}" spellcheck="false">`);
      Object.assign(inp.style, { left: r.left + 'px', top: r.top + r.height / 2 - 17 + 'px', width: Math.max(140, r.width) + 'px' });
      document.body.appendChild(inp);
      inp.focus();
      inp.select();
      let done = false;
      const finish = (save) => {
        if (done) return;
        done = true;
        const v = inp.value.replace(/\\n/g, '\n');
        inp.remove();
        if (!save || v === shown) return;
        const m = /^@string\/([\w.]+)$/.exec(raw);
        if (m) this.api.setString(m[1], v);
        else this.setAttrs({ [attr]: v }, path);
        this.canvas.focus({ preventScroll: true });
      };
      inp.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') finish(true); if (ev.key === 'Escape') finish(false); });
      inp.addEventListener('blur', () => finish(true));
    }

    /* ---------- commands ---------- */
    remove() { if (!this.path.length) return; const p = this.path; this.commit(X.removeNode(this.api.getText(), this.node()), p.slice(0, -1)); }
    copy() { const n = this.node(); if (n) { LayoutEditor.clip = this.api.getText().slice(n.start, n.end); if (navigator.clipboard) navigator.clipboard.writeText(LayoutEditor.clip).catch(() => {}); } }
    paste(block = LayoutEditor.clip) {
      if (!block || !this.tree) return;
      const used = this.ids();
      const map = new Map();
      block = block.replace(/"@\+id\/(\w+)"/g, (_, id) => { let v = id; const base = id.replace(/\d+$/, ''); for (let i = 2; used.has(v); i++) v = base + i; used.add(v); map.set(id, v); return `"@+id/${v}"`; });
      block = block.replace(/"@id\/(\w+)"/g, (a, id) => (map.has(id) ? `"@id/${map.get(id)}"` : a));
      let parent = this.node();
      let index = parent.children.length;
      if (!A.isContainer(parent.tag) && !this.path.length) return;
      if (!A.isContainer(parent.tag)) { index = parent.parent.children.indexOf(parent) + 1; parent = parent.parent; }
      this.commit(this.bindNamespaces(X.insertChild(this.api.getText(), parent, index, block)), [...X.pathOf(parent), index]);
    }
    duplicate() {
      if (!this.path.length) return;
      const n = this.node();
      const keep = LayoutEditor.clip;
      const block = this.api.getText().slice(n.start, n.end);
      const parentPath = this.path.slice(0, -1);
      const at = this.path[this.path.length - 1] + 1;
      const used = this.ids();
      const out = block.replace(/"@\+id\/(\w+)"/g, (_, id) => { let v = id; const base = id.replace(/\d+$/, ''); for (let i = 2; used.has(v); i++) v = base + i; used.add(v); return `"@+id/${v}"`; });
      this.commit(X.insertChild(this.api.getText(), n.parent, at, out), [...parentPath, at]);
      LayoutEditor.clip = keep;
    }
    shift(d) {
      if (!this.path.length) return;
      const i = this.path[this.path.length - 1];
      const parentPath = this.path.slice(0, -1);
      const count = this.node(parentPath).children.length;
      if (i + d < 0 || i + d >= count) return;
      const m = X.moveNode(this.api.getText(), this.path, parentPath, d > 0 ? i + 2 : i - 1);
      if (m) this.commit(m.text, m.path);
    }
    wrap(tag, extra = {}) {
      const n = this.node();
      if (!n) return;
      const text = this.api.getText();
      const ns = n.attrs.filter(a => a.name.startsWith('xmlns:'));
      const moveUp = this.path.length ? n.attrs.filter(a => /^(android|app):layout_/.test(a.name) && !/layout_(width|height)$/.test(a.name)) : [];
      let inner = text.slice(n.start, n.end);
      for (const a of [...ns, ...moveUp]) inner = X.setAttr(inner, X.parse(inner).root, a.name, null);
      const attrs = { ...Object.fromEntries(ns.map(a => [a.name, a.value])), 'android:layout_width': X.getAttr(n, 'android:layout_width') || 'match_parent', 'android:layout_height': X.getAttr(n, 'android:layout_height') || 'wrap_content', ...extra, ...Object.fromEntries(moveUp.map(a => [a.name, a.value])) };
      if (this.path.length && A.short(tag).endsWith('ScrollView')) attrs['android:layout_height'] = attrs['android:layout_height'] === 'wrap_content' ? 'wrap_content' : attrs['android:layout_height'];
      const block = `<${tag}\n${Object.entries(attrs).map(([k, v]) => `    ${k}="${X.escapeXml(v)}"`).join('\n')}>\n\n</${tag}>`;
      const shell = X.parse(block).root;
      const wrapped = X.insertChild(block, shell, 0, inner);
      const pad = X.indentOf(text, n.start);
      this.commit(text.slice(0, n.start) + wrapped.split('\n').map((l, i) => (i && l.trim() ? pad + l : l)).join('\n') + text.slice(n.end), this.path);
    }
    unwrap() {
      const n = this.node();
      if (!n || !this.path.length || !n.children.length) return;
      let text = this.api.getText();
      const blocks = n.children.map(c => text.slice(c.start, c.end));
      const at = this.path[this.path.length - 1];
      const parentPath = this.path.slice(0, -1);
      text = X.removeNode(text, n);
      blocks.forEach((b, i) => { text = X.insertChild(text, X.nodeAt(X.parse(text).root, parentPath), at + i, b); });
      this.commit(text, [...parentPath, at]);
    }
    convert(tag) {
      const n = this.node();
      let text = X.setTag(this.api.getText(), n, tag);
      const now = X.nodeAt(X.parse(text).root, this.path);
      const drop = {};
      for (const a of now.attrs) { const d = A.ATTRS[a.name]; if (d && d.for && !d.for.includes(short(tag))) drop[a.name] = null; }
      if (tag === 'LinearLayout' && X.getAttr(now, 'android:orientation') == null) drop['android:orientation'] = 'vertical';
      text = X.setAttrs(text, this.path, drop);
      this.commit(text, this.path);
    }

    contextMenu(x, y) {
      const n = this.node();
      if (!n) return;
      const L = this.L;
      const root = !this.path.length;
      const t = short(n.tag);
      const container = A.isContainer(n.tag);
      const size = (attr, label) => ({ label, items: ['match_parent', 'wrap_content', '0dp'].map(v => ({ label: v, checked: X.getAttr(n, attr) === v, run: () => this.setAttrs({ [attr]: v }) })) });
      const onClick = X.getAttr(n, 'android:onClick');
      const androidx = this.api.context().androidx;
      menu(x, y, [
        { label: L('Kes', 'Cut'), key: 'Ctrl+X', disabled: root, run: () => { this.copy(); this.remove(); } },
        { label: L('Kopyala', 'Copy'), key: 'Ctrl+C', run: () => this.copy() },
        { label: L('Yapıştır', 'Paste'), key: 'Ctrl+V', disabled: !LayoutEditor.clip, run: () => this.paste() },
        { label: L('Çoğalt', 'Duplicate'), key: 'Ctrl+D', disabled: root, run: () => this.duplicate() },
        { label: L('Sil', 'Delete'), key: 'Del', disabled: root, danger: true, run: () => this.remove() }, '-',
        size('android:layout_width', L('Genişlik', 'Layout width')), size('android:layout_height', L('Yükseklik', 'Layout height')),
        { label: L('Yazıyı düzenle', 'Edit text'), disabled: !A.attrsFor(n.tag).includes('android:text'), run: () => this.editText(this.path) },
        !container && (onClick ? { label: L('Metoda git: ', 'Go to method: ') + onClick, run: () => this.api.goToMethod(onClick) } : { label: L('onClick metodu oluştur…', 'Create onClick handler…'), run: () => this.makeHandler() }), '-',
        { label: L('İçine al', 'Wrap in'), items: [
          ['LinearLayout', L('LinearLayout (dikey)', 'LinearLayout (vertical)'), { 'android:orientation': 'vertical' }], ['LinearLayout', L('LinearLayout (yatay)', 'LinearLayout (horizontal)'), { 'android:orientation': 'horizontal' }],
          ['FrameLayout', 'FrameLayout'], ['RelativeLayout', 'RelativeLayout'], ['ScrollView', 'ScrollView'], ['HorizontalScrollView', 'HorizontalScrollView'], ...(androidx ? [[A.CL, 'ConstraintLayout'], ['androidx.cardview.widget.CardView', 'CardView']] : [])
        ].map(([tag, label, ex]) => ({ label, run: () => this.wrap(tag, ex) })) },
        container && !root && { label: L('Kapsayıcıyı kaldır', 'Remove container (unwrap)'), disabled: !n.children.length, run: () => this.unwrap() },
        { label: L('Dönüştür', 'Convert view'), items: (container ? ['LinearLayout', 'FrameLayout', 'RelativeLayout', 'TableLayout', 'GridLayout', ...(androidx ? [A.CL] : [])] : ['TextView', 'EditText', 'Button', 'CheckBox', 'RadioButton', 'Switch', 'ToggleButton', 'ImageView', 'ImageButton']).filter(v => short(v) !== t).map(v => ({ label: short(v), run: () => this.convert(v) })) }, '-',
        { label: L('Yukarı taşı', 'Move up'), key: 'Alt+↑', disabled: root, run: () => this.shift(-1) }, { label: L('Aşağı taşı', 'Move down'), key: 'Alt+↓', disabled: root, run: () => this.shift(1) }, '-',
        { label: L('XML’e git', 'Go to XML'), icon: 'xml', run: () => this.api.goToCode(this.node()) }
      ]);
    }
    async makeHandler() {
      const n = this.node();
      const L = this.L;
      const suggested = (idOf(n) || short(n.tag)).replace(/_(\w)/g, (_, c) => c.toUpperCase()).replace(/^\w/, c => c.toLowerCase()) + 'Tikla';
      const name = await window.StudioUI.prompt({ title: L('onClick metodu', 'onClick handler'), label: L('Metot adı', 'Method name'), value: suggested, ok: L('Oluştur', 'Create'), cancel: L('Vazgeç', 'Cancel'), validate: v => (/^[a-zA-Z_]\w*$/.test(v) ? '' : L('Geçersiz metot adı', 'Invalid method name')) });
      if (!name) return;
      this.setAttrs({ 'android:onClick': name });
      this.api.createMethod(name);
    }

    keys(e) {
      if (e.target.closest('input,textarea,select')) return;
      const mod = (e.ctrlKey || e.metaKey) && !e.altKey;
      const k = e.key.toLowerCase();
      const go = (fn) => { e.preventDefault(); e.stopPropagation(); fn(); };
      if (e.key === 'Delete' || e.key === 'Backspace') return go(() => this.remove());
      if (mod && k === 'c') return go(() => this.copy());
      if (mod && k === 'x') return go(() => { if (this.path.length) { this.copy(); this.remove(); } });
      if (mod && k === 'v') return go(() => this.paste());
      if (mod && k === 'd') return go(() => this.duplicate());
      if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) return go(() => this.shift(e.key === 'ArrowUp' ? -1 : 1));
      if (mod || e.altKey) return undefined;
      if (e.key === 'Escape') return go(() => this.select(this.path.slice(0, -1)));
      if (e.key === 'F2' || e.key === 'Enter') return go(() => this.editText(this.path));
      const rows = [...this.treeEl.querySelectorAll('[data-path]')].map(r => JSON.parse(r.dataset.path));
      const i = rows.findIndex(r => same(r, this.path));
      if (e.key === 'ArrowDown') return go(() => rows[i + 1] && this.select(rows[i + 1]));
      if (e.key === 'ArrowUp') return go(() => rows[i - 1] && this.select(rows[i - 1]));
      if (e.key === 'ArrowLeft') return go(() => this.path.length && this.select(this.path.slice(0, -1)));
      if (e.key === 'ArrowRight') return go(() => this.node().children.length && this.select([...this.path, 0]));
      return undefined;
    }

    /* ---------- attributes ---------- */
    renderProps() {
      const n = this.node();
      const host = this.propsEl;
      const L = this.L;
      if (!n) { host.innerHTML = `<p class="ds-empty">${L('Bir bileşen seç', 'Select a view')}</p>`; return; }
      const keepFocus = host.contains(document.activeElement) ? document.activeElement.dataset.n : null;
      const scroll = host.scrollTop;
      const q = this.$('.ds-props input[type=search]').value.trim().toLowerCase();
      const pt = n.parent && n.parent.tag !== '#doc' ? n.parent.tag : '';
      const all = A.attrsFor(n.tag, pt);
      const t = short(n.tag);
      const val = (k) => X.getAttr(n, k);
      host.innerHTML = '';
      host.appendChild(el(`<div class="ds-phead">${tagIcon(n.tag)}<b>${esc(t)}</b><small>${esc(n.tag.includes('.') ? n.tag : '')}</small></div>`));

      const group = (title, body, open = true) => { const d = el(`<details class="ds-group"${open ? ' open' : ''}><summary>${esc(title)}</summary></details>`); d.append(...body.filter(Boolean)); host.appendChild(d); };
      if (q) {
        const names = [...new Set([...n.attrs.map(a => a.name), ...all])].filter(x => x.toLowerCase().includes(q));
        group(L('Sonuçlar', 'Results'), names.slice(0, 60).map(k => this.row(k, val(k), n)));
      } else {
        host.appendChild(this.row('android:id', val('android:id'), n));
        const layout = ['android:layout_width', 'android:layout_height'].map(k => this.row(k, val(k), n));
        if (pt) {
          layout.push(this.boxEditor(n));
          for (const k of ['android:layout_gravity', 'android:layout_weight', ...(short(pt) === 'RelativeLayout' ? ['android:layout_below', 'android:layout_above', 'android:layout_toEndOf', 'android:layout_toStartOf', 'android:layout_alignParentStart', 'android:layout_alignParentEnd', 'android:layout_alignParentTop', 'android:layout_alignParentBottom', 'android:layout_centerHorizontal', 'android:layout_centerVertical', 'android:layout_centerInParent'] : []), ...(short(pt) === 'ConstraintLayout' ? ['app:layout_constraintHorizontal_bias', 'app:layout_constraintVertical_bias', 'app:layout_constraintHorizontal_chainStyle', 'app:layout_constraintDimensionRatio'] : []), 'android:layout_columnSpan', 'android:layout_span']) if (all.includes(k)) layout.push(this.row(k, val(k), n));
        } else layout.push(this.boxEditor(n));
        group(L('Yerleşim', 'Layout'), layout);
        const COMMON = {
          text: ['android:text', 'android:hint', 'android:inputType', 'android:textSize', 'android:textColor', 'android:textStyle', 'android:gravity', 'android:fontFamily', 'android:textAllCaps', 'android:maxLines'],
          check: ['android:checked', 'android:textOn', 'android:textOff'], image: ['android:src', 'android:scaleType', 'android:tint', 'android:contentDescription'],
          progress: ['style', 'android:max', 'android:progress', 'android:indeterminate', 'android:progressTint'], rating: ['android:numStars', 'android:rating', 'android:stepSize', 'android:isIndicator'],
          list: ['android:entries', 'android:divider', 'android:dividerHeight', 'android:choiceMode', 'android:numColumns'], group: ['android:orientation', 'android:gravity', 'android:weightSum', 'android:columnCount', 'android:stretchColumns', 'android:fillViewport', 'android:checkedButton', 'app:cardCornerRadius', 'app:cardElevation', 'app:cardBackgroundColor']
        };
        const common = [...COMMON.text, ...COMMON.check, ...COMMON.image, ...COMMON.progress, ...COMMON.rating, ...COMMON.list, ...COMMON.group].filter((k, i, arr) => all.includes(k) && arr.indexOf(k) === i && (k !== 'style' || /ProgressBar|Button/.test(t)));
        if (common.length) group(L('Sık kullanılan', 'Common attributes'), common.map(k => this.row(k, val(k), n)));
        group(L('Görünüm ve davranış', 'Appearance and behaviour'), ['android:background', 'android:backgroundTint', 'android:onClick', 'android:visibility', 'android:enabled', 'android:alpha', 'android:elevation', 'android:rotation'].map(k => this.row(k, val(k), n)));
        const shown = new Set([...host.querySelectorAll('[data-attr]')].map(x => x.dataset.attr));
        const rest = n.attrs.filter(a => !shown.has(a.name) && !a.name.startsWith('xmlns:') && !/^android:(layout_margin|padding)/.test(a.name));
        if (rest.length) group(L('Diğer yazılmış özellikler', 'Other declared attributes'), rest.map(a => this.row(a.name, a.value, n)));
        const lazy = el(`<details class="ds-group"><summary>${L('Tüm özellikler', 'All attributes')}</summary></details>`);
        lazy.addEventListener('toggle', () => { this.allOpen = lazy.open; if (lazy.open && lazy.childElementCount === 1) lazy.append(...all.filter(k => k !== 'android:id').sort().map(k => this.row(k, val(k), n))); });
        lazy.open = Boolean(this.allOpen);
        host.appendChild(lazy);
      }
      host.scrollTop = scroll;
      if (keepFocus) { const f = host.querySelector(`[data-n="${CSS.escape(keepFocus)}"]`); if (f) f.focus({ preventScroll: true }); }
    }

    row(name, value, n) {
      const def = A.attrDef(n.tag, name, { kind: 'layout' }) || { type: 'text' };
      const label = name.replace(/^android:/, '').replace(/^app:layout_/, '').replace(/^app:/, '');
      const r = el(`<div class="ds-attr${value !== undefined ? ' ds-has' : ''}" data-attr="${esc(name)}"><label title="${esc(name)}">${esc(label)}</label><div class="ds-ctl"></div></div>`);
      const ctl = r.querySelector('.ds-ctl');
      const issue = (this.api.context().lint || []).find(d => { const a = n.attrs.find(x => x.name === name); return a && d.severity === 'error' && d.start >= a.start && d.end <= a.end + 1; });
      if (issue) { r.classList.add('ds-err'); r.title = issue.message; }
      const set = (v) => { const next = v === '' && !['android:text', 'android:hint', 'android:contentDescription'].includes(name) ? null : v; if ((value === undefined ? null : value) !== next) this.setAttrs({ [name]: next }); };
      const res = this.api.context().res;

      if (def.type === 'bool') {
        const b = el(`<button type="button" class="ds-tri" data-n="${esc(name)}" aria-label="${esc(label)}">${value === undefined ? '–' : value}</button>`);
        b.classList.toggle('ds-true', value === 'true');
        b.addEventListener('click', () => set(value === undefined ? 'true' : value === 'true' ? 'false' : ''));
        ctl.appendChild(b);
        return r;
      }
      if (def.type === 'enum' && name !== 'android:fontFamily') {
        const s = el(`<select data-n="${esc(name)}" aria-label="${esc(label)}"><option value=""></option>${def.values.map(v => `<option ${v === value ? 'selected' : ''}>${esc(v)}</option>`).join('')}${value !== undefined && !def.values.includes(value) ? `<option selected>${esc(value)}</option>` : ''}</select>`);
        s.addEventListener('change', () => set(s.value));
        ctl.appendChild(s);
        return r;
      }
      if (def.type === 'flags') {
        const b = el(`<button type="button" class="ds-flags" data-n="${esc(name)}">${esc(value || '–')}</button>`);
        b.addEventListener('click', () => this.flagsPopover(b, name, def, value || '', set));
        ctl.appendChild(b);
        return r;
      }
      const inp = el(`<input type="text" data-n="${esc(name)}" value="${esc((name === 'android:id' ? (value || '').replace(/^@\+?id\//, '') : value === undefined ? '' : value).replace(/\n/g, '\\n'))}" spellcheck="false" autocomplete="off" aria-label="${esc(label)}">`);
      const commit = () => {
        let v = inp.value.replace(/\\n/g, '\n');
        if (name === 'android:id') {
          const clean = v.trim();
          const old = idOf(n);
          if (clean === old) return;
          if (clean && !/^[A-Za-z_]\w*$/.test(clean)) { r.classList.add('ds-err'); r.title = this.L('Harfle başlamalı; boşluk ve Türkçe karakter olmaz', 'Must start with a letter; no spaces'); return; }
          if (clean && old) { this.api.renameId(old, clean); return; }
          set(clean ? '@+id/' + clean : '');
          return;
        }
        if ((def.type === 'dim' || def.type === 'size') && /^-?\d*\.?\d+$/.test(v)) v += def.unit || (name === 'android:textSize' ? 'sp' : 'dp');
        if (def.type === 'color' && /^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(v)) v = '#' + v;
        if (def.type === 'idref' && v && !v.startsWith('@')) v = '@id/' + v;
        if (def.type === 'constraint' && v && v !== 'parent' && !v.startsWith('@')) v = '@id/' + v;
        set(v);
      };
      inp.addEventListener('change', commit);
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') commit();
        if ((def.type === 'dim' || def.type === 'size') && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
          const m = /^(-?\d+)(\w*)$/.exec(inp.value || '0');
          if (m) { e.preventDefault(); inp.value = Number(m[1]) + (e.key === 'ArrowUp' ? 1 : -1) * (e.shiftKey ? 8 : 1) + (m[2] || def.unit || 'dp'); commit(); }
        }
      });
      const opts = def.type === 'size' ? def.values : def.type === 'method' ? this.api.context().methods || [] : ['idref', 'constraint'].includes(def.type) ? [...(def.type === 'constraint' ? ['parent'] : []), ...[...this.ids()].map(i => '@id/' + i)] : def.values;
      if (opts && opts.length) {
        const b = el(`<button type="button" class="ds-pick" tabindex="-1" aria-label="${this.L('Seçenekler', 'Options')}">${icon('down', 12)}</button>`);
        b.addEventListener('click', () => menu(0, 0, opts.map(v => ({ label: v, checked: v === value, run: () => set(v) })), { anchor: b }));
        ctl.append(inp, b);
      } else ctl.appendChild(inp);
      if (def.type === 'method') {
        const b = el(`<button type="button" class="ds-pick" title="${value ? this.L('Metoda git', 'Go to method') : this.L('Metot oluştur', 'Create method')}">${icon(value ? 'code' : 'plus', 13)}</button>`);
        b.addEventListener('click', () => (value ? ((this.api.context().methods || []).includes(value) ? this.api.goToMethod(value) : this.api.createMethod(value)) : this.makeHandler()));
        ctl.appendChild(b);
      }
      if (['color', 'drawable'].includes(def.type)) {
        const css = res.color(value);
        const sw = el(`<label class="ds-sw" title="${this.L('Renk seç', 'Pick a colour')}"><i style="background:${esc(css || 'transparent')}"></i><input type="color" value="${/^#[0-9a-f]{6}/i.test(css) ? css.slice(0, 7) : '#2bd987'}" tabindex="-1"></label>`);
        sw.querySelector('input').addEventListener('change', (e) => set(e.target.value.toUpperCase()));
        ctl.prepend(sw);
      }
      if (['color', 'drawable', 'string', 'dim', 'array', 'style'].includes(def.type)) {
        const b = el(`<button type="button" class="ds-pick" title="${this.L('Kaynak seç', 'Pick a resource')}">@</button>`);
        const types = { color: ['color'], drawable: ['drawable', 'color'], string: ['string'], dim: ['dimen'], array: ['array'], style: ['style'] }[def.type];
        b.addEventListener('click', async () => { const v = await this.api.pickResource(types, value || ''); if (v != null) set(v); });
        ctl.appendChild(b);
      }
      return r;
    }
    flagsPopover(anchor, name, def, value, set) {
      const cur = new Set(value.split('|').filter(Boolean));
      const box = el('<div class="ds-flagbox"></div>');
      if (/gravity/i.test(name)) {
        const grid = el('<div class="ds-ggrid"></div>');
        for (const v of ['top', 'center_vertical', 'bottom']) for (const h of ['start', 'center_horizontal', 'end']) {
          const g = v === 'center_vertical' && h === 'center_horizontal' ? 'center' : `${v}|${h}`;
          const b = el(`<button type="button" title="${g}" class="${value === g || (g === 'center' && value === 'center_vertical|center_horizontal') ? 'ds-on' : ''}"></button>`);
          b.addEventListener('click', () => { pop.close(); set(g); });
          grid.appendChild(b);
        }
        box.appendChild(grid);
      }
      const list = el(`<div class="ds-fl">${def.values.map(v => `<label><input type="checkbox" value="${v}" ${cur.has(v) ? 'checked' : ''}>${v}</label>`).join('')}</div>`);
      list.addEventListener('change', (e) => {
        if (e.target.checked) { if (['none', 'normal', 'text', 'number'].includes(e.target.value) && name !== 'android:inputType') cur.clear(); cur.add(e.target.value); } else cur.delete(e.target.value);
        set(def.values.filter(v => cur.has(v)).join('|'));
      });
      box.appendChild(list);
      const pop = popover(anchor, box);
    }
    /** Nested margin / padding box, one field per side. */
    boxEditor(n) {
      const L = this.L;
      const get = (k) => (X.getAttr(n, 'android:' + k) || '').replace(/dp$/, '');
      const m = this.path.length > 0;
      const f = (k, cls, all) => `<input type="text" class="${cls}" data-n="android:${k}" value="${esc(get(k))}" placeholder="${esc(get(all) || '0')}" aria-label="${k}">`;
      const box = el(`<div class="ds-box${m ? '' : ' ds-nomargin'}">${m ? `<span class="ds-bl">${L('dış boşluk', 'margin')}</span><input type="text" class="ds-all" data-n="android:layout_margin" value="${esc(get('layout_margin'))}" placeholder="${L('tümü', 'all')}" aria-label="layout_margin">${f('layout_marginTop', 'ds-t', 'layout_margin')}${f('layout_marginStart', 'ds-l', 'layout_margin')}${f('layout_marginEnd', 'ds-r', 'layout_margin')}${f('layout_marginBottom', 'ds-b', 'layout_margin')}` : ''}
        <div class="ds-pad"><span class="ds-bl">${L('iç boşluk', 'padding')}</span><input type="text" class="ds-all" data-n="android:padding" value="${esc(get('padding'))}" placeholder="${L('tümü', 'all')}" aria-label="padding">${f('paddingTop', 'ds-t', 'padding')}${f('paddingStart', 'ds-l', 'padding')}${f('paddingEnd', 'ds-r', 'padding')}${f('paddingBottom', 'ds-b', 'padding')}<i></i></div></div>`);
      box.addEventListener('change', (e) => {
        const v = e.target.value.trim();
        const k = e.target.dataset.n;
        const ch = { [k]: v === '' ? null : /^-?\d+$/.test(v) ? v + 'dp' : v };
        // "padding"/"layout_margin" would hide a single side, so turn it into four sides first.
        const m2 = /^android:(padding|layout_margin)(Top|Bottom|Start|End)$/.exec(k);
        const whole = m2 && X.getAttr(n, 'android:' + m2[1]);
        if (whole && v !== '') { ch['android:' + m2[1]] = null; for (const s of ['Top', 'Bottom', 'Start', 'End']) { const key = `android:${m2[1]}${s}`; if (key !== k && X.getAttr(n, key) == null) ch[key] = whole; } }
        this.setAttrs(ch);
      });
      return box;
    }
  }
  LayoutEditor.clip = '';

  window.LayoutEditor = LayoutEditor;
  window.StudioDevices = DEVICES;
})();
