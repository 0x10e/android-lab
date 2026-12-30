/* Start page, project wizard, Search Everywhere and the settings dialog. */
(function () {
  'use strict';
  const { prefs, savePrefs, DEFAULTS, L, api, errorText, saveAs } = window.StudioCore;
  const { icon, el, menu, dialog, confirm, toast, esc } = window.StudioUI;
  const { base, dirOf, fileIcon } = window.StudioTools;

  /* ---------- start page ---------- */
  const Welcome = {
    render(app, host) {
      const list = app.projects;
      host.innerHTML = `<div class="wl">
        <aside class="wl-side"><h1>${L('Android uygulamanı tarayıcıda yap', 'Build your Android app in the browser')}</h1>
          <p>${L('Ekranı sürükleyerek tasarla, Java yaz, sanal telefonda dene, sonra APK olarak telefona yükle.', 'Drag views to design a screen, write Java, try it on the virtual phone, then install the APK.')}</p>
          <button type="button" class="st-btn st-primary wl-big" data-a="new">${icon('plus')}${L('Yeni proje', 'New project')}</button>
          <button type="button" class="st-btn wl-big" data-a="open">${icon('folder')}${L('Klasör aç', 'Open a folder')}</button>
          ${app.lessons ? `<button type="button" class="st-btn wl-big" data-a="example">${icon('book')}${L('Ders örneğinden başla', 'Start from a lesson example')}</button>` : ''}
          <dl class="wl-tools">${[['JDK', app.tools.jdk, L('Kod denetimi ve çalıştırma', 'Checking and running code')], ['Android SDK', app.tools.sdk, app.tools.sdk ? app.tools.platform : L('APK derlemek için gerekir', 'Needed to build APKs')], ['adb', app.tools.adb, L('Gerçek telefona yükleme', 'Installing on a real phone')]].map(([n, ok, t]) => `<div class="${ok ? 'wl-ok' : 'wl-no'}"><dt>${n}</dt><dd>${esc(t)}</dd></div>`).join('')}</dl></aside>
        <section class="wl-main"><header><h2>${L('Projeler', 'Projects')}</h2>${list.length > 5 ? `<label class="tw-search">${icon('search', 13)}<input type="search" placeholder="${L('Proje ara', 'Search projects')}" aria-label="${L('Proje ara', 'Search projects')}"></label>` : ''}</header><div class="wl-list"></div></section></div>`;
      const box = host.querySelector('.wl-list');
      const draw = (q = '') => {
        const hit = list.filter(p => (p.name + p.packageName).toLowerCase().includes(q.toLowerCase()));
        box.innerHTML = hit.map(p => `<div class="wl-item" data-id="${p.id}"><button type="button" class="wl-open"><span class="wl-ic">${esc((p.name || '?')[0].toUpperCase())}</span><span><b>${esc(p.name)}</b><small>${esc(p.packageName)}${p.own ? '' : ` · ${L('dış klasör', 'external folder')}`}</small></span><time>${esc(ago(p.opened))}</time></button><button type="button" class="st-ib" data-more aria-label="${L('Seçenekler', 'Options')}">${icon('more')}</button></div>`).join('') || (list.length ? `<p class="tw-empty">${L('Eşleşen proje yok', 'No matching projects')}</p>` : `<div class="wl-none"><p>${L('Henüz projen yok. Hazır bir şablonla başla:', 'No projects yet. Start with a template:')}</p><div class="wl-tpl">${app.templates.map(t => card(t)).join('')}</div></div>`);
      };
      draw();
      const s = host.querySelector('input[type=search]');
      if (s) s.addEventListener('input', () => draw(s.value));
      host.querySelector('.wl').addEventListener('click', (e) => {
        const a = e.target.closest('[data-a]');
        if (a) { if (a.dataset.a === 'new') Welcome.wizard(app); if (a.dataset.a === 'open') Welcome.openFolder(app); if (a.dataset.a === 'example') Welcome.examples(app); return; }
        const t = e.target.closest('[data-tpl]');
        if (t) { Welcome.wizard(app, { template: t.dataset.tpl }); return; }
        const i = e.target.closest('[data-id]');
        if (!i) return;
        const p = list.find(x => x.id === i.dataset.id);
        if (e.target.closest('[data-more]')) {
          menu(0, 0, [
            { label: L('Aç', 'Open'), run: () => app.load(p.id) }, { label: L('Klasör yolunu kopyala', 'Copy folder path'), run: () => navigator.clipboard.writeText(p.dir) }, '-',
            p.own ? { label: L('Projeyi sil…', 'Delete project…'), danger: true, run: async () => {
              if (!(await confirm({ title: L('Projeyi sil', 'Delete project'), text: L(`"${p.name}" silinsin mi? Bir kopyası .cache/studio/trash klasöründe saklanır.`, `Delete "${p.name}"? A copy is kept in .cache/studio/trash.`), ok: L('Sil', 'Delete'), cancel: L('Vazgeç', 'Cancel'), danger: true }))) return;
              try { await api('trashProject', { id: p.id }); await app.refreshState(); app.showWelcome(); } catch (x) { toast(errorText(x), 'error'); }
            } } : { label: L('Listeden kaldır', 'Remove from the list'), run: async () => { await api('forget', { id: p.id }).catch(() => {}); await app.refreshState(); app.showWelcome(); } }
          ], { anchor: e.target.closest('[data-more]') });
        } else app.load(p.id);
      });
    },

    wizard(app, { template = 'empty', exampleId = '', name = '', source = null } = {}) {
      const pkg = (n) => 'com.' + (prefs.company || L('ornek', 'example')) + '.' + (slug(n) || L('uygulamam', 'myapp'));
      const first = name || L('Uygulamam', 'My App');
      const body = el(`<div class="wz">${exampleId ? '' : `<div class="wl-tpl" role="radiogroup" aria-label="${L('Şablon', 'Template')}">${app.templates.map(t => card(t, t.id === template)).join('')}</div>`}
        <div class="wz-form"><label class="st-field"><span>${L('Uygulama adı', 'Application name')}</span><input type="text" data-k="name" value="${esc(first)}" maxlength="60" autofocus></label>
        <label class="st-field"><span>${L('Paket adı', 'Package name')}</span><input type="text" data-k="pkg" value="${esc(pkg(first))}" spellcheck="false"></label>
        <label class="st-field"><span>${L('En düşük Android sürümü', 'Minimum Android version')}</span><select data-k="min">${[[21, '5.0'], [23, '6.0'], [24, '7.0'], [26, '8.0'], [28, '9'], [29, '10'], [31, '12'], [33, '13'], [34, '14']].map(([a, v]) => `<option value="${a}" ${a === 24 ? 'selected' : ''}>API ${a} (Android ${v})</option>`).join('')}</select></label></div></div>`);
      let touched = false;
      const k = (n) => body.querySelector(`[data-k=${n}]`);
      k('pkg').addEventListener('input', () => { touched = true; });
      k('name').addEventListener('input', () => { if (!touched) k('pkg').value = pkg(k('name').value); });
      body.addEventListener('click', (e) => { const t = e.target.closest('[data-tpl]'); if (t) { template = t.dataset.tpl; body.querySelectorAll('[data-tpl]').forEach(x => { x.classList.toggle('st-on', x === t); x.setAttribute('aria-checked', String(x === t)); }); } });
      dialog({
        title: exampleId ? L('Örnekten proje oluştur', 'Create a project from the example') : L('Yeni proje', 'New project'), body, wide: !exampleId,
        actions: [{ label: L('Vazgeç', 'Cancel') }, { label: L('Oluştur', 'Create'), primary: true, run: async (d) => {
          try {
            const packageName = k('pkg').value.trim();
            const r = await api('create', { appName: k('name').value, packageName, minSdk: Number(k('min').value), template: exampleId ? 'example' : template, exampleId: exampleId || undefined, source: source || undefined, lang: prefs.lang });
            const m = /^com\.([a-z][a-z0-9_]*)\./.exec(packageName);
            if (m) { prefs.company = m[1]; savePrefs(); }
            await app.refreshState();
            await app.load(r.id);
            return true;
          } catch (e) { d.error(errorText(e)); return false; }
        } }]
      });
    },
    openFolder(app) {
      dialog({
        title: L('Klasör aç', 'Open a folder'), body: `<label class="st-field"><span>${L('Android proje klasörünün tam yolu', 'Full path of an Android project')}</span><input type="text" spellcheck="false" autofocus></label><p class="st-hint">${L('Android Studio projeleri de açılır. Dosyalar yerinde kalır, değişiklikler doğrudan o klasöre yazılır.', 'Android Studio projects work too. Files stay where they are and changes are written to that folder.')}</p>`,
        actions: [{ label: L('Vazgeç', 'Cancel') }, { label: L('Aç', 'Open'), primary: true, run: async (d) => { try { const r = await api('open', { dir: d.$('input').value }); await app.refreshState(); await app.load(r.id); return true; } catch (e) { d.error(errorText(e)); return false; } } }]
      });
    },
    async examples(app) {
      let list;
      try { list = (await api('examples')).examples; } catch (_) { toast(L('Örnekler alınamadı', 'Could not load the examples'), 'error'); return; }
      const body = el(`<div class="rp"><input type="search" placeholder="${L('Örnek ara', 'Search examples')}" autofocus><div class="rp-list"></div></div>`);
      const draw = () => { const q = body.querySelector('input').value.toLocaleLowerCase('tr'); body.querySelector('.rp-list').innerHTML = list.filter(e => (e.title + e.unit).toLocaleLowerCase('tr').includes(q)).map(e => `<button type="button" data-v="${esc(e.id)}"><b>${esc(e.title)}</b><small>${esc(e.unit)}</small></button>`).join('') || `<p class="tw-empty">${L('Sonuç yok', 'No results')}</p>`; };
      body.querySelector('input').addEventListener('input', draw);
      draw();
      const d = dialog({ title: L('Ders örneğinden başla', 'Start from a lesson example'), body, wide: true });
      body.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) { d.close(); const x = list.find(q => q.id === b.dataset.v); Welcome.wizard(app, { exampleId: x.id, name: x.title.replace(/^[\d.\-–\s]+/, '').slice(0, 40) }); } });
    }
  };
  const card = (t, on) => { const [name, text] = prefs.lang === 'en' ? t.en : t.tr; const ic = { empty: 'file', login: 'pin', calculator: 'resources', timer: 'history', multiscreen: 'split', notes: 'todo', database: 'database', material: 'design', sections: 'split' }[t.id] || 'file'; return `<button type="button" class="tpl${on ? ' st-on' : ''}" data-tpl="${t.id}" role="radio" aria-checked="${Boolean(on)}">${icon(ic, 22)}<b>${esc(name)}</b><small>${esc(text)}</small></button>`; };
  const slug = (s) => s.toLocaleLowerCase('tr').replace(/[ığüşöç]/g, c => ({ ı: 'i', ğ: 'g', ü: 'u', ş: 's', ö: 'o', ç: 'c' }[c])).replace(/[^a-z0-9]/g, '').replace(/^\d+/, '');
  function ago(t) {
    const m = Math.round((Date.now() - t) / 60000);
    const f = new Intl.RelativeTimeFormat(prefs.lang === 'en' ? 'en' : 'tr', { numeric: 'auto' });
    return m < 1 ? L('şimdi', 'now') : m < 60 ? f.format(-m, 'minute') : m < 1440 ? f.format(-Math.round(m / 60), 'hour') : f.format(-Math.round(m / 1440), 'day');
  }

  /* ---------- search everywhere ---------- */
  const Search = {
    open(app, mode) {
      const open = document.querySelector('.se');
      if (open) open.close();
      const tabs = [['all', L('Tümü', 'All')], ['files', L('Dosyalar', 'Files')], ['symbols', L('Sınıf ve metotlar', 'Classes and methods')], ['resources', L('Kaynaklar', 'Resources')], ['actions', L('Komutlar', 'Actions')]];
      const d = document.createElement('dialog');
      d.className = 'st-dialog se';
      d.innerHTML = `<div class="se-tabs">${tabs.map(([id, n]) => `<button type="button" data-t="${id}">${n}</button>`).join('')}</div><label class="se-in">${icon('search')}<input type="text" spellcheck="false" autocomplete="off" placeholder="${L('Dosya, sınıf, kaynak veya komut yaz', 'Type a file, class, resource or command')}" aria-label="${L('Ara', 'Search')}"></label><div class="se-list" role="listbox"></div>`;
      document.body.appendChild(d);
      d.showModal();
      const input = d.querySelector('input');
      const list = d.querySelector('.se-list');
      let items = [];
      let sel = 0;
      const all = this.index(app);
      const draw = () => {
        const q = input.value.trim();
        d.querySelectorAll('[data-t]').forEach(b => b.classList.toggle('st-on', b.dataset.t === (mode === 'recent' ? 'all' : mode)));
        if (!q && (mode === 'all' || mode === 'recent')) { const r = app.recent.filter(p => app.ws.files.has(p) && p !== app.activePath).map(p => all.find(i => i.path === p && i.type === 'files')).filter(Boolean); items = mode === 'recent' || r.length ? r : all.filter(i => i.type === 'actions').slice(0, 12); } else {
          const l = q.toLocaleLowerCase('tr');
          const score = (i) => { const t = i.label.toLocaleLowerCase('tr'); const n = t.indexOf(l); return n === 0 ? 0 : n > 0 ? 1 : window.StudioFuzzy(i.label, q) ? 2 : (i.detail || '').toLocaleLowerCase('tr').includes(l) ? 3 : 9; };
          items = all.filter(i => mode === 'all' || mode === 'recent' || i.type === mode).map(i => [score(i), i]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || a[1].label.length - b[1].label.length).slice(0, 60).map(x => x[1]);
        }
        sel = 0;
        list.innerHTML = items.map((i, k) => `<div role="option" class="se-item${k ? '' : ' st-on'}" data-i="${k}">${i.icon ? icon(i.icon, 15) : '<span class="se-no"></span>'}<b>${esc(i.label)}</b><small>${esc(i.detail || '')}</small>${i.key ? `<kbd>${esc(i.key)}</kbd>` : ''}</div>`).join('') || `<p class="tw-empty">${L('Sonuç yok', 'No results')}</p>`;
      };
      const move = (n) => { if (!items.length) return; sel = (sel + n + items.length) % items.length; list.querySelectorAll('.st-on').forEach(x => x.classList.remove('st-on')); list.children[sel].classList.add('st-on'); list.children[sel].scrollIntoView({ block: 'nearest' }); };
      const go = () => { const i = items[sel]; d.close(); if (i) i.run(); };
      d.addEventListener('close', () => d.remove());
      d.addEventListener('pointerdown', (e) => { if (e.target === d) d.close(); });
      d.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
        if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
        if (e.key === 'Enter') { e.preventDefault(); go(); }
        if (e.key === 'Tab') { e.preventDefault(); const ids = tabs.map(t => t[0]); mode = ids[(ids.indexOf(mode === 'recent' ? 'all' : mode) + (e.shiftKey ? ids.length - 1 : 1)) % ids.length]; draw(); }
      });
      d.querySelector('.se-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (b) { mode = b.dataset.t; draw(); input.focus(); } });
      list.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) { sel = Number(b.dataset.i); go(); } });
      input.addEventListener('input', draw);
      draw();
      input.focus();
    },
    index(app) {
      const ws = app.ws;
      const out = [];
      if (ws.project) {
        for (const f of ws.files.values()) out.push({ type: 'files', path: f.path, label: base(f.path), detail: dirOf(f.path), icon: fileIcon(f.path, ws), run: () => app.open(f.path) });
        for (const f of ws.javaFiles()) {
          for (const m of f.text.matchAll(/\b(class|interface|enum)\s+(\w+)|(?:public|private|protected|static|final|\s)\s+[\w<>\[\].]+\s+(\w+)\s*\([^;{})]*\)\s*(?:throws\s+[\w.,\s]+)?\{/g)) {
            const n = m[2] || m[3];
            if (!n || window.StudioSyntax.KEYWORDS.has(n)) continue;
            const s = m.index + (m[2] ? m[0].length - n.length : m[0].indexOf(n + (/\w\s+\(/.test(m[0]) ? '' : '(')));
            out.push({ type: 'symbols', label: n + (m[2] ? '' : '()'), detail: base(f.path), icon: m[2] ? 'java' : 'code', run: () => app.open(f.path, { start: s, end: s + n.length }) });
          }
        }
        for (const [k] of ws.res.where) { const [t, ...n] = k.split('/'); out.push({ type: 'resources', label: n.join('/'), detail: `@${t}/${n.join('/')}`, icon: 'resources', run: () => app.openResource(t, n.join('/')) }); }
      }
      for (const c of app.commands) if (app.enabled(c)) out.push({ type: 'actions', label: c.title, detail: '', icon: c.icon, key: app.keyOf(c.id).replace('Arrow', ''), run: () => app.run(c.id) });
      for (const p of app.projects || []) if (!ws.project || p.id !== ws.project.id) out.push({ type: 'actions', label: p.name, detail: L('Projeyi aç', 'Open project'), icon: 'folder', run: () => app.load(p.id) });
      return out;
    }
  };

  /* ---------- settings ---------- */
  const Settings = {
    open(app, page = 'look') {
      const pages = [['look', L('Görünüm', 'Appearance')], ['editor', L('Editör', 'Editor')], ['layout', L('Pencere düzeni', 'Window layout')], ['toolbar', L('Araç çubuğu', 'Toolbar')], ['keys', L('Kısayollar', 'Shortcuts')], ['behaviour', L('Kaydetme ve çalıştırma', 'Saving and running')], ['tools', L('Araçlar', 'Tools')]];
      const body = el(`<div class="sg"><nav>${pages.map(([id, n]) => `<button type="button" data-g="${id}">${n}</button>`).join('')}</nav><div class="sg-page"></div></div>`);
      const box = body.querySelector('.sg-page');
      const show = (id) => { page = id; body.querySelectorAll('[data-g]').forEach(b => b.classList.toggle('st-on', b.dataset.g === id)); box.replaceChildren(this[id](app, () => show(id))); box.scrollTop = 0; };
      body.querySelector('nav').addEventListener('click', (e) => { const b = e.target.closest('[data-g]'); if (b) show(b.dataset.g); });
      dialog({ title: L('Ayarlar', 'Settings'), body, wide: true, cls: 'sg-dialog' });
      show(page);
    },
    save(app) { savePrefs(); app.look(); app.status(); },

    look(app) {
      const p = el('<div></div>');
      const seg = (title, key, opts, reload) => {
        const r = el(`<div class="sg-row"><span>${title}</span><div class="sg-seg">${opts.map(([v, n]) => `<button type="button" data-v="${v}" class="${prefs[key] === v ? 'st-on' : ''}">${n}</button>`).join('')}</div></div>`);
        r.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (!b) return; prefs[key] = b.dataset.v; r.querySelectorAll('button').forEach(x => x.classList.toggle('st-on', x === b)); this.save(app); if (reload) app.ws.saveAll().then(() => location.reload()); });
        return r;
      };
      p.append(
        seg(L('Dil', 'Language'), 'lang', [['tr', 'Türkçe'], ['en', 'English']], true),
        seg(L('Tema', 'Theme'), 'theme', [['graphite', L('Grafit', 'Graphite')], ['darcula', 'Darcula'], ['midnight', L('Gece', 'Midnight')], ['paper', L('Açık', 'Light')]])
      );
      const acc = el(`<div class="sg-row"><span>${L('Vurgu rengi', 'Accent colour')}</span><div class="sg-acc">${[['emerald', '#2bd987'], ['sky', '#4da6ff'], ['amber', '#f3bb52'], ['coral', '#f46b6e'], ['teal', '#2dd4bf']].map(([v, c]) => `<button type="button" data-v="${v}" style="--c:${c}" class="${prefs.accent === v ? 'st-on' : ''}" aria-label="${v}"></button>`).join('')}<label title="${L('Özel renk', 'Custom colour')}" class="${/^#/.test(prefs.accent) ? 'st-on' : ''}"><input type="color" value="${/^#/.test(prefs.accent) ? prefs.accent : '#a78bfa'}">${icon('plus', 13)}</label></div></div>`);
      acc.addEventListener('click', (e) => { const b = e.target.closest('[data-v]'); if (b) { prefs.accent = b.dataset.v; acc.querySelectorAll('.st-on').forEach(x => x.classList.remove('st-on')); b.classList.add('st-on'); this.save(app); } });
      acc.querySelector('input').addEventListener('input', (e) => { prefs.accent = e.target.value; acc.querySelectorAll('.st-on').forEach(x => x.classList.remove('st-on')); e.target.parentElement.classList.add('st-on'); this.save(app); });
      p.append(acc, seg(L('Köşeler', 'Corners'), 'corners', [['sharp', L('Keskin', 'Sharp')], ['squircle', L('Yumuşak', 'Smooth')], ['soft', L('Yuvarlak', 'Round')]]), seg(L('Sıklık', 'Density'), 'density', [['compact', L('Sıkışık', 'Compact')], ['normal', L('Normal', 'Normal')], ['cozy', L('Geniş', 'Comfortable')]]));
      p.append(num(app, L('Arayüz yazı boyutu', 'Interface text size'), prefs, 'uiSize', 11, 18), text(app, L('Arayüz yazı tipi', 'Interface font'), prefs, 'uiFont', 'IBM Plex Sans', ['IBM Plex Sans', 'Segoe UI', 'Inter', 'Roboto', 'Verdana']));
      p.append(this.transfer(app));
      return p;
    },
    transfer(app) {
      const r = el(`<div class="sg-row"><span>${L('Ayar dosyası', 'Settings file')}</span><div class="sg-btns"><button type="button" class="st-btn" data-a="out">${L('Dışa aktar', 'Export')}</button><button type="button" class="st-btn" data-a="in">${L('İçe aktar', 'Import')}</button><button type="button" class="st-btn" data-a="reset">${L('Sıfırla', 'Reset')}</button></div></div>`);
      r.addEventListener('click', async (e) => {
        const a = e.target.closest('[data-a]');
        if (!a) return;
        if (a.dataset.a === 'out') { const { session, breakpoints, ...rest } = prefs; saveAs('studio-ayarlar.json', JSON.stringify(rest, null, 2)); }
        if (a.dataset.a === 'in') {
          const i = el('<input type="file" accept=".json" hidden>');
          i.addEventListener('change', async () => {
            try { const d = JSON.parse(await i.files[0].text()); for (const k of Object.keys(DEFAULTS)) if (k in d && k !== 'session' && k !== 'breakpoints' && (DEFAULTS[k] === null || typeof d[k] === typeof DEFAULTS[k])) prefs[k] = d[k]; savePrefs(); await app.ws.saveAll(); location.reload(); } catch (_) { toast(L('Bu bir ayar dosyası değil', 'This is not a settings file'), 'error'); }
          });
          i.click();
        }
        if (a.dataset.a === 'reset' && await confirm({ title: L('Ayarları sıfırla', 'Reset settings'), text: L('Görünüm, kısayol ve pencere düzeni ilk haline döner. Projelerin değişmez.', 'Appearance, shortcuts and window layout return to their defaults. Your projects do not change.'), ok: L('Sıfırla', 'Reset'), cancel: L('Vazgeç', 'Cancel') })) { const { session, breakpoints, lang } = prefs; Object.assign(prefs, JSON.parse(JSON.stringify(DEFAULTS)), { session, breakpoints, lang }); savePrefs(); await app.ws.saveAll(); location.reload(); }
      });
      return r;
    },
    editor(app) {
      const p = el('<div></div>');
      const e = prefs.editor;
      const scheme = el(`<div class="sg-row"><span>${L('Renk şeması', 'Colour scheme')}</span><select>${[['auto', L('Temaya uy', 'Match theme')], ['darcula', 'Darcula'], ['light', 'IntelliJ Light'], ['monokai', 'Monokai'], ['ocean', 'Ocean'], ['contrast', L('Yüksek karşıtlık', 'High contrast')]].map(([v, n]) => `<option value="${v}" ${prefs.scheme === v ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`);
      const demo = el(`<pre class="sg-demo">${window.StudioSyntax.highlight('// Düğmeye basınca\npublic void selamla(View view) {\n    String ad = editText.getText().toString();\n    int sayi = 42;\n    if (ad.isEmpty()) return;\n    textView.setText("Merhaba " + ad);\n}', 'java')}</pre>`);
      scheme.querySelector('select').addEventListener('change', (x) => { prefs.scheme = x.target.value; this.save(app); });
      p.append(scheme, demo, text(app, L('Yazı tipi', 'Font'), prefs, 'editorFont', 'JetBrains Mono', ['JetBrains Mono', 'Cascadia Code', 'Fira Code', 'Consolas', 'Courier New']), num(app, L('Yazı boyutu', 'Font size'), e, 'fontSize', 9, 32), num(app, L('Satır yüksekliği', 'Line height'), e, 'lineHeight', 1.2, 2.2, 0.1), num(app, L('Sekme genişliği', 'Tab size'), e, 'tabSize', 2, 8));
      for (const [k, t] of [['autoPopup', L('Yazarken önerileri göster', 'Show suggestions while typing')], ['autoClose', L('Parantez ve tırnakları otomatik kapat', 'Close brackets and quotes automatically')], ['hoverDocs', L('Fareyle üzerine gelince bilgi göster', 'Show information on hover')], ['highlightLine', L('Geçerli satırı vurgula', 'Highlight the current line')], ['guides', L('Girinti çizgileri', 'Indent guides')], ['showWhitespace', L('Boşlukları göster', 'Show whitespace')], ['ligatures', L('Yazı tipi bağları (->, !=)', 'Font ligatures (->, !=)')]]) p.append(check(app, t, e, k));
      return p;
    },
    layout(app) {
      const p = el(`<div><p class="st-hint">${L('Araç pencerelerini kenardaki simgesinden veya başlığından tutup istediğin kenara sürükleyebilirsin. Aralarındaki çizgiler boyutu değiştirir; çift tıklama ilk boyuta döner.', 'Drag a tool window by its side icon or its title to any edge. Drag the lines between windows to resize them; double-click to restore the default size.')}</p><div class="sg-presets"></div></div>`);
      const draw = { classic: [1, 1, 1], code: [1, 0, 1], design: [0, 0, 0], phone: [0, 1, 1] };
      for (const [id, [l, r, b]] of Object.entries(draw)) {
        const c = app.command('layout.' + id);
        const x = el(`<button type="button"><svg viewBox="0 0 60 40" width="96" height="64" aria-hidden="true"><rect x="1" y="1" width="58" height="38" rx="4"/>${l ? '<path d="M14 1v38"/>' : ''}${r ? '<path d="M46 1v38"/>' : ''}${b ? `<path d="M${l ? 14 : 1} 28h${(r ? 46 : 59) - (l ? 14 : 1)}"/>` : ''}</svg><span>${esc(c.title.replace(/^.*?: /, ''))}</span></button>`);
        x.disabled = !app.ws.project;
        x.addEventListener('click', () => c.run());
        p.querySelector('.sg-presets').appendChild(x);
      }
      const lab = check(app, L('Kenar düğmelerinde ad göster', 'Show names on the side buttons'), app.dock.state, 'labels');
      lab.addEventListener('change', () => { app.dock.apply(); app.dock.save(); });
      p.append(lab);
      return p;
    },
    toolbar(app) {
      let ids = (prefs.toolbar || window.StudioApp.TOOLBAR).slice();
      const p = el(`<div class="sg-tb"><p class="st-hint">${L('Sıralamak için sürükle. Alttaki listeden komut ekle.', 'Drag to reorder. Add commands from the list below.')}</p><div class="sg-tbnow"></div><div class="sg-btns"><button type="button" class="st-btn" data-a="sep">${L('Ayırıcı ekle', 'Add separator')}</button><button type="button" class="st-btn" data-a="reset">${L('İlk hali', 'Default')}</button></div><div class="sg-tball"></div></div>`);
      const now = p.querySelector('.sg-tbnow');
      const save = () => { prefs.toolbar = ids; savePrefs(); app.drawToolbar(); draw(); };
      const draw = () => {
        now.innerHTML = ids.map((id, i) => { const c = app.command(id); return `<div data-i="${i}">${icon('grip', 13)}${id === '|' ? `<span>${L('ayırıcı', 'separator')}</span>` : `${icon(c.icon || 'more', 15)}<span>${esc(c.title)}</span>`}<button type="button" class="st-ib" data-x aria-label="${L('Kaldır', 'Remove')}">${icon('close', 12)}</button></div>`; }).join('');
        p.querySelector('.sg-tball').innerHTML = app.commands.filter(c => c.icon && !ids.includes(c.id)).map(c => `<button type="button" data-id="${c.id}">${icon(c.icon, 15)}<span>${esc(c.title)}</span></button>`).join('');
      };
      now.addEventListener('pointerdown', (e) => {
        const r = e.target.closest('[data-i]');
        if (!r || e.target.closest('[data-x]')) return;
        let i = Number(r.dataset.i);
        const move = (ev) => { const o = document.elementFromPoint(ev.clientX, ev.clientY); const t = o && o.closest('.sg-tbnow [data-i]'); if (!t || Number(t.dataset.i) === i) return; const j = Number(t.dataset.i); ids.splice(j, 0, ids.splice(i, 1)[0]); i = j; draw(); now.children[i].classList.add('st-on'); };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', () => { window.removeEventListener('pointermove', move); save(); }, { once: true });
      });
      p.addEventListener('click', (e) => {
        const x = e.target.closest('[data-x]');
        const id = e.target.closest('[data-id]');
        const a = e.target.closest('[data-a]');
        if (x) { ids.splice(Number(x.parentElement.dataset.i), 1); save(); } else if (id) { ids.push(id.dataset.id); save(); } else if (a) { if (a.dataset.a === 'sep') ids.push('|'); else ids = window.StudioApp.TOOLBAR.slice(); save(); }
      });
      draw();
      return p;
    },
    keys(app, again) {
      const p = el(`<div class="sg-keys"><div class="sg-kbar"><label class="tw-search">${icon('search', 13)}<input type="search" placeholder="${L('Komut veya tuş ara', 'Search by command or key')}"></label><button type="button" class="st-btn" data-reset>${L('Tümünü sıfırla', 'Reset all')}</button></div><div class="sg-klist"></div></div>`);
      const list = p.querySelector('.sg-klist');
      const q = p.querySelector('input');
      const draw = () => {
        const s = q.value.toLocaleLowerCase('tr');
        const count = {};
        for (const c of app.commands) { const k = app.keyOf(c.id); if (k) count[k] = (count[k] || 0) + 1; }
        list.innerHTML = app.commands.filter(c => (c.title + ' ' + app.keyOf(c.id)).toLocaleLowerCase('tr').includes(s)).map(c => { const k = app.keyOf(c.id); return `<div><span>${esc(c.title)}</span><button type="button" data-id="${c.id}" class="${count[k] > 1 ? 'sg-dup' : ''}" title="${count[k] > 1 ? L('Bu tuş birden çok komutta', 'This key is used twice') : L('Değiştirmek için tıkla', 'Click to change')}">${k ? `<kbd>${esc(k.replace('Arrow', ''))}</kbd>` : `<em>${L('yok', 'none')}</em>`}</button>${prefs.keymap[c.id] !== undefined ? `<button type="button" class="st-ib" data-un="${c.id}" title="${L('İlk hali', 'Default')}">${icon('undo', 13)}</button>` : '<i></i>'}</div>`; }).join('');
      };
      q.addEventListener('input', draw);
      p.querySelector('[data-reset]').addEventListener('click', () => { prefs.keymap = {}; savePrefs(); app.drawToolbar(); again(); });
      list.addEventListener('click', (e) => {
        const u = e.target.closest('[data-un]');
        if (u) { delete prefs.keymap[u.dataset.un]; savePrefs(); app.drawToolbar(); draw(); return; }
        const b = e.target.closest('[data-id]');
        if (!b) return;
        b.innerHTML = `<em>${L('Tuşa bas… (Esc: vazgeç, Sil: kaldır)', 'Press keys… (Esc cancels, Delete clears)')}</em>`;
        b.focus();
        const key = (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (ev.key === 'Escape') { stop(); return; }
          if (ev.key === 'Delete' && !ev.ctrlKey && !ev.altKey) { prefs.keymap[b.dataset.id] = ''; stop(); return; }
          const n = app.keyName(ev);
          if (!n || (!/^(Ctrl|Alt)\+/.test(n) && !/F\d+$/.test(n))) return;
          prefs.keymap[b.dataset.id] = n;
          stop();
        };
        const stop = () => { b.removeEventListener('keydown', key, true); b.removeEventListener('blur', stop); savePrefs(); app.drawToolbar(); draw(); };
        b.addEventListener('keydown', key, true);
        b.addEventListener('blur', stop);
      });
      draw();
      return p;
    },
    behaviour(app) {
      const p = el('<div></div>');
      p.append(
        check(app, L('Otomatik kaydet', 'Save automatically'), prefs, 'autosave', L('Yazmayı bıraktıktan kısa süre sonra', 'Shortly after you stop typing')),
        check(app, L('Ctrl+S ile kodu biçimlendir', 'Reformat on Ctrl+S'), prefs, 'formatOnSave', L('Hata varsa atlanır', 'Skipped when the file has errors')),
        check(app, L('Ctrl+S ile importları düzenle', 'Optimise imports on Ctrl+S'), prefs, 'importsOnSave'),
        check(app, L('Kaydedince uygulamayı yeniden başlat', 'Restart the app after saving'), prefs, 'liveRun', L('Sanal telefon açıkken ve kodda hata yokken', 'While the virtual phone runs and the code has no errors'))
      );
      return p;
    },
    tools(app, again) {
      const t = app.tools;
      const p = el(`<div><dl class="st-dl"><dt>JDK</dt><dd>${esc(t.jdkPath || L('bulunamadı', 'not found'))}</dd><dt>Android SDK</dt><dd>${t.sdk ? `${esc(t.platform)} · build-tools ${esc(t.buildTools || '-')}` : L('bulunamadı', 'not found')}</dd><dt>adb</dt><dd>${t.adb ? L('var', 'available') : L('bulunamadı', 'not found')}</dd><dt>${L('Emülatör', 'Emulator')}</dt><dd>${t.emulator ? L('var', 'available') : L('bulunamadı', 'not found')}</dd><dt>${L('Proje klasörü', 'Projects folder')}</dt><dd>${esc(app.projectsDir)}</dd></dl><p class="st-hint">${L('Kod denetimi ve sanal telefon için yalnızca JDK gerekir. APK için Android SDK platform ve build-tools, gerçek telefon için platform-tools (adb) gerekir. Android Studio programı gerekmez.', 'Code checking and the virtual phone only need a JDK. APKs need the Android SDK platform and build-tools, and a real phone needs platform-tools (adb). The Android Studio program itself is not needed.')}</p><button type="button" class="st-btn">${icon('refresh', 14)} ${L('Yeniden tara', 'Rescan')}</button></div>`);
      p.querySelector('button').addEventListener('click', async (e) => { e.currentTarget.disabled = true; try { await api('rescanTools'); await app.refreshState(); app.status(); } catch (x) { toast(errorText(x), 'error'); } again(); });
      return p;
    }
  };
  function check(app, label, obj, key, hint = '') {
    const r = el(`<label class="sg-row sg-check"><span>${esc(label)}${hint ? `<small>${esc(hint)}</small>` : ''}</span><input type="checkbox" ${obj[key] ? 'checked' : ''}></label>`);
    r.querySelector('input').addEventListener('change', (e) => { obj[key] = e.target.checked; Settings.save(app); });
    return r;
  }
  function num(app, label, obj, key, min, max, step = 1) {
    const r = el(`<label class="sg-row"><span>${esc(label)}</span><span class="sg-num"><input type="range" min="${min}" max="${max}" step="${step}" value="${obj[key]}"><output>${obj[key]}</output></span></label>`);
    r.querySelector('input').addEventListener('input', (e) => { obj[key] = Number(e.target.value); r.querySelector('output').textContent = e.target.value; Settings.save(app); });
    return r;
  }
  function text(app, label, obj, key, placeholder, options) {
    const id = 'dl-' + key;
    const r = el(`<label class="sg-row"><span>${esc(label)}</span><span><input type="text" list="${id}" value="${esc(obj[key])}" placeholder="${esc(placeholder)}"><datalist id="${id}">${options.map(o => `<option value="${o}">`).join('')}</datalist></span></label>`);
    r.querySelector('input').addEventListener('change', (e) => { obj[key] = e.target.value.replace(/["\\;{}]/g, '').trim(); Settings.save(app); });
    return r;
  }

  window.StudioWelcome = Welcome;
  window.StudioSearch = Search;
  window.StudioSettings = Settings;
})();
