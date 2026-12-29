/*
 * Dockable tool windows. Five regions surround the editor; every tool window
 * can be dragged to any region, resized, hidden, and the layout is a plain
 * JSON object that the caller stores.
 */
(function () {
  'use strict';
  const { icon, el, menu, esc } = window.StudioUI;
  const REGIONS = ['lt', 'lb', 'rt', 'rb', 'b'];

  class Dock {
    /**
     * tools: [{ id, title, icon, el, actions?: Element, home: region, key?: string, onShow? }]
     * state: { place: { region: [ids] }, open: { region: id|null }, size: { left, right, bottom, lsplit, rsplit }, labels }
     */
    constructor(host, { tools, state, defaults, onChange, L }) {
      this.tools = new Map(tools.map(t => [t.id, t]));
      this.defaults = defaults;
      this.onChange = onChange;
      this.L = L;
      this.badges = {};
      host.innerHTML = `<div class="dk">
        <nav class="dk-stripe dk-left" aria-label="${L('Sol araç pencereleri', 'Left tool windows')}"></nav>
        <div class="dk-body">
          <div class="dk-mid">
            <div class="dk-col" data-col="left"><section class="dk-region" data-r="lt"></section><div class="dk-hs" data-s="lsplit"></div><section class="dk-region" data-r="lb"></section></div>
            <div class="dk-vs" data-s="left"></div>
            <main class="dk-center"></main>
            <div class="dk-vs" data-s="right"></div>
            <div class="dk-col" data-col="right"><section class="dk-region" data-r="rt"></section><div class="dk-hs" data-s="rsplit"></div><section class="dk-region" data-r="rb"></section></div>
          </div>
          <div class="dk-hs" data-s="bottom"></div>
          <section class="dk-region dk-bottom" data-r="b"></section>
        </div>
        <nav class="dk-stripe dk-right" aria-label="${L('Sağ araç pencereleri', 'Right tool windows')}"></nav>
        <div class="dk-zones" hidden>${REGIONS.map(r => `<div class="dk-zone dk-z-${r}" data-z="${r}"></div>`).join('')}</div>
      </div>`;
      this.root = host.firstElementChild;
      this.center = this.root.querySelector('.dk-center');
      this.root.querySelectorAll('[data-s]').forEach((s) => {
        s.addEventListener('pointerdown', (e) => this.resize(e, s));
        s.addEventListener('dblclick', () => { const k = s.dataset.s; this.state.size[k] = this.defaults.size[k]; this.apply(); this.save(); });
      });
      this.root.querySelectorAll('.dk-stripe').forEach(s => {
        s.addEventListener('pointerdown', (e) => { const b = e.target.closest('[data-t]'); if (b && !e.button) this.drag(e, b.dataset.t, true); });
        s.addEventListener('keydown', (e) => { const b = e.target.closest('[data-t]'); if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.toggle(b.dataset.t); } });
        s.addEventListener('contextmenu', (e) => { e.preventDefault(); const b = e.target.closest('[data-t]'); this.contextMenu(e.clientX, e.clientY, b && b.dataset.t); });
      });
      this.setState(state);
    }

    /** Accepts partial or outdated state: unknown tools are dropped, missing ones go home. */
    setState(state) {
      const d = JSON.parse(JSON.stringify(this.defaults));
      const s = { ...d, ...(state || {}), size: { ...d.size, ...((state || {}).size || {}) }, open: { ...d.open, ...((state || {}).open || {}) }, place: { ...d.place, ...((state || {}).place || {}) } };
      const seen = new Set();
      for (const r of REGIONS) s.place[r] = (s.place[r] || []).filter(id => this.tools.has(id) && !seen.has(id) && seen.add(id));
      for (const [id, t] of this.tools) if (!seen.has(id)) s.place[t.home].push(id);
      for (const r of REGIONS) if (s.open[r] && !s.place[r].includes(s.open[r])) s.open[r] = null;
      this.state = s;
      this.apply();
    }
    reset() { this.setState(null); this.onChange(this.state); }
    save() { this.onChange(this.state); }

    regionOf(id) { return REGIONS.find(r => this.state.place[r].includes(id)); }
    isOpen(id) { return this.state.open[this.regionOf(id)] === id; }
    show(id) {
      if (this.isOpen(id)) return;
      this.state.open[this.regionOf(id)] = id;
      this.apply();
      this.save();
    }
    hide(id) { if (this.isOpen(id)) { this.state.open[this.regionOf(id)] = null; this.apply(); this.save(); } }
    toggle(id) { this.isOpen(id) ? this.hide(id) : this.show(id); }
    /** Hides everything, or restores what was open before. */
    toggleAll() {
      const any = REGIONS.some(r => this.state.open[r]);
      if (any) { this.stash = { ...this.state.open }; for (const r of REGIONS) this.state.open[r] = null; } else this.state.open = { ...(this.stash || this.defaults.open) };
      this.apply();
      this.save();
    }
    move(id, region, before = null) {
      const from = this.regionOf(id);
      const wasOpen = this.isOpen(id);
      this.state.place[from] = this.state.place[from].filter(x => x !== id);
      const list = this.state.place[region];
      const i = before && before !== id ? list.indexOf(before) : -1;
      if (i < 0) list.push(id); else list.splice(i, 0, id);
      if (from !== region) { if (wasOpen) this.state.open[from] = null; this.state.open[region] = id; }
      this.apply();
      this.save();
    }
    badge(id, text, kind = '') { if ((this.badges[id] || {}).text === text && (this.badges[id] || {}).kind === kind) return; this.badges[id] = { text, kind }; this.stripes(); }

    apply() {
      const s = this.state;
      const st = this.root.style;
      st.setProperty('--dk-left', s.size.left + 'px');
      st.setProperty('--dk-right', s.size.right + 'px');
      st.setProperty('--dk-bottom', s.size.bottom + 'px');
      st.setProperty('--dk-lsplit', s.size.lsplit + '%');
      st.setProperty('--dk-rsplit', s.size.rsplit + '%');
      this.root.classList.toggle('dk-labels', Boolean(s.labels));
      const shown = [];
      for (const r of REGIONS) {
        const host = this.root.querySelector(`[data-r="${r}"]`);
        const id = s.open[r];
        host.hidden = !id;
        if (!id) { host.replaceChildren(); host.dataset.id = ''; continue; }
        if (host.dataset.id === id && host.firstElementChild) continue;
        const t = this.tools.get(id);
        const head = el(`<header class="dk-head"><span class="dk-title">${esc(t.title)}</span><span class="dk-actions"></span><button type="button" class="st-ib" data-m title="${this.L('Pencere seçenekleri', 'Window options')}">${icon('more', 14)}</button><button type="button" class="st-ib" data-h title="${this.L('Gizle', 'Hide')}">−</button></header>`);
        if (t.actions) head.querySelector('.dk-actions').appendChild(t.actions);
        head.querySelector('[data-h]').addEventListener('click', () => this.hide(id));
        head.querySelector('[data-m]').addEventListener('click', (e) => { const q = e.currentTarget.getBoundingClientRect(); this.contextMenu(q.left, q.bottom + 4, id); });
        head.addEventListener('pointerdown', (e) => { if (!e.button && !e.target.closest('button,input,select,label')) this.drag(e, id, false); });
        head.addEventListener('contextmenu', (e) => { e.preventDefault(); this.contextMenu(e.clientX, e.clientY, id); });
        const body = el('<div class="dk-cont"></div>');
        body.appendChild(t.el);
        host.replaceChildren(head, body);
        host.dataset.id = id;
        shown.push(t);
      }
      const both = (a, b, col, split) => {
        this.root.querySelector(`[data-col="${col}"]`).hidden = !s.open[a] && !s.open[b];
        this.root.querySelector(`.dk-vs[data-s="${col}"]`).hidden = !s.open[a] && !s.open[b];
        this.root.querySelector(`[data-s="${split}"]`).hidden = !(s.open[a] && s.open[b]);
        this.root.querySelector(`[data-col="${col}"]`).classList.toggle('dk-both', Boolean(s.open[a] && s.open[b]));
      };
      both('lt', 'lb', 'left', 'lsplit');
      both('rt', 'rb', 'right', 'rsplit');
      this.root.querySelector('[data-s="bottom"]').hidden = !s.open.b;
      this.stripes();
      for (const t of shown) if (t.onShow) t.onShow();
    }

    stripes() {
      const btn = (id) => {
        const t = this.tools.get(id);
        const b = this.badges[id];
        return `<button type="button" data-t="${id}" class="dk-tb${this.isOpen(id) ? ' dk-on' : ''}" aria-pressed="${this.isOpen(id)}" title="${esc(t.title)}${t.key ? ` (${t.key()})` : ''}">${icon(t.icon, 18)}<span>${esc(t.short || t.title)}</span>${b && b.text ? `<b class="dk-badge ${b.kind}">${esc(b.text)}</b>` : ''}</button>`;
      };
      const p = this.state.place;
      const list = (r) => `<div class="dk-group" data-g="${r}">${p[r].map(btn).join('')}</div>`;
      this.root.querySelector('.dk-left').innerHTML = list('lt') + '<hr>' + list('lb') + '<span class="dk-fill"></span>' + list('b');
      this.root.querySelector('.dk-right').innerHTML = list('rt') + '<hr>' + list('rb');
    }

    contextMenu(x, y, id) {
      const L = this.L;
      const names = { lt: L('Sol üst', 'Left top'), lb: L('Sol alt', 'Left bottom'), rt: L('Sağ üst', 'Right top'), rb: L('Sağ alt', 'Right bottom'), b: L('Alt', 'Bottom') };
      menu(x, y, [
        id && { label: this.isOpen(id) ? L('Gizle', 'Hide') : L('Göster', 'Show'), run: () => this.toggle(id) },
        id && { label: L('Şuraya taşı', 'Move to'), items: REGIONS.map(r => ({ label: names[r], checked: this.regionOf(id) === r, run: () => this.move(id, r) })) },
        '-',
        { label: L('Araç pencereleri', 'Tool windows'), items: [...this.tools.values()].map(t => ({ label: t.title, checked: this.isOpen(t.id), run: () => this.toggle(t.id) })) },
        { label: L('Düğme adlarını göster', 'Show button names'), checked: Boolean(this.state.labels), run: () => { this.state.labels = !this.state.labels; this.apply(); this.save(); } },
        { label: L('Yerleşimi sıfırla', 'Reset layout'), run: () => this.reset() }
      ]);
    }

    drag(e, id, isButton) {
      const sx = e.clientX;
      const sy = e.clientY;
      let ghost = null;
      let target = null;
      const zones = this.root.querySelector('.dk-zones');
      const move = (ev) => {
        if (!ghost) {
          if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
          ghost = el(`<div class="ds-ghost">${icon(this.tools.get(id).icon, 14)} ${esc(this.tools.get(id).title)}</div>`);
          document.body.appendChild(ghost);
          document.body.classList.add('ds-dragging');
          zones.hidden = false;
        }
        ghost.style.transform = `translate(${ev.clientX + 12}px,${ev.clientY + 10}px)`;
        const hits = document.elementsFromPoint(ev.clientX, ev.clientY);
        const over = hits.find(h => h.closest && h.closest('.dk-stripe'));
        const group = over && over.closest('[data-g]');
        const button = over && over.closest('[data-t]');
        const zone = hits.find(h => h.dataset && h.dataset.z);
        target = group ? { region: group.dataset.g, before: button ? button.dataset.t : null } : zone ? { region: zone.dataset.z } : null;
        zones.querySelectorAll('.dk-zone').forEach(z => z.classList.toggle('dk-hit', Boolean(target) && target.region === z.dataset.z));
      };
      const finish = (cancel) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('keydown', key, true);
        zones.hidden = true;
        document.body.classList.remove('ds-dragging');
        if (!ghost) { if (isButton && !cancel) this.toggle(id); return; }
        ghost.remove();
        if (!cancel && target) this.move(id, target.region, target.before);
      };
      const up = () => finish(false);
      const key = (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); finish(true); } };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('keydown', key, true);
    }

    resize(e, s) {
      e.preventDefault();
      const k = s.dataset.s;
      const size = this.state.size;
      const from = size[k];
      const sx = e.clientX;
      const sy = e.clientY;
      const col = k === 'lsplit' ? 'left' : 'right';
      const total = this.root.querySelector(`[data-col="${col}"]`).offsetHeight || 1;
      s.setPointerCapture(e.pointerId);
      s.classList.add('dk-active');
      const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
      const move = (ev) => {
        const w = this.root.offsetWidth;
        const h = this.root.offsetHeight;
        if (k === 'left') size.left = clamp(from + ev.clientX - sx, 170, w * 0.5);
        else if (k === 'right') size.right = clamp(from - ev.clientX + sx, 220, w * 0.6);
        else if (k === 'bottom') size.bottom = clamp(from - ev.clientY + sy, 90, h * 0.75);
        else size[k] = clamp(from + ((ev.clientY - sy) / total) * 100, 12, 88);
        const unit = k.endsWith('split') ? '%' : 'px';
        this.root.style.setProperty('--dk-' + k, size[k] + unit);
      };
      s.addEventListener('pointermove', move);
      const end = () => { s.removeEventListener('pointermove', move); s.classList.remove('dk-active'); this.save(); };
      s.addEventListener('pointerup', end, { once: true });
    }
  }
  window.StudioDock = Dock;
})();
