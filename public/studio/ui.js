/* Small UI kit for Project Studio: icons, menus, dialogs, toasts, resource picker. */
(function () {
  'use strict';
  const esc = window.StudioSyntax.esc;

  const I = {
    folder: '<path d="M2 4.500A1.500 1.500 0 013.500 3h3l1.500 1.700h4.500A1.500 1.500 0 0114 6.200v5.300a1.500 1.500 0 01-1.500 1.500h-9A1.500 1.500 0 012 11.500z"/>',
    structure: '<path d="M4 3v10M4 5.500h4M4 11.500h4"/><rect x="8.500" y="3.500" width="5" height="4" rx="1"/><rect x="8.500" y="9.500" width="5" height="4" rx="1"/>',
    resources: '<rect x="2.500" y="2.500" width="11" height="11" rx="2"/><circle cx="6" cy="6.200" r="1.200"/><path d="M3 12l3.500-3.500 2 2 2-2L13 11"/>',
    problems: '<circle cx="8" cy="8" r="5.700"/><path d="M8 5v3.700M8 10.900v.1"/>',
    logcat: '<path d="M3 4h10M3 8h10M3 12h6"/>',
    build: '<path d="M9.300 6.700L3.500 12.500 5 14l5.800-5.800M8.500 3.500l4 4 1.500-1.500-4-4z"/>',
    find: '<circle cx="7" cy="7" r="4.300"/><path d="M10.300 10.300L14 14"/>',
    todo: '<path d="M2.800 5l1.200 1.200L6 4M2.800 11l1.200 1.200L6 10M8.500 5h5M8.500 11h5"/>',
    phone: '<rect x="4.500" y="1.800" width="7" height="12.400" rx="1.700"/><path d="M7.200 12h1.600"/>',
    devices: '<rect x="1.800" y="3" width="8.700" height="7" rx="1.300"/><rect x="10" y="6" width="4.200" height="7.500" rx="1.100"/><path d="M4 13h4"/>',
    run: '<path d="M4.500 2.800v10.400L13 8z" fill="currentColor"/>', stop: '<rect x="4" y="4" width="8" height="8" rx="1.500" fill="currentColor"/>',
    apk: '<path d="M8 2.500v7M5 7l3 3 3-3M3 12.800h10"/>', search: '<circle cx="7" cy="7" r="4.300"/><path d="M10.300 10.300L14 14"/>',
    settings: '<circle cx="8" cy="8" r="2.200"/><path d="M8 1.800v2M8 12.200v2M1.800 8h2M12.200 8h2M3.600 3.600L5 5M11 11l1.400 1.400M12.400 3.600L11 5M5 11l-1.400 1.400"/>',
    undo: '<path d="M5.500 3L2.500 6l3 3M3 6h6.500a3.800 3.800 0 010 7.500H6"/>', redo: '<path d="M10.500 3l3 3-3 3M13 6H6.500a3.800 3.800 0 000 7.500H10"/>',
    plus: '<path d="M8 3v10M3 8h10"/>', close: '<path d="M4 4l8 8M12 4l-8 8"/>', more: '<circle cx="3.500" cy="8" r=".8"/><circle cx="8" cy="8" r=".8"/><circle cx="12.500" cy="8" r=".8"/>',
    chevron: '<path d="M6 4l4 4-4 4"/>', down: '<path d="M4 6l4 4 4-4"/>', up: '<path d="M4 10l4-4 4 4"/>', back: '<path d="M10 3L5 8l5 5"/>',
    rotate: '<path d="M12.800 6.500A5.200 5.200 0 003 7.500M3.200 9.500a5.200 5.200 0 009.800-1M13 3v3.700H9.300M3 13V9.300h3.700"/>', moon: '<path d="M13 9.500A5.500 5.500 0 016.500 3 5.500 5.500 0 1013 9.500z"/>',
    camera: '<rect x="2" y="4.500" width="12" height="8.500" rx="1.700"/><circle cx="8" cy="8.700" r="2.200"/><path d="M6 4.500L6.800 3h2.400L10 4.500"/>',
    trash: '<path d="M3 4.500h10M6.500 4.500V3h3v1.500M4.500 4.500l.6 8.500h5.800l.6-8.500"/>', refresh: '<path d="M13 8a5 5 0 11-1.500-3.500M13 2.500V5h-2.500"/>',
    code: '<path d="M5.500 4.500L2 8l3.500 3.500M10.500 4.500L14 8l-3.500 3.500"/>', split: '<rect x="2" y="3" width="12" height="10" rx="1.700"/><path d="M8 3v10"/>', design: '<rect x="2" y="3" width="12" height="10" rx="1.700"/><path d="M5 6.500h6M5 9.500h3.500"/>',
    java: '<circle cx="8" cy="8" r="5.700"/><path d="M9.700 6.500a2 2 0 100 3"/>', xml: '<path d="M6 4.500L2.800 8 6 11.500M10 4.500L13.200 8 10 11.500"/>', image: '<rect x="2.500" y="3" width="11" height="10" rx="1.700"/><path d="M3 11l3-3 2.500 2.500L10.500 8 13 11"/>', file: '<path d="M4 2h5l3 3v9H4z"/><path d="M9 2v3h3"/>',
    manifest: '<path d="M4 2h8v12H4zM6 5h4M6 8h4M6 11h2.500"/>', history: '<circle cx="8" cy="8" r="5.700"/><path d="M8 4.800V8l2.300 1.500"/>', wand: '<path d="M3 13L10 6M11 2v3M9.500 3.500h3M13 7v2M12 8h2"/>', eye: '<path d="M1.800 8S4 4 8 4s6.200 4 6.200 4S12 12 8 12 1.800 8 1.800 8z"/><circle cx="8" cy="8" r="1.700"/>',
    wifi: '<path d="M2 6.500a9 9 0 0112 0M4.200 9a5.700 5.700 0 017.600 0M8 12.200v.1"/>', home: '<path d="M2.500 8L8 3l5.500 5M4 7v6h8V7"/>', dock: '<rect x="2" y="3" width="12" height="10" rx="1.700"/><path d="M2 9.500h12"/>', grip: '<path d="M6 4v.1M10 4v.1M6 8v.1M10 8v.1M6 12v.1M10 12v.1"/>', book: '<path d="M3 3h4a1.500 1.500 0 011.500 1.500V13A1.500 1.500 0 007 12H3zM13.500 3h-3.500A1.500 1.500 0 008.500 4.500V13a1.500 1.500 0 011.500-1h3.500z"/>',
    bug: '<path d="M8 13.300a3.400 3.400 0 01-3.400-3.400V7.600h6.800v2.300A3.400 3.400 0 018 13.300zM5.700 7.600V6a2.300 2.300 0 014.600 0v1.600M8 7.600v5.700M4.600 8L2.500 6.700M4.600 10.300H2.200M5 12l-1.900 1.300M11.400 8l2.100-1.300M11.400 10.300h2.400M11 12l1.900 1.300M6.300 3.900L5.200 2.600M9.700 3.900l1.100-1.300"/>',
    resume: '<path d="M3 3v10" stroke-width="2"/><path d="M6.500 3v10L14 8z" fill="currentColor"/>', pause: '<path d="M5.500 3.500v9M10.500 3.500v9" stroke-width="2.600"/>',
    stepOver: '<path d="M2.500 8.500a5.500 5.500 0 0110.600-1.800M13.500 3v4h-4"/><circle cx="8" cy="12" r="1.300" fill="currentColor"/>', stepInto: '<path d="M8 2v6.500M5 5.700l3 3 3-3"/><circle cx="8" cy="12.500" r="1.300" fill="currentColor"/>', stepOut: '<path d="M8 9V2.300M5 5.200l3-3 3 3"/><circle cx="8" cy="12.500" r="1.300" fill="currentColor"/>',
    toCursor: '<path d="M2 8h6.500M6 5.200L8.800 8 6 10.800M12 3v10M10.500 3h3M10.500 13h3"/>', dot: '<circle cx="8" cy="8" r="4.500" fill="currentColor"/>', mute: '<circle cx="8" cy="8" r="4.500"/><path d="M3 13L13 3"/>', condition: '<path d="M6 6a2 2 0 113 1.700c-.7.500-1 .900-1 1.700M8 11.800v.1"/><circle cx="8" cy="8" r="5.900"/>',
    database: '<ellipse cx="8" cy="4" rx="5" ry="2"/><path d="M3 4v8c0 1.100 2.200 2 5 2s5-.9 5-2V4M3 8c0 1.100 2.200 2 5 2s5-.9 5-2"/>', table: '<rect x="2.500" y="3" width="11" height="10" rx="1.500"/><path d="M2.500 6.300h11M2.500 9.700h11M6.500 6.300V13"/>',
    library: '<path d="M3 13V4h2.500v9zM5.500 13V3H8v10zM8.700 4.200l2.400-.7 2.600 9-2.400.7z"/>', check: '<path d="M3.500 8.500l3 3 6-7"/>',
    pin: '<path d="M8 9.500V14M5 9.500h6L10 7V3H6v4z"/>'
  };
  const icon = (n, size = 16) => `<svg class="ic" viewBox="0 0 16 16" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.400" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n] || ''}</svg>`;

  function el(html) {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  let openMenu = null;
  function closeMenu() { if (openMenu) { openMenu.remove(); openMenu = null; } }
  /** items: [{ label, icon, key, run, disabled, checked, danger, items } | '-' ] */
  function menu(x, y, items, { anchor } = {}) {
    closeMenu();
    const root = document.createElement('div');
    root.className = 'st-menu-layer st-body';
    const build = (list, px, py, level) => {
      const m = document.createElement('div');
      m.className = 'st-menu';
      m.setAttribute('role', 'menu');
      list.filter(Boolean).forEach((it, i, arr) => {
        if (it === '-') { if (i && i < arr.length - 1 && arr[i - 1] !== '-') m.appendChild(el('<hr>')); return; }
        const b = el(`<button type="button" role="menuitem" class="${it.danger ? 'st-danger' : ''}" ${it.disabled ? 'disabled' : ''}><span class="st-mi">${it.checked ? '✓' : it.icon ? icon(it.icon, 15) : ''}</span><span>${esc(it.label)}</span>${it.items ? icon('chevron', 12) : it.key ? `<kbd>${esc(it.key)}</kbd>` : ''}</button>`);
        const sub = () => {
          root.querySelectorAll('.st-menu').forEach(x => { if (Number(x.dataset.level) > level) x.remove(); });
          if (it.items && !it.disabled) { const r = b.getBoundingClientRect(); build(it.items, r.right - 4, r.top - 5, level + 1); }
        };
        b.addEventListener('mouseenter', sub);
        b.addEventListener('click', (e) => { e.stopPropagation(); if (it.items) { sub(); return; } closeMenu(); it.run && it.run(); });
        m.appendChild(b);
      });
      m.dataset.level = level;
      root.appendChild(m);
      const w = m.offsetWidth;
      const h = m.offsetHeight;
      m.style.left = Math.max(4, px + w > innerWidth - 4 ? (level ? px - w - 180 : innerWidth - w - 4) : px) + 'px';
      m.style.top = Math.max(4, Math.min(py, innerHeight - h - 4)) + 'px';
      return m;
    };
    // A window (dialog) lies on top of the page, so its menus have to be inside it.
    ((anchor && anchor.closest('dialog')) || document.body).appendChild(root);
    openMenu = root;
    if (anchor) { const r = anchor.getBoundingClientRect(); x = r.left; y = r.bottom + 4; }
    const first = build(items, x, y, 0);
    root.addEventListener('pointerdown', (e) => { if (e.target === root) closeMenu(); });
    root.addEventListener('contextmenu', (e) => { e.preventDefault(); if (e.target === root) closeMenu(); });
    root.addEventListener('keydown', (e) => {
      const btns = [...document.activeElement.closest('.st-menu').querySelectorAll('button:not(:disabled)')];
      const i = btns.indexOf(document.activeElement);
      if (e.key === 'Escape') { e.stopPropagation(); closeMenu(); }
      if (e.key === 'ArrowDown') { e.preventDefault(); btns[(i + 1) % btns.length].focus(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length].focus(); }
      if (e.key === 'ArrowRight') { e.preventDefault(); btns[i].click(); }
    });
    const b = first.querySelector('button:not(:disabled)');
    if (b) b.focus({ preventScroll: true });
  }

  /**
   * dialog({ title, body: html|Element, actions: [{ label, primary, danger, run(dlg) -> false keeps it open }], wide, onOpen, cls })
   */
  function dialog({ title, body, actions = [], wide = false, onOpen, onClose, cls = '' }) {
    const d = document.createElement('dialog');
    d.className = `st-dialog st-body${wide ? ' st-wide' : ''} ${cls}`;
    d.innerHTML = `<form method="dialog"><header><h2>${esc(title)}</h2><button type="button" class="st-ib" data-x aria-label="Kapat / Close">${icon('close')}</button></header><div class="st-dbody"></div>${actions.length ? '<footer></footer>' : ''}</form>`;
    const b = d.querySelector('.st-dbody');
    if (typeof body === 'string') b.innerHTML = body; else if (body) b.appendChild(body);
    const close = () => { d.close(); };
    d.addEventListener('close', () => { d.remove(); if (onClose) onClose(); });
    d.querySelector('[data-x]').addEventListener('click', close);
    d.addEventListener('pointerdown', (e) => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close(); } });
    const foot = d.querySelector('footer');
    const api = { el: d, close, $: (s) => d.querySelector(s), error(msg) { let x = d.querySelector('.st-derr'); if (!x) { x = el('<div class="st-derr" role="alert"></div>'); b.appendChild(x); } x.textContent = msg; x.hidden = !msg; } };
    for (const a of actions) {
      const btn = el(`<button type="${a.primary ? 'submit' : 'button'}" class="st-btn ${a.primary ? 'st-primary' : ''} ${a.danger ? 'st-dangerbtn' : ''}">${esc(a.label)}</button>`);
      btn.addEventListener('click', async (e) => {
        e.preventDefault();
        btn.disabled = true;
        try { if (!a.run || (await a.run(api)) !== false) close(); } finally { btn.disabled = false; }
      });
      foot.appendChild(btn);
    }
    d.addEventListener('keydown', (e) => e.stopPropagation());
    document.body.appendChild(d);
    d.showModal();
    if (onOpen) onOpen(api);
    const f = d.querySelector('[autofocus], .st-dbody input, .st-dbody select');
    if (f) { f.focus(); if (f.select && f.type === 'text') f.select(); }
    return api;
  }

  function prompt({ title, label, value = '', ok, cancel, hint = '', validate }) {
    return new Promise((resolve) => {
      let result = null;
      dialog({
        title, body: `<label class="st-field"><span>${esc(label)}</span><input type="text" value="${esc(value)}" spellcheck="false" autofocus></label>${hint ? `<p class="st-hint">${esc(hint)}</p>` : ''}`,
        actions: [{ label: cancel }, { label: ok, primary: true, run: async (d) => {
          const v = d.$('input').value.trim();
          const err = validate ? await validate(v) : (v ? '' : ' ');
          if (err) { d.error(err); return false; }
          result = v;
          return true;
        } }],
        onClose: () => resolve(result)
      });
    });
  }
  function confirm({ title, text, ok, cancel, danger = false }) {
    return new Promise((resolve) => {
      let yes = false;
      dialog({ title, body: `<p class="st-text">${esc(text)}</p>`, actions: [{ label: cancel }, { label: ok, primary: true, danger, run: () => { yes = true; } }], onClose: () => resolve(yes) });
    });
  }

  function toast(text, kind = '', action) {
    let host = document.querySelector('.st-toasts');
    if (!host) { host = el('<div class="st-toasts st-body" role="status" aria-live="polite"></div>'); document.body.appendChild(host); }
    const t = el(`<div class="st-toast ${kind ? 'st-' + kind : ''}"><span>${esc(text)}</span></div>`);
    if (action) { const b = el(`<button type="button">${esc(action.label)}</button>`); b.addEventListener('click', () => { t.remove(); action.run(); }); t.appendChild(b); }
    host.appendChild(t);
    setTimeout(() => t.remove(), kind === 'error' ? 7000 : action ? 6000 : 3200);
  }

  /** Popover anchored to an element; closes on outside press or Escape. */
  function popover(anchor, node, cls = '') {
    document.querySelectorAll('.st-popover').forEach(p => p.close());
    const p = document.createElement('div');
    p.className = 'st-popover st-body ' + cls;
    p.appendChild(node);
    document.body.appendChild(p);
    const r = anchor.getBoundingClientRect();
    p.style.left = Math.max(6, Math.min(r.right - p.offsetWidth, innerWidth - p.offsetWidth - 6)) + 'px';
    p.style.top = (r.bottom + p.offsetHeight + 8 > innerHeight ? Math.max(6, r.top - p.offsetHeight - 4) : r.bottom + 4) + 'px';
    const off = (e) => { if (!p.contains(e.target) && !anchor.contains(e.target)) p.close(); };
    const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); p.close(); anchor.focus(); } };
    p.close = () => { p.remove(); document.removeEventListener('pointerdown', off, true); document.removeEventListener('keydown', key, true); };
    document.addEventListener('pointerdown', off, true);
    document.addEventListener('keydown', key, true);
    return p;
  }

  /** Uses one of the named accent colours or any "#rrggbb". */
  function paintAccent(accent) {
    const h = document.documentElement;
    const custom = /^#[0-9a-f]{6}$/i.test(accent);
    h.dataset.accent = custom ? 'custom' : accent;
    for (const k of ['--accent', '--accent-hover', '--accent-ink', '--accent-soft']) h.style.removeProperty(k);
    if (!custom) return;
    const [r, g, b] = [1, 3, 5].map(i => parseInt(accent.slice(i, i + 2), 16));
    h.style.setProperty('--accent', accent);
    h.style.setProperty('--accent-hover', `color-mix(in srgb, ${accent} 85%, white)`);
    h.style.setProperty('--accent-ink', r * 0.299 + g * 0.587 + b * 0.114 > 140 ? '#0b0f14' : '#ffffff');
    h.style.setProperty('--accent-soft', `rgba(${r},${g},${b},.16)`);
  }

  window.StudioUI = { paintAccent, icon, el, menu, closeMenu, dialog, prompt, confirm, toast, popover, esc };
})();
