/* The "Libraries" window: what the project uses, well-known libraries, and the search in Google Maven and Maven Central. */
(function () {
  'use strict';
  const { icon, el, esc, menu, dialog, toast } = window.StudioUI;
  const { L, api, errorText } = window.StudioCore;
  const nameOf = (coord) => coord.split(':').slice(0, 2).join(':');
  const versionOf = (coord) => coord.split(':')[2] || '';
  const low = (s) => s.toLocaleLowerCase('tr').replace(/ı/g, 'i');

  class Libraries {
    /** onChange runs after the project file was written. */
    constructor({ ws, onChange = () => {} }) {
      this.ws = ws;
      this.onChange = onChange;
      this.actions = el(`<span class="lb-bar"><label class="tw-search">${icon('search', 13)}<input type="search" spellcheck="false" autocomplete="off" placeholder="${L('Ara veya grup:ad:sürüm yapıştır', 'Search, or paste group:artifact:version')}" aria-label="${L('Kütüphane ara', 'Search libraries')}"></label></span>`);
      this.el = el('<div class="lb"><div class="lb-list" aria-live="polite"></div></div>');
      this.box = this.el.firstElementChild;
      this.input = this.actions.querySelector('input');
      this.input.addEventListener('input', () => this.typed());
      this.box.addEventListener('click', (e) => this.click(e));
    }

    static open(app) {
      const view = new Libraries({ ws: app.ws, onChange: () => app.ws.sync() });
      const body = el('<div class="lb-dialog"></div>');
      body.append(view.actions, view.el);
      dialog({ title: L('Kütüphaneler', 'Libraries'), body, wide: true, cls: 'lb-window', onClose: () => { view.closed = true; } });
      view.refresh();
    }

    async refresh() {
      if (!this.ws.project) return;
      try { this.data = await api('libraries', { id: this.ws.project.id }); this.draw(); } catch (e) { this.box.innerHTML = `<p class="tw-empty">${esc(errorText(e))}</p>`; }
    }
    typed() {
      clearTimeout(this.timer);
      const text = this.input.value.trim();
      this.found = null;
      this.asked = text.length > 1 ? text : '';
      if (this.asked) this.timer = setTimeout(() => this.search(text), 400);
      this.draw();
    }
    async search(text) {
      let found;
      try { found = await api('librarySearch', { text }); } catch (e) { found = { error: errorText(e) }; }
      if (this.asked !== text || this.closed) return;
      this.found = found;
      this.draw();
    }

    badge(device) { return device ? `<em class="lb-device" title="${L('Sanal telefonda çalışmaz; APK olarak gerçek cihazda veya emülatörde çalışır', 'Does not run on the virtual phone; works in the APK on a real device or an emulator')}">${icon('devices', 12)} ${L('yalnızca gerçek cihaz', 'real device only')}</em>` : ''; }
    /** What the project holds of these libraries: 'own', 'found' or ''. */
    has(libs) {
      const all = (list) => libs.every(c => list.some(o => nameOf(o.coord) === nameOf(c)));
      return all(this.data.own) ? 'own' : all([...this.data.own, ...this.data.found]) ? 'found' : '';
    }
    title(coord) { const c = this.data.catalog.find(x => x.libs.some(l => nameOf(l) === nameOf(coord))); return c && c.libs.length === 1 ? c.name : nameOf(coord).split(':')[1]; }

    row(o, found) {
      const name = nameOf(o.coord);
      return `<li class="lb-row" data-name="${esc(name)}"><div><b>${esc(this.title(o.coord))}</b>${o.processor ? `<em>${L('kod üreteci', 'code generator')}</em>` : ''}${this.badge(o.device)}<code>${esc(name)}</code></div>
        <button type="button" class="st-tb lb-version" data-a="version" title="${L('Sürümü değiştir', 'Change the version')}">${esc(versionOf(o.coord))} ${icon('down', 11)}</button>
        ${found ? `<span class="lb-auto" title="${L('Koddan bulundu; import silinince kendiliğinden gider', 'Found in the code; goes away with its import')}">${L('otomatik', 'automatic')}</span>` : `<button type="button" class="st-ib" data-a="remove" title="${L('Kaldır', 'Remove')}" aria-label="${L('Kaldır', 'Remove')}: ${esc(name)}">${icon('trash', 14)}</button>`}</li>`;
    }
    card(c, i) {
      const state = this.has(c.libs);
      return `<li class="lb-row" data-i="${i}"><div><b>${esc(c.name)}</b>${this.badge(c.device)}<span>${esc(L(c.tr, c.en))}</span></div>
        ${state ? `<span class="lb-auto">${icon('check', 13)} ${state === 'own' ? L('eklendi', 'added') : L('otomatik', 'automatic')}</span>` : `<button type="button" class="st-btn" data-a="add">${icon('plus', 13)} ${L('Ekle', 'Add')}</button>`}</li>`;
    }
    hit(h) {
      return `<li class="lb-row" data-name="${esc(h.name)}" data-version="${esc(h.version)}"><div><b>${esc(h.name.split(':')[1])}</b>${this.badge(h.device)}<code>${esc(h.name)}:${esc(h.version)}</code></div>
        ${[...this.data.own, ...this.data.found].some(o => o.coord === `${h.name}:${h.version}`) ? `<span class="lb-auto">${icon('check', 13)} ${L('eklendi', 'added')}</span>` : `<button type="button" class="st-btn" data-a="add">${icon('plus', 13)} ${L('Ekle', 'Add')}</button>`}</li>`;
    }

    draw() {
      const d = this.data;
      if (!d) return;
      const q = low(this.asked || '');
      const part = (title, rows, hint = '') => (rows.length ? `<section><h3>${title}</h3>${hint ? `<p class="st-hint">${hint}</p>` : ''}<ul>${rows.join('')}</ul></section>` : '');
      const cards = d.catalog.map((c, i) => [c, i]).filter(([c]) => !q || low([c.name, c.tr, c.en, ...c.libs].join(' ')).includes(q) || q.split(/\s+/).every(w => low([c.name, c.tr, c.en, ...c.libs].join(' ')).includes(w)));
      let html = '';
      if (!q) {
        html += part(L('Bu projede', 'In this project'), [...d.own.map(o => this.row(o)), ...d.found.map(o => this.row(o, true))], L(`Kodunda kullandığın yaygın kütüphaneler kendiliğinden bulunur. Eklediklerin <code>${esc(d.file)}</code> dosyasına yazılır.`, `Common libraries are found from your code on their own. The ones you add are written to <code>${esc(d.file)}</code>.`))
          || `<p class="tw-empty">${L('Bu proje henüz kütüphane kullanmıyor. Aşağıdan ekle ya da kodunda kullan: yaygın olanlar kendiliğinden bulunur.', 'This project does not use libraries yet. Add one below, or just use it in your code: common ones are found on their own.')}</p>`;
        for (const [g, names] of Object.entries(d.groups)) html += part(esc(L(...names)), cards.filter(([c]) => c.group === g).map(([c, i]) => this.card(c, i)));
      } else {
        html += part(L('Sık kullanılanlar', 'Well known'), cards.map(([c, i]) => this.card(c, i)));
        const known = new Set(cards.flatMap(([c]) => c.libs.map(nameOf)));
        const hits = ((this.found && this.found.items) || []).filter(h => !known.has(h.name));
        html += part('Google Maven, Maven Central, JitPack', hits.map(h => this.hit(h)));
        if (!this.found) html += `<p class="tw-empty">${L('Aranıyor…', 'Searching…')}</p>`;
        else if (this.found.error) html += `<p class="tw-empty">${esc(this.found.error)}</p>`;
        else if (!hits.length && !cards.length) html += `<p class="tw-empty">${L('Bulunamadı. Kütüphanenin sayfasındaki grup:ad:sürüm satırını buraya yapıştırabilirsin.', 'Nothing found. You can paste the group:artifact:version line from the page of the library.')}</p>`;
      }
      const top = this.box.scrollTop;
      this.box.innerHTML = html;
      this.box.scrollTop = top;
    }

    async change(what, done, button) {
      if (this.busy) return;
      this.busy = true;
      if (button) button.disabled = true;
      try {
        await this.ws.saveAll();
        Object.assign(this.data, await api('libraryChange', { id: this.ws.project.id, ...what }));
        await this.onChange();
        toast(done);
      } catch (e) { toast(errorText(e), 'error'); }
      this.busy = false;
      this.draw();
    }
    async click(e) {
      const b = e.target.closest('[data-a]');
      const row = b && b.closest('.lb-row');
      if (!row) return;
      const { name } = row.dataset;
      if (b.dataset.a === 'add') {
        const c = this.data.catalog[row.dataset.i];
        await this.change(c ? { add: c.libs, processors: c.processors } : { add: [`${name}:${row.dataset.version}`] }, L(`${c ? c.name : name} eklendi`, `${c ? c.name : name} was added`), b);
      } else if (b.dataset.a === 'remove') await this.change({ remove: [name] }, L(`${name} kaldırıldı`, `${name} was removed`), b);
      else if (b.dataset.a === 'version') await this.versions(name, b);
    }
    async versions(name, anchor) {
      let r;
      anchor.disabled = true;
      try { r = await api('libraryVersions', { name }); } catch (e) { toast(errorText(e), 'error'); return; } finally { anchor.disabled = false; }
      const row = [...this.data.own, ...this.data.found].find(o => nameOf(o.coord) === name);
      if (!row || !anchor.isConnected) return;
      const now = versionOf(row.coord);
      const done = r.versions.filter(v => !/(?:alpha|beta|rc|cr|snapshot|dev|eap|preview|[.-]m\d)/i.test(v));
      const list = (done.length ? done : r.versions).slice(0, 25);
      if (!list.includes(now)) list.push(now);
      menu(0, 0, list.map(v => ({ label: v + (v === r.latest ? ` (${L('en yeni', 'newest')})` : ''), checked: v === now, run: () => { if (v !== now) this.change({ [row.processor ? 'processors' : 'add']: [`${name}:${v}`] }, `${name} ${v}`); } })), { anchor });
    }
  }
  window.StudioLibraries = Libraries;
})();
