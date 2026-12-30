/*
 * Draws the navigation and Material widgets: toolbars, bottom menus, tabs, pagers, side menus, sheets, chips.
 * A part with data-ev sends that event for its view when it is tapped (see phone.js).
 */
(function () {
  'use strict';
  const { Renderer, Resources } = window.StudioRender;
  const X = window.StudioXml;
  const esc = window.StudioSyntax.esc;
  const num = (v, d = 0) => { const n = parseFloat(v); return isFinite(n) ? n : d; };
  const div = (cls, html = '') => { const e = document.createElement('div'); e.className = cls; e.innerHTML = html; return e; };
  const ev = (o) => ` data-ev="${esc(JSON.stringify(o))}"`;

  const LAB_ICONS = {
    '@lab/back': '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M20 11H7.800l5.600-5.600L12 4l-8 8 8 8 1.400-1.400L7.800 13H20z" fill="currentColor"/></svg>',
    '@lab/menu': '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M3 18h18v-2H3zm0-5h18v-2H3zm0-7v2h18V6z" fill="currentColor"/></svg>'
  };

  /** An icon in the colour of the text around it; own keeps the colours of the file. */
  Renderer.prototype.glyph = function (ref, own) {
    if (!ref) return '';
    if (LAB_ICONS[ref]) return LAB_ICONS[ref];
    const d = this.res.drawable(ref);
    if (!d) return '';
    if (d.svg) return own ? d.svg : d.svg.replace(/(fill|stroke)="(?!none)[^"]*"/g, '$1="currentColor"');
    return d.url ? `<img src="${esc(d.url)}" alt="">` : '';
  };

  /** The items of a menu file, for the designer: the running app sends its menu itself. */
  Resources.prototype.menuItems = function (ref) {
    const m = /^@menu\/([\w.]+)$/.exec(ref || '');
    const w = m && this.where.get('menu/' + m[1]);
    const f = w && this.files.get(w.path);
    const { root } = f && f.text ? X.parse(f.text) : { root: null };
    let groups = 0;
    const read = (n, group) => n.children.flatMap(c => {
      if (c.tag === 'group') return read(c, ++groups);
      if (c.tag !== 'item' || X.getAttr(c, 'android:visible') === 'false') return [];
      const sub = c.children.find(x => x.tag === 'menu');
      return [{ id: (X.getAttr(c, 'android:id') || '').replace(/^@\+?id\//, ''), title: this.string(X.getAttr(c, 'android:title')), icon: X.getAttr(c, 'android:icon') || '', showAsAction: X.getAttr(c, 'app:showAsAction') || '', enabled: X.getAttr(c, 'android:enabled') !== 'false', checked: X.getAttr(c, 'android:checked') === 'true', group, items: sub ? read(sub, 0) : [] }];
    });
    return root ? read(root, 0) : [];
  };

  /** Title bar buttons; the rest goes into the menu behind the three dots. */
  Renderer.prototype.actionButtons = function (items) {
    const shown = items.filter(i => /always|ifRoom/.test(i.showAsAction || '')).slice(0, 4);
    const more = items.filter(i => !shown.includes(i));
    const button = (i) => {
      const g = this.glyph(i.icon, true);
      const text = !g || /withText/.test(i.showAsAction) ? esc(i.title) : '';
      return `<button type="button" class="nv-act${i.enabled === false ? ' av-disabled' : ''}" title="${esc(i.title)}"${i.enabled === false ? '' : i.items && i.items.length ? ` data-more="${esc(JSON.stringify(i.items))}"` : ev({ type: 'menu', id: i.id })}>${g}${text}</button>`;
    };
    return shown.map(button).join('') + (more.length ? `<button type="button" class="nv-act" data-more="${esc(JSON.stringify(more))}" aria-label="Menu"><svg viewBox="0 0 24 24" width="24" height="24"><path d="M12 8a2 2 0 100-4 2 2 0 000 4zm0 2a2 2 0 100 4 2 2 0 000-4zm0 6a2 2 0 100 4 2 2 0 000-4z" fill="currentColor"/></svg></button>` : '');
  };

  const badge = (r, i) => (i.badge === undefined ? '' : `<em class="nv-badge${i.badge === '' ? ' nv-dot' : ''}"${i.badgeColor ? ` style="background:${esc(r.res.color(i.badgeColor))}"` : ''}>${esc(i.badge)}</em>`);

  function toolbar(el, node, { get, kids }) {
    const a = node.attrs;
    const title = node.hideTitle ? '' : this.res.string(a['app:title'] !== undefined ? a['app:title'] : get('title'));
    const sub = this.res.string(a['app:subtitle']);
    const nav = node.nav !== undefined ? node.nav : a['app:navigationIcon'];
    const tint = (k) => { const c = this.res.color(a[k]); return c ? ` style="color:${c}"` : ''; };
    if (/Dark/.test(get('theme') || '')) el.style.color = '#fff';
    if (/Toolbar\.Primary(?!Surface)|Toolbar\.PrimarySurface/.test(a['lab:look'] || a.style || '')) { el.style.background = 'var(--main-a)'; el.style.color = 'var(--on-main)'; }
    if (nav) el.insertAdjacentHTML('beforeend', `<button type="button" class="nv-nav"${ev({ type: 'nav' })}${tint('app:navigationIconTint')} aria-label="Navigate">${this.glyph(nav, true)}</button>`);
    if (title || sub) el.insertAdjacentHTML('beforeend', `<span class="nv-title${a['app:titleCentered'] === 'true' ? ' nv-mid' : ''}"><b${tint('app:titleTextColor')}>${esc(title)}</b>${sub ? `<small${tint('app:subtitleTextColor')}>${esc(sub)}</small>` : ''}</span>`);
    kids();
    const acts = this.actionButtons(node.menu || this.res.menuItems(a['app:menu']));
    if (acts) el.insertAdjacentHTML('beforeend', `<span class="nv-acts">${acts}</span>`);
  }

  function bar(el, node, rail) {
    const a = node.attrs;
    const items = node.menu || this.res.menuItems(a['app:menu']);
    const selected = node.selected !== undefined ? node.selected : items[0] && items[0].id;
    const mode = a['app:labelVisibilityMode'] || 'auto';
    el.classList.add('nv-bar', rail ? 'nv-rail' : 'nv-bottom');
    for (const i of items) {
      const on = i.id === selected;
      const c = (k) => this.res.color(a[k], 0, { checked: on, selected: on });
      const label = mode === 'labeled' || (mode === 'auto' && items.length <= 3) || (mode !== 'unlabeled' && on);
      const icon = c('app:itemIconTint');
      const text = c('app:itemTextColor');
      el.insertAdjacentHTML('beforeend', `<div class="nv-item${on ? ' nv-on' : ''}${i.enabled === false ? ' av-disabled' : ''}"${i.enabled === false ? '' : ev({ type: 'navItem', id: i.id })}><span class="nv-ic"${icon ? ` style="color:${icon}"` : ''}>${this.glyph(i.icon)}${badge(this, i)}</span>${label ? `<span class="nv-label"${text ? ` style="color:${text}"` : ''}>${esc(i.title)}</span>` : ''}</div>`);
    }
  }

  function sideMenu(el, node, { kids }) {
    const a = node.attrs;
    if (this.design && a['app:headerLayout']) el.appendChild(div('nv-head', esc(a['app:headerLayout'])));
    kids();
    const items = node.menu || this.res.menuItems(a['app:menu']);
    const list = div('nv-list');
    let group = items.length ? items[0].group : 0;
    const row = (i) => {
      const c = (k) => this.res.color(a[k], 0, { checked: i.checked, selected: i.checked });
      const g = this.glyph(i.icon);
      list.insertAdjacentHTML('beforeend', `<div class="nv-row${i.checked ? ' nv-on' : ''}${i.enabled === false ? ' av-disabled' : ''}"${i.enabled === false ? '' : ev({ type: 'navItem', id: i.id })}>${g ? `<span class="nv-ic" style="color:${c('app:itemIconTint') || 'inherit'}">${g}</span>` : ''}<span style="color:${c('app:itemTextColor') || 'inherit'}">${esc(i.title)}</span></div>`);
    };
    items.forEach((i, n) => {
      const sub = i.items && i.items.length;
      if (n && (i.group !== group || sub)) list.appendChild(div('nv-line'));
      group = i.group;
      if (sub) { list.appendChild(div('nv-sub', esc(i.title))); i.items.forEach(row); } else row(i);
    });
    el.appendChild(list);
  }

  function tabs(el, node) {
    const a = node.attrs;
    const list = node.tabs || node.children.map(c => ({ text: this.res.string(c.attrs['android:text']), icon: c.attrs['android:icon'] }));
    const at = node.selected || 0;
    const c = (k) => this.res.color(a[k]);
    el.classList.toggle('nv-scroll', a['app:tabMode'] === 'scrollable' || a['app:tabMode'] === 'auto');
    if (el.classList.contains('nv-scroll')) el.classList.add('av-scroll');
    const line = c('app:tabIndicatorColor');
    if (line) el.style.setProperty('--ind', line);
    const names = list.length || !this.design ? list : [{ text: 'Tab 1' }, { text: 'Tab 2' }, { text: 'Tab 3' }];
    if (/TabLayout\.(Colored|PrimarySurface)/.test(a['lab:look'] || a.style || '')) el.classList.add('nv-colored');
    names.forEach((t, i) => {
      const color = (i === at && c('app:tabSelectedTextColor')) || c('app:tabTextColor');
      el.insertAdjacentHTML('beforeend', `<div class="nv-tab${i === at ? ' nv-on' : ''}"${color ? ` style="color:${color}"` : ''}${ev({ type: 'tab', position: i })}>${this.glyph(t.icon)}${t.text ? `<span>${esc(t.text)}</span>` : ''}${badge(this, t)}</div>`);
    });
  }

  function pager(el, node, { kids }) {
    el.classList.add('av-pager');
    if (node.swipe) el.dataset.swipe = node.swipe;
    if (this.design && !node.children.length) el.innerHTML = '<span class="av-web">ViewPager</span>';
    kids();
  }

  const side = (n) => (/end|right/.test(n.attrs['android:layout_gravity'] || '') ? 'end' : /start|left/.test(n.attrs['android:layout_gravity'] || '') ? 'start' : '');
  function drawer(el, node, { kids }) {
    kids();
    const scrim = div('nv-scrim');
    scrim.dataset.ev = JSON.stringify({ type: 'drawer', open: '' });
    node.children.forEach((c, i) => {
      const s = side(c);
      if (!s) return;
      const d = el.children[i];
      const open = this.design ? c.attrs['tools:visibility'] === 'visible' : node.open === s;
      d.classList.add('nv-drawer', 'nv-' + s);
      d.classList.toggle('nv-shut', !open);
      if (c._w === 'match') d.style.width = 'calc(100% - 56px)';
      if (open && !this.design) el.insertBefore(scrim, null);
    });
    el.dataset.sides = node.children.map(side).filter(Boolean).join(' ');
    if (node.locked) el.dataset.locked = '1';
  }

  function coordinator(el, node, { kids }) {
    kids();
    const app = node.children.findIndex(c => this.tagOf(c) === 'AppBarLayout');
    el.style.gridTemplate = app < 0 ? 'minmax(0,1fr) / minmax(0,1fr)' : 'auto minmax(0,1fr) / minmax(0,1fr)';
    node.children.forEach((c, i) => {
      const b = c.attrs['app:layout_behavior'] || '';
      const k = el.children[i];
      if (app >= 0) k.style.gridArea = i === app ? '1 / 1' : /appbar_scrolling|ScrollingViewBehavior/.test(b) ? '2 / 1' : '1 / 1 / 3 / 2';
      if (i === app) k.style.zIndex = 1;
      if (/bottom_sheet_behavior|BottomSheetBehavior/.test(b)) {
        const state = c.attrs['lab:sheet'] || 'collapsed';
        const peek = this.res.dim(c.attrs['app:behavior_peekHeight']);
        k.classList.add('nv-sheet');
        k.dataset.sheet = state;
        k.style.alignSelf = 'end';
        if (state === 'collapsed') { k.style.height = (peek == null ? 72 : peek) + 'px'; k.style.overflow = 'hidden'; }
        if (state === 'half') k.style.maxHeight = '50%';
        if (state === 'hidden') k.classList.add('av-gone');
      }
      const anchor = (c.attrs['app:layout_anchor'] || '').replace(/^@\+?id\//, '');
      if (anchor) k.dataset.anchor = anchor;
    });
  }

  function chip(el, node, { get }) {
    this.textStyle(el, node, get);
    const a = node.attrs;
    const on = get('checked') === 'true';
    el.classList.add('av-click');
    el.classList.toggle('nv-on', on);
    const bg = this.res.color(a['app:chipBackgroundColor'], 0, { checked: on });
    if (bg) el.style.background = bg;
    const filter = /Filter/.test(a['lab:look'] || a.style || '');
    const mark = this.res.theme.kind === 'm3' ? filter : !/Choice/.test(a['lab:look'] || a.style || '');
    if (filter) el.classList.add('nv-filter');
    el.innerHTML = `${on && mark && a['app:checkedIconVisible'] !== 'false' ? '<span class="nv-ic nv-mark">✓</span>' : a['app:chipIcon'] ? `<span class="nv-ic">${this.glyph(a['app:chipIcon'], true)}</span>` : ''}<span class="av-text">${esc(this.res.string(get('text')))}</span>${a['app:closeIconEnabled'] === 'true' || a['app:closeIconVisible'] === 'true' ? `<span class="nv-x"${ev({ type: 'chipClose' })}>×</span>` : ''}`;
  }

  Renderer.widgets = {
    Toolbar: toolbar, MaterialToolbar: toolbar,
    BottomNavigationView(el, node) { bar.call(this, el, node, false); },
    NavigationRailView(el, node) { bar.call(this, el, node, true); },
    NavigationView: sideMenu,
    TabLayout: tabs,
    ViewPager: pager, ViewPager2: pager,
    DrawerLayout: drawer,
    CoordinatorLayout: coordinator,
    AppBarLayout(el, node, { get, kids }) {
      const { kind, dark, primary } = this.res.theme;
      if (kind !== 'm3' && !(kind === 'mc' && dark) && !/Surface/.test(node.attrs['lab:look'] || node.attrs.style || '')) el.style.background = primary;
      if (/Dark/.test(get('theme') || '')) el.style.color = '#fff';
      kids();
    },
    CollapsingToolbarLayout(el, node, { kids }) {
      kids();
      const bar = node.children.find(c => /Toolbar$/.test(this.tagOf(c)));
      const title = this.res.string(node.attrs['app:title'] || (bar && bar.attrs['app:title']));
      if (title && node.attrs['app:titleEnabled'] !== 'false') {
        const inner = bar && this.nodes.get(String(bar.key)).el.querySelector('.nv-title');
        if (inner) inner.style.visibility = 'hidden';
        el.appendChild(div('nv-big', esc(title)));
      }
    },
    SwipeRefreshLayout(el, node, { kids }) {
      el.dataset.refresh = '1';
      kids();
      if (node.refreshing) el.appendChild(div('nv-refresh', '<i class="av-spinner"></i>'));
    },
    Chip: chip,
    ChipGroup(el, node, { kids }) { kids(); },
    MaterialDivider(el, node) { const c = this.res.color(node.attrs['app:dividerColor']); if (c) el.style.background = c; }
  };

  /** Floating buttons that sit on the edge of another view. Runs when the sizes are known. */
  const solve = Renderer.prototype.solve;
  Renderer.prototype.solve = function (root) {
    solve.call(this, root);
    for (const el of root.querySelectorAll('[data-anchor]')) {
      const entry = [...this.nodes.values()].find(n => (n.node.attrs['android:id'] || '').replace(/^@\+?id\//, '') === el.dataset.anchor);
      const g = this.nodes.get(el.dataset.key).node.attrs['app:layout_anchorGravity'] || 'center';
      if (!entry) continue;
      const box = el.parentElement.getBoundingClientRect();
      const k = box.width / (el.parentElement.offsetWidth || 1) || 1;
      const t = entry.el.getBoundingClientRect();
      const m = 16;
      const x = /end|right/.test(g) ? (t.right - box.left) / k - el.offsetWidth - m : /start|left/.test(g) ? (t.left - box.left) / k + m : ((t.left + t.right) / 2 - box.left) / k - el.offsetWidth / 2;
      const y = (/bottom/.test(g) ? t.bottom : /top/.test(g) ? t.top : (t.top + t.bottom) / 2) - box.top;
      Object.assign(el.style, { position: 'absolute', left: x + 'px', top: y / k - el.offsetHeight / 2 + 'px', margin: 0, zIndex: 2 });
    }
  };
  window.StudioWidgets = { side, num };
})();
