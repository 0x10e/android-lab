/*
 * Database window: shows and changes the SQLite databases of the app on the virtual phone.
 * The files are read by studio/databases.js on the server, also while the app is running.
 */
(function () {
  'use strict';
  const { prefs, savePrefs, L, api, errorText, download, saveAs } = window.StudioCore;
  const { icon, el, menu, dialog, confirm, toast, esc } = window.StudioUI;
  const PAGE = 100;

  /** Values come as text with their type in front: "i42", "d1.5", "sAli", "b<base64>", or null. */
  const textOf = (v) => (v == null ? '' : v.slice(1));
  const blobSize = (v) => { const s = v.slice(1); return s.length / 4 * 3 - (s.endsWith('==') ? 2 : s.endsWith('=') ? 1 : 0); };
  function cellHtml(v) {
    if (v == null) return '<i>NULL</i>';
    if (v[0] === 'b') return `<i>BLOB · ${blobSize(v)} ${L('bayt', 'bytes')}</i>`;
    const s = textOf(v);
    return esc(s.length > 300 ? s.slice(0, 300) + '…' : s);
  }
  const quote = (n) => (/^[a-z_]\w*$/i.test(n) ? n : `"${n.replace(/"/g, '""')}"`);

  class DatabaseView {
    /** options: { ws, visible() -> boolean, addClass: () -> void } */
    constructor(options) {
      Object.assign(this, options);
      this.el = el(`<div class="tw dbx"><div class="dbx-cols">
        <div class="dbx-tree tree-flat" role="tree" tabindex="0" aria-label="${L('Veritabanları', 'Databases')}"></div>
        <div class="dbx-main">
          <section data-v="table"><div class="dbx-bar"><input type="search" class="tw-in" placeholder="${L('Satırlarda ara', 'Search the rows')}" aria-label="${L('Satırlarda ara', 'Search the rows')}"><button type="button" class="st-tb" data-a="add">${icon('plus', 14)}<span>${L('Satır ekle', 'Add row')}</span></button><button type="button" class="st-tb" data-a="remove">${icon('trash', 14)}<span>${L('Sil', 'Delete')}</span></button><span class="sb-fill"></span><span class="dbx-count" role="status"></span><button type="button" class="st-ib dbx-prev" data-a="prev" title="${L('Önceki sayfa', 'Previous page')}" aria-label="${L('Önceki sayfa', 'Previous page')}">${icon('chevron', 13)}</button><button type="button" class="st-ib" data-a="next" title="${L('Sonraki sayfa', 'Next page')}" aria-label="${L('Sonraki sayfa', 'Next page')}">${icon('chevron', 13)}</button></div><div class="dbx-grid"></div></section>
          <section data-v="structure" hidden><div class="dbx-grid"></div></section>
          <section data-v="sql" hidden><div class="dbx-sql"><textarea spellcheck="false" autocomplete="off" aria-label="SQL" placeholder="SELECT * FROM …"></textarea><div><button type="button" class="st-btn st-primary" data-a="run" title="Ctrl+Enter">${icon('run', 13)}${L('Çalıştır', 'Run')}</button><button type="button" class="st-ib" data-a="history" title="${L('Önceki sorgular', 'Earlier queries')}" aria-label="${L('Önceki sorgular', 'Earlier queries')}">${icon('history', 15)}</button></div></div><div class="dbx-msg" role="status"></div><div class="dbx-grid"></div></section>
        </div>
      </div><div class="dbx-none tw-empty" hidden></div></div>`);
      this.actions = el(`<span class="tw-row dbx-tools"><span class="tw-seg" role="tablist">${[['table', L('Tablo', 'Table')], ['structure', L('Yapı', 'Structure')], ['sql', 'SQL']].map(([v, t]) => `<button type="button" role="tab" data-view="${v}">${t}</button>`).join('')}</span><button type="button" class="st-ib" data-a="refresh" title="${L('Yenile', 'Refresh')}" aria-label="${L('Yenile', 'Refresh')}">${icon('refresh', 15)}</button><button type="button" class="st-ib" data-a="more" title="${L('Dışa aktar', 'Export')}" aria-label="${L('Dışa aktar', 'Export')}">${icon('apk', 15)}</button></span>`);
      const $ = (s) => this.el.querySelector(s);
      this.tree = $('.dbx-tree');
      this.search = $('.dbx-bar input');
      this.count = $('.dbx-count');
      this.grid = $('[data-v=table] .dbx-grid');
      this.box = $('.dbx-sql textarea');
      this.msg = $('.dbx-msg');
      this.reset();
      const act = (e) => {
        const b = e.target.closest('[data-a], [data-view]');
        if (b && b.dataset.view) this.setView(b.dataset.view); else if (b) this.action(b.dataset.a, b);
      };
      this.actions.addEventListener('click', act);
      this.el.addEventListener('click', act);
      this.search.addEventListener('input', () => { clearTimeout(this.typing); this.typing = setTimeout(() => { this.offset = 0; this.loadRows(); }, 180); });
      this.tree.addEventListener('click', (e) => { const r = e.target.closest('[data-db]'); if (r) this.pick(r.dataset.db, r.dataset.t || ''); });
      this.tree.addEventListener('contextmenu', (e) => { e.preventDefault(); const r = e.target.closest('[data-db]'); if (r) { this.pick(r.dataset.db, r.dataset.t || ''); this.exportMenu({ x: e.clientX, y: e.clientY }); } });
      this.tree.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const rows = [...this.tree.querySelectorAll('[data-t]')];
        const next = rows[rows.findIndex(r => r.dataset.db === this.db && r.dataset.t === this.table) + (e.key === 'ArrowDown' ? 1 : -1)];
        if (next) this.pick(next.dataset.db, next.dataset.t);
      });
      this.grid.addEventListener('click', (e) => this.gridClick(e));
      this.grid.addEventListener('dblclick', (e) => { const td = e.target.closest('td'); if (td) this.edit(td); });
      this.grid.addEventListener('contextmenu', (e) => { const td = e.target.closest('td, th[data-r]'); if (!td) return; e.preventDefault(); this.cellMenu(e.clientX, e.clientY, td); });
      this.grid.addEventListener('keydown', (e) => this.gridKey(e));
      this.box.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this.runSql(); } });
      this.box.addEventListener('input', () => { this.kept.text = this.box.value; clearTimeout(this.saver); this.saver = setTimeout(savePrefs, 600); });
    }

    /** A project was opened or closed. */
    reset() {
      clearTimeout(this.later);
      this.turn = (this.turn || 0) + 1;
      this.list = [];
      this.db = '';
      this.table = '';
      this.order = '';
      this.desc = false;
      this.offset = 0;
      this.page = null;
      this.result = null;
      this.editing = null;
      this.chosen = new Set();
      this.search.value = '';
      this.msg.textContent = '';
      this.el.querySelector('[data-v=sql] .dbx-grid').innerHTML = '';
      this.box.value = this.ws.project ? this.kept.text : '';
      this.view = 'table';
      this.drawView();
    }
    /** The SQL box of the open project: { text, history }. */
    get kept() {
      const id = this.ws.project.id;
      if (!prefs.sql[id]) prefs.sql[id] = { text: '', history: [] };
      return prefs.sql[id];
    }
    get info() { return this.list.find(d => d.name === this.db); }
    get tableInfo() { const d = this.info; return d && d.tables.find(t => t.name === this.table); }
    call(op, data = {}) { return api('db', { id: this.ws.project.id, op, db: this.db, table: this.table, ...data }); }

    /** The app wrote to a database. */
    changed() {
      if (!this.visible()) return;
      clearTimeout(this.later);
      this.later = setTimeout(() => this.refresh(), 120);
    }
    async refresh() {
      clearTimeout(this.later);
      if (!this.ws.project) return;
      if (this.editing) { this.stale = true; return; } // after the cell is finished
      const turn = ++this.turn;
      let list;
      try { ({ databases: list } = await api('db', { id: this.ws.project.id, op: 'list' })); } catch (e) { if (turn === this.turn) toast(errorText(e), 'error'); return; }
      if (turn !== this.turn || this.editing) return;
      this.list = list;
      if (!this.info) { this.db = list.length ? list[0].name : ''; this.table = ''; }
      if (this.info && !this.tableInfo) { this.table = this.info.tables.length ? this.info.tables[0].name : ''; this.clearPage(); }
      this.drawTree();
      this.drawView();
      await this.loadRows();
    }
    clearPage() { this.order = ''; this.desc = false; this.offset = 0; this.page = null; this.chosen.clear(); this.search.value = ''; }
    pick(db, table) {
      if (this.editing) return;
      const name = table || (db === this.db ? this.table : ((this.list.find(d => d.name === db) || { tables: [] }).tables[0] || { name: '' }).name);
      if (db !== this.db || name !== this.table) { this.db = db; this.table = name; this.clearPage(); this.loadRows(); }
      this.drawTree();
      this.drawView();
    }
    setView(v) {
      this.view = v;
      this.drawView();
      if (v === 'table') this.loadRows();
      if (v === 'sql') {
        if (!this.box.value && this.table) this.box.value = this.kept.text = `SELECT * FROM ${quote(this.table)}`;
        this.box.focus();
      }
    }
    action(a, b) {
      if (a === 'refresh') this.refresh();
      if (a === 'more') this.exportMenu({ anchor: b });
      if (a === 'add') this.addRow();
      if (a === 'remove') this.removeRows();
      if (a === 'prev') { this.offset = Math.max(0, this.offset - PAGE); this.chosen.clear(); this.grid.scrollTop = 0; this.loadRows(); }
      if (a === 'next') { this.offset += PAGE; this.chosen.clear(); this.grid.scrollTop = 0; this.loadRows(); }
      if (a === 'run') this.runSql();
      if (a === 'history') menu(0, 0, this.kept.history.length ? this.kept.history.map(q => ({ label: q.replace(/\s+/g, ' ').slice(0, 90), run: () => { this.box.value = this.kept.text = q; savePrefs(); this.box.focus(); } })) : [{ label: L('Henüz sorgu çalıştırılmadı', 'No queries yet'), disabled: true }], { anchor: b });
      if (a === 'class') this.addClass();
    }

    /* ---------- drawing ---------- */
    drawTree() {
      const row = (d, t) => `<div class="tree-row ${d.name === this.db && (t ? t.name === this.table : !this.table) ? 'tree-sel' : ''}" role="treeitem" style="--d:${t ? 1 : 0}" data-db="${esc(d.name)}"${t ? ` data-t="${esc(t.name)}"` : ''} title="${esc(d.error || (t && t.error) || (t ? t.name : `${d.name} · ${(d.size / 1024).toFixed(1)} KB`))}">${icon(t ? (t.type === 'view' ? 'eye' : 'table') : 'database', 15)}<span class="tree-name">${esc(t ? t.name : d.name)}</span><small${d.error ? ' class="dbx-bad"' : ''}>${t ? (t.error ? '!' : t.rows) : d.error ? L('bozuk', 'damaged') : `v${d.version}`}</small></div>`;
      this.tree.innerHTML = this.list.map(d => row(d) + d.tables.map(t => row(d, t)).join('')).join('');
    }
    drawView() {
      const none = !this.list.length;
      const box = this.el.querySelector('.dbx-none');
      this.el.querySelector('.dbx-cols').hidden = none;
      box.hidden = !none;
      if (none) box.innerHTML = `<p>${L('Bu uygulamanın henüz veritabanı yok. Uygulama sanal telefonda çalışıp <code>SQLiteOpenHelper</code> veya <code>openOrCreateDatabase</code> ile bir veritabanı açınca tabloları burada görünür.', 'This app has no database yet. Its tables appear here once the app runs on the virtual phone and opens one with <code>SQLiteOpenHelper</code> or <code>openOrCreateDatabase</code>.')}</p><button type="button" class="st-btn" data-a="class">${L('SQLiteOpenHelper sınıfı ekle…', 'Add a SQLiteOpenHelper class…')}</button>`;
      this.actions.querySelectorAll('[data-view]').forEach(b => { const on = b.dataset.view === this.view; b.classList.toggle('st-on', on); b.setAttribute('aria-selected', on); b.disabled = none; });
      this.actions.querySelector('[data-a=more]').disabled = none;
      this.el.querySelectorAll('[data-v]').forEach(s => { s.hidden = s.dataset.v !== this.view; });
      if (this.view === 'structure') this.drawStructure();
    }
    drawStructure() {
      const box = this.el.querySelector('[data-v=structure] .dbx-grid');
      const t = this.tableInfo;
      if (!t) { box.innerHTML = this.noTable(); return; }
      const yes = '✓';
      box.innerHTML = `<table><thead><tr>${[L('Sütun', 'Column'), L('Tür', 'Type'), L('Birincil anahtar', 'Primary key'), 'NOT NULL', L('Varsayılan', 'Default')].map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${t.columns.map(c => `<tr><td>${esc(c.name)}</td><td>${esc(c.type)}</td><td>${c.pk ? yes : ''}</td><td>${c.notNull ? yes : ''}</td><td>${esc(c.initial == null ? '' : c.initial)}</td></tr>`).join('')}</tbody></table><pre>${esc(t.sql || '')}</pre>`;
    }
    noTable() { const d = this.info; return `<p class="tw-empty">${d && d.error ? esc(d.error) : L('Bu veritabanında tablo yok', 'This database has no tables')}</p>`; }

    async loadRows() {
      if (this.view !== 'table' || this.editing || !this.ws.project) return;
      if (!this.table) { this.page = null; this.drawRows(); return; }
      const turn = ++this.turn;
      try {
        const page = await this.call('rows', { offset: this.offset, limit: PAGE, order: this.order, desc: this.desc, search: this.search.value.trim() });
        if (turn !== this.turn || this.editing) return;
        this.page = page;
        this.offset = page.offset;
        const ids = new Set(page.rows.map(r => r.id));
        for (const id of this.chosen) if (!ids.has(id)) this.chosen.delete(id);
        this.drawRows();
      } catch (e) {
        if (turn !== this.turn) return;
        this.page = null;
        this.drawRows();
        this.grid.innerHTML = `<p class="tw-note">${esc(errorText(e))}</p>`;
      }
    }
    drawRows() {
      const p = this.page;
      const t = this.tableInfo;
      const set = (a, off) => { this.el.querySelector(`.dbx-bar [data-a=${a}]`).disabled = off; };
      set('add', !t || t.type !== 'table');
      set('remove', !p || !p.editable || !this.chosen.size);
      set('prev', !p || !p.offset);
      set('next', !p || p.offset + p.rows.length >= p.total);
      this.count.textContent = p ? (p.total ? `${p.offset + 1}–${p.offset + p.rows.length} / ${p.total}` : L('0 satır', '0 rows')) : '';
      if (!p) { this.grid.innerHTML = this.noTable(); return; }
      const focus = this.grid.contains(document.activeElement);
      const head = p.columns.map(c => `<th aria-sort="${this.order === c.name ? (this.desc ? 'descending' : 'ascending') : 'none'}"><button type="button" data-o="${esc(c.name)}" title="${esc(c.type || L('türsüz', 'no type'))}${c.pk ? ` · ${L('birincil anahtar', 'primary key')}` : ''}">${esc(c.name)}${this.order === c.name ? icon(this.desc ? 'down' : 'up', 11) : ''}</button></th>`).join('');
      this.grid.innerHTML = `<table class="dbx-rows" role="grid"><thead><tr><th class="dbx-no"></th>${head}</tr></thead><tbody>${p.rows.map((r, i) => `<tr${this.chosen.has(r.id) ? ' class="tree-sel"' : ''}><th class="dbx-no" data-r="${i}">${p.offset + i + 1}</th>${this.cells(r.cells, i)}</tr>`).join('')}</tbody></table>${p.rows.length ? '' : `<p class="tw-empty">${this.search.value.trim() ? L('Eşleşen satır yok', 'No matching rows') : L('Tablo boş', 'The table is empty')}</p>`}`;
      if (this.at) { const td = this.cellAt(this.at.r, this.at.c); if (td) { td.tabIndex = 0; if (focus) td.focus({ preventScroll: true }); } else this.at = null; }
      if (!this.at) { const td = this.cellAt(0, 0); if (td) td.tabIndex = 0; }
    }
    cells(list, i) { return list.map((v, c) => `<td${i == null ? '' : ` data-r="${i}" data-c="${c}" tabindex="-1"`}${v && (v[0] === 'i' || v[0] === 'd') ? ' class="dbx-num"' : ''}>${cellHtml(v)}</td>`).join(''); }
    cellAt(r, c) { return this.grid.querySelector(`td[data-r="${r}"][data-c="${c}"]`); }
    focusCell(r, c) {
      const td = this.cellAt(r, c);
      if (!td) return;
      this.grid.querySelectorAll('td[tabindex="0"]').forEach(x => { x.tabIndex = -1; });
      td.tabIndex = 0;
      this.at = { r, c };
      td.focus();
    }

    /* ---------- table view ---------- */
    gridClick(e) {
      if (this.editing) return;
      const o = e.target.closest('[data-o]');
      if (o) {
        // ascending, descending, back to the order of the table
        if (this.order !== o.dataset.o) { this.order = o.dataset.o; this.desc = false; } else if (!this.desc) this.desc = true; else { this.order = ''; this.desc = false; }
        this.loadRows();
        return;
      }
      const td = e.target.closest('td[data-r]');
      if (td) { this.focusCell(Number(td.dataset.r), Number(td.dataset.c)); return; }
      const th = e.target.closest('th[data-r]');
      if (th) this.choose(Number(th.dataset.r), e);
    }
    choose(i, e) {
      if (!this.page.editable) return;
      const id = (n) => this.page.rows[n].id;
      if (e.shiftKey && this.anchor != null && this.anchor < this.page.rows.length) {
        this.chosen.clear();
        for (let n = Math.min(i, this.anchor); n <= Math.max(i, this.anchor); n++) this.chosen.add(id(n));
      } else {
        const on = this.chosen.has(id(i));
        const only = on && this.chosen.size === 1;
        if (!e.ctrlKey && !e.metaKey) this.chosen.clear();
        if (e.ctrlKey || e.metaKey ? on : only) this.chosen.delete(id(i)); else this.chosen.add(id(i));
        this.anchor = i;
      }
      this.drawRows();
    }
    gridKey(e) {
      const td = e.target.closest && e.target.closest('td[data-r]');
      if (this.editing || !td) return;
      const r = Number(td.dataset.r);
      const c = Number(td.dataset.c);
      const move = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
      if (move && !e.ctrlKey && !e.altKey) { e.preventDefault(); this.focusCell(r + move[0], c + move[1]); } else if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); this.edit(td); } else if (e.key === 'c' && (e.ctrlKey || e.metaKey) && getSelection().isCollapsed) { e.preventDefault(); this.copy(r, c); } else if (e.key === 'Delete') { e.preventDefault(); if (!this.chosen.size) { this.chosen.add(this.page.rows[r].id); this.drawRows(); } this.removeRows(); }
    }
    copy(r, c) { navigator.clipboard.writeText(textOf(this.page.rows[r].cells[c])).catch(() => {}); }
    canEdit(r, c) { const v = this.page.rows[r].cells[c]; return this.page.editable && !this.page.columns[c].generated && !(v && v[0] === 'b'); }
    cellMenu(x, y, td) {
      if (this.editing) return;
      const r = Number(td.dataset.r);
      const row = this.page.rows[r];
      if (!this.chosen.has(row.id) && this.page.editable) { this.chosen.clear(); this.chosen.add(row.id); this.anchor = r; }
      this.drawRows();
      const c = td.dataset.c == null ? -1 : Number(td.dataset.c);
      if (c >= 0) this.focusCell(r, c);
      const cell = c >= 0 && this.cellAt(r, c);
      menu(x, y, [
        cell && { label: L('Değeri değiştir', 'Edit value'), key: 'F2', disabled: !this.canEdit(r, c), run: () => this.edit(cell) },
        cell && { label: L('NULL yap', 'Set to NULL'), disabled: !this.canEdit(r, c) || this.page.columns[c].notNull, run: () => this.save(r, c, null) },
        cell && { label: L('Kopyala', 'Copy'), key: 'Ctrl+C', run: () => this.copy(r, c) }, '-',
        { label: this.chosen.size > 1 ? L(`${this.chosen.size} satırı sil…`, `Delete ${this.chosen.size} rows…`) : L('Satırı sil…', 'Delete row…'), icon: 'trash', danger: true, disabled: !this.page.editable, run: () => this.removeRows() }
      ]);
    }
    edit(td) {
      if (this.editing || !td.dataset.c) return;
      const r = Number(td.dataset.r);
      const c = Number(td.dataset.c);
      if (!this.canEdit(r, c)) { if (!this.page.editable) toast(L('Bu tablonun satırları burada değiştirilemez', 'The rows of this table cannot be changed here')); return; }
      const old = this.page.rows[r].cells[c];
      const text = textOf(old);
      const width = td.offsetWidth;
      const input = el('<textarea class="dbx-edit" spellcheck="false" rows="1"></textarea>');
      input.value = text;
      input.placeholder = old == null ? 'NULL' : '';
      input.rows = Math.min(6, text.split('\n').length);
      input.style.width = Math.max(120, width) + 'px';
      td.innerHTML = '';
      td.appendChild(input);
      this.editing = { r, c };
      this.at = { r, c };
      input.focus();
      input.select();
      let done = false;
      const end = async (keep, next) => {
        if (done) return;
        done = true;
        this.editing = null;
        const same = input.value === text;
        td.innerHTML = cellHtml(old);
        if (next) this.focusCell(r, c);
        if (keep && !same) await this.save(r, c, input.value); else if (this.stale) this.refresh();
        this.stale = false;
      };
      input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); end(true, true); }
        if (e.key === 'Escape') { e.preventDefault(); end(false, true); }
      });
      input.addEventListener('blur', () => end(true, false));
    }
    async save(r, c, value) {
      try { await this.call('update', { row: this.page.rows[r].id, column: this.page.columns[c].name, value }); } catch (e) { toast(errorText(e), 'error'); }
      await this.refresh();
    }
    async removeRows() {
      const ids = [...this.chosen];
      if (!ids.length || !this.page || !this.page.editable) return;
      const { db, table } = this;
      const ok = await confirm({ title: L('Satırları sil', 'Delete rows'), text: L(`${table} tablosundan ${ids.length} satır silinecek. Bu geri alınamaz.`, `${ids.length} row${ids.length === 1 ? '' : 's'} will be deleted from ${table}. This cannot be undone.`), ok: L('Sil', 'Delete'), cancel: L('Vazgeç', 'Cancel'), danger: true });
      if (!ok) return;
      try { await this.call('remove', { db, table, ids }); this.chosen.clear(); } catch (e) { toast(errorText(e), 'error'); }
      await this.refresh();
    }
    addRow() {
      const t = this.tableInfo;
      if (!t) return;
      const { db, table } = this;
      const columns = t.columns.filter(c => !c.generated);
      const auto = (c) => (c.pk && /^integer$/i.test(c.type) ? L('otomatik', 'automatic') : c.initial != null ? c.initial : c.notNull ? L('gerekli', 'required') : 'NULL');
      const body = el(`<div>${columns.map((c, i) => `<label class="st-field"><span>${esc(c.name)} <small>${esc(c.type)}</small></span><input type="text" data-i="${i}" spellcheck="false" autocomplete="off" placeholder="${esc(auto(c))}"></label>`).join('')}<p class="st-hint">${L('Boş bırakılan alanlar kutudaki soluk değeri alır.', 'Fields left empty get the value shown in grey.')}</p></div>`);
      dialog({
        title: L(`Satır ekle: ${table}`, `Add row: ${table}`), body,
        actions: [{ label: L('Vazgeç', 'Cancel') }, { label: L('Ekle', 'Add'), primary: true, run: async (d) => {
          const values = {};
          body.querySelectorAll('[data-i]').forEach((x) => { if (x.value) values[columns[x.dataset.i].name] = x.value; });
          try { await this.call('insert', { db, table, values }); } catch (e) { d.error(errorText(e)); return false; }
          this.refresh();
          return true;
        } }]
      });
    }

    /* ---------- SQL ---------- */
    async runSql() {
      const b = this.box;
      const sql = (b.selectionStart < b.selectionEnd ? b.value.slice(b.selectionStart, b.selectionEnd) : b.value).trim();
      if (!sql || !this.db || this.busy) return;
      this.busy = true;
      const grid = this.el.querySelector('[data-v=sql] .dbx-grid');
      const project = this.ws.project;
      try {
        const r = await this.call('run', { sql });
        if (this.ws.project !== project) return;
        const k = this.kept;
        k.history = [sql, ...k.history.filter(q => q !== sql)].slice(0, 20);
        savePrefs();
        this.result = r.columns.length ? r : null;
        this.msg.className = 'dbx-msg';
        this.msg.textContent = [
          r.columns.length ? L(`${r.rows.length} satır`, `${r.rows.length} row${r.rows.length === 1 ? '' : 's'}`) + (r.more ? L(' (yalnız ilk 500)', ' (only the first 500)') : '') : '',
          r.changes ? L(`${r.changes} satır değişti`, `${r.changes} row${r.changes === 1 ? '' : 's'} changed`) : ''
        ].filter(Boolean).join(' · ') || L('Tamamlandı', 'Done');
        grid.innerHTML = r.columns.length ? `<table class="dbx-rows"><thead><tr>${r.columns.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${r.rows.map(x => `<tr>${this.cells(x)}</tr>`).join('')}</tbody></table>` : '';
      } catch (e) {
        if (this.ws.project !== project) return;
        this.result = null;
        this.msg.className = 'dbx-msg dbx-bad';
        this.msg.textContent = errorText(e);
        grid.innerHTML = '';
      } finally { this.busy = false; }
      // Statements before a failing one may have changed something too.
      this.refresh();
    }

    /* ---------- export ---------- */
    exportMenu(at) {
      const result = this.view === 'sql' && this.result;
      menu(at.x || 0, at.y || 0, [
        { label: result ? L('Sonucu CSV olarak kaydet', 'Save the result as CSV') : L('Tabloyu CSV olarak kaydet', 'Save the table as CSV'), disabled: !result && !this.table, run: () => this.exportCsv(result) },
        { label: L('Veritabanı dosyasını indir', 'Download the database file'), icon: 'database', disabled: !this.db, run: () => download('db', this.ws.project.id, this.db) }
      ], at.anchor ? { anchor: at.anchor } : {});
    }
    async exportCsv(result) {
      const { table } = this;
      let columns = result && result.columns;
      let rows = result ? result.rows : [];
      if (!result) {
        try {
          for (let total = 1; rows.length < total;) {
            const p = await this.call('rows', { table, offset: rows.length, limit: 500, order: this.order, desc: this.desc, search: this.search.value.trim() });
            columns = p.columns.map(c => c.name);
            total = p.total;
            if (!p.rows.length) break;
            rows = rows.concat(p.rows.map(r => r.cells));
          }
        } catch (e) { toast(errorText(e), 'error'); return; }
      }
      // Excel with Turkish settings expects semicolons.
      const sep = prefs.lang === 'en' ? ',' : ';';
      const cell = (s) => (/[",;\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
      saveAs(`${result ? L('sorgu', 'query') : table}.csv`, '\ufeff' + [columns, ...rows.map(r => r.map(textOf))].map(r => r.map(cell).join(sep)).join('\r\n') + '\r\n');
    }
  }

  window.StudioDatabase = DatabaseView;
})();
