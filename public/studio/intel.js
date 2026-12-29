/*
 * Code intelligence for the editors: completion providers, quick fixes,
 * intentions, navigation, rename and code generation.
 */
(function () {
  'use strict';
  const X = window.StudioXml;
  const A = window.StudioAndroid;
  const { L, errorText, openUrl } = window.StudioCore;
  const { menu, toast, prompt, dialog, esc, el } = window.StudioUI;
  const base = (p) => p.split('/').pop();
  const FILE_TYPES = new Set(['layout', 'drawable', 'mipmap', 'menu', 'raw', 'font', 'anim']);

  class Intel {
    constructor(app) { this.app = app; this.ws = app.ws; }

    /* ---------- editor provider ---------- */
    provider(path) {
      const { app, ws } = this;
      const common = { fixes: (d) => this.fixes({ ...d, path }), intentions: (o) => this.intentions(path, o), definition: (o) => this.goTo(path, o) };
      if (path.endsWith('.java')) {
        return {
          ...common,
          complete: async (offset) => {
            const r = await ws.lang('complete', { path, offset });
            return r && { ...r, items: r.items.map(i => ({ ...i, raw: true })) };
          },
          hover: async (offset) => (await app.debug.hover(path, offset)) || ws.lang('hover', { path, offset }),
          signature: (offset) => ws.lang('signature', { path, offset }),
          addImport: (fq) => this.addImport(path, fq)
        };
      }
      if (path.endsWith('.xml')) {
        return { ...common, complete: async (offset) => A.complete(ws.text(path), offset, ws.xmlContext(path)), hover: async (offset) => this.xmlHover(path, offset) };
      }
      return {};
    }

    addImport(path, names) { const edits = this.importEdits(path, names); if (edits.length) this.app.edit(path, edits); }
    importEdits(path, names) {
      const text = this.ws.text(path);
      const pkg = (/^\s*package\s+([\w.]+)\s*;/m.exec(text) || [])[1] || '';
      const list = [].concat(names).filter(fq => fq.replace(/\.[^.]+$/, '') !== pkg && !/^java\.lang\.[A-Z]\w*$/.test(fq) && !new RegExp(`^\\s*import\\s+${fq.replace(/\./g, '\\.')}\\s*;`, 'm').test(text) && !new RegExp(`^\\s*import\\s+${fq.replace(/\.[^.]+$/, '').replace(/\./g, '\\.')}\\.\\*\\s*;`, 'm').test(text));
      if (!list.length) return [];
      const edits = [];
      const imports = [...text.matchAll(/^[ \t]*import\s+(?:static\s+)?([\w.*]+)\s*;/gm)];
      for (const fq of [...new Set(list)].sort()) {
        const after = imports.filter(m => m[1] < fq).pop();
        if (after) { const at = after.index + after[0].length; edits.push({ start: at, end: at, text: `\nimport ${fq};` }); } else if (imports.length) edits.push({ start: imports[0].index, end: imports[0].index, text: `import ${fq};\n` });
        else { const p = /^\s*package\s+[\w.]+\s*;/m.exec(text); const at = p ? p.index + p[0].length : 0; edits.push({ start: at, end: at, text: p ? `\n\nimport ${fq};` : `import ${fq};\n\n` }); }
      }
      // Several imports at one position must stay in alphabetical order.
      const merged = [];
      for (const e of edits) { const last = merged[merged.length - 1]; if (last && last.start === e.start) last.text += e.text.replace(/^\n\n/, '\n'); else merged.push(e); }
      return merged;
    }
    async organize(path, { quiet = false } = {}) {
      let r;
      try { r = await this.ws.lang('imports', { path }); } catch (e) { if (!quiet) toast(errorText(e), 'error'); return; }
      if (r.edits.length) this.app.edit(path, r.edits);
      const open = r.unresolved.filter(u => u.candidates.length > 1);
      if (!quiet && open.length) this.chooseImport(path, open[0]);
      else if (!quiet && !r.edits.length) toast(L('Importlar zaten düzenli', 'Imports are already organised'));
    }
    chooseImport(path, u) {
      const t = this.app.tab(path);
      const at = t && t.editor ? t.editor.stage.getBoundingClientRect() : { left: 300, top: 200 };
      const c = t && t.editor ? t.editor.coords(u.start) : { x: 0, y: 0 };
      menu(at.left + c.x, at.top + c.y + 22, u.candidates.slice(0, 12).map(fq => ({ label: fq, run: () => this.addImport(path, fq) })));
    }
    async format(path) {
      const t = this.ws.text(path);
      let out = t;
      if (path.endsWith('.java')) { try { out = (await this.ws.lang('format', { text: t })).text; } catch (e) { toast(errorText(e), 'error'); return; } } else if (path.endsWith('.xml')) { if (X.parse(t).errors.length) { toast(L('Önce XML hatalarını düzelt', 'Fix the XML errors first'), 'error'); return; } out = X.format(t); } else return;
      if (this.ws.text(path) !== t || out === t) return;
      // Keep the caret on the same token while whitespace moves around it.
      const tab = this.app.tab(path);
      if (tab && tab.editor) {
        const n = t.slice(0, tab.editor.ta.selectionStart).replace(/\s/g, '').length;
        let i = 0;
        for (let k = 0; i < out.length && k < n; i++) if (!/\s/.test(out[i])) k++;
        const top = tab.editor.scroller.scrollTop;
        tab.editor.setText(out, { sel: [i, i], source: 'user' });
        tab.editor.scroller.scrollTop = top;
      } else this.ws.setText(path, out, 'tool');
    }

    /* ---------- quick fixes ---------- */
    fixes(d) {
      const { ws, app } = this;
      const t = ws.text(d.path);
      if (t == null) return [];
      const sel = t.slice(d.start, d.end);
      const out = [];
      const add = (tr, en, run) => out.push({ title: L(tr, en), run });
      const edit = (start, end, text) => app.edit(d.path, [{ start, end, text }]);
      const code = d.code || '';
      if (d.path.endsWith('.java')) {
        const raw = d.raw || d.message;
        const symbol = /symbol:\s+(class|variable|method)\s+(\w+)/.exec(raw);
        if (symbol) {
          const where = /location:\s+class\s+[\w.]*\bR\.(\w+)/.exec(raw);
          if (where) add(`"${sel}" ${where[1]} kaynağını oluştur`, `Create ${where[1]} resource "${sel}"`, () => this.createResource(where[1], sel));
          else if (/^[A-Z]/.test(symbol[2]) && symbol[1] !== 'method') { add(`"${symbol[2]}" için import ekle`, `Import "${symbol[2]}"`, () => this.organize(d.path)); if (symbol[1] === 'class') add(`"${symbol[2]}" sınıfını oluştur`, `Create class "${symbol[2]}"`, () => app.createItem('class', symbol[2])); } else if (symbol[1] === 'method') add(`"${symbol[2]}" metodunu oluştur`, `Create method "${symbol[2]}"`, () => this.createMethodFor(d, raw));
          else {
            add(`"${sel}" için yerel değişken oluştur`, `Create local variable "${sel}"`, () => { const s = this.statementStart(t, d.start); const type = this.guessType(t, d.end); if (/^\s*=[^=]/.test(t.slice(d.end)) && t.slice(s, d.start).trim() === '') edit(d.start, d.start, type + ' '); else edit(s, s, `${type} ${sel} = ${type === 'String' ? '""' : type === 'boolean' ? 'false' : '0'};\n${this.indentAt(t, s)}`); });
            add(`"${sel}" adında sınıf alanı oluştur`, `Create field "${sel}"`, () => { const m = /\bclass\s+\w+[^{]*\{/.exec(t); if (m) { const at = m.index + m[0].length; edit(at, at, `\n    private ${this.guessType(t, d.end)} ${sel};\n`); } });
          }
        }
        const ex = /'([;)\]}(])' expected/.exec(raw);
        if (ex) add(`"${ex[1]}" ekle`, `Insert "${ex[1]}"`, () => edit(d.end, d.end, ex[1]));
        if (code === 'lab.string-equality') { const m = /^([\s\S]+?)\s*([=!])=\s*([\s\S]+)$/.exec(sel); if (m) add('equals() ile karşılaştır', 'Compare with equals()', () => { const lit = /^"/.test(m[3]) && !/^"/.test(m[1]); edit(d.start, d.end, (m[2] === '!' ? '!' : '') + (lit ? `${m[3]}.equals(${m[1]})` : `${m[1]}.equals(${m[3]})`)); }); }
        if (code === 'lab.unused-import') add('Importları düzenle', 'Organise imports', () => this.organize(d.path));
        if (code === 'lab.unused-local') add('Satırı kaldır', 'Remove the line', () => { const a = t.lastIndexOf('\n', d.start - 1) + 1; const nl = t.indexOf('\n', d.end); edit(a, nl === -1 ? t.length : nl + 1, ''); });
        if (code === 'lab.toast-no-show') add('.show() ekle', 'Add .show()', () => edit(d.end, d.end, '.show()'));
        const conv = /([\w.]+) cannot be converted to ([\w.]+)/.exec(raw);
        if (conv) {
          const from = conv[1].split('.').pop();
          const to = conv[2].split('.').pop();
          const parse = { int: 'Integer.parseInt', double: 'Double.parseDouble', float: 'Float.parseFloat', long: 'Long.parseLong', boolean: 'Boolean.parseBoolean', Integer: 'Integer.valueOf', Double: 'Double.valueOf' }[to];
          if (parse && /^(String|CharSequence|Editable)$/.test(from)) add(`${parse}(...) ile çevir`, `Convert with ${parse}(...)`, () => edit(d.start, d.end, `${parse}(${sel}${from === 'String' ? '' : '.toString()'})`));
          else if (to === 'String') add('String.valueOf(...) ile çevir', 'Convert with String.valueOf(...)', () => edit(d.start, d.end, `String.valueOf(${sel})`));
          else if (/^[A-Z]/.test(to)) add(`(${to}) türüne dönüştür`, `Cast to (${to})`, () => edit(d.start, d.end, `(${to}) ${sel}`));
        }
        const loss = /lossy conversion from \w+ to (\w+)/.exec(raw);
        if (loss) add(`(${loss[1]}) ile dönüştür`, `Cast to (${loss[1]})`, () => edit(d.start, d.end, /^[\w."]+$/.test(sel) ? `(${loss[1]}) ${sel}` : `(${loss[1]}) (${sel})`));
        const un = /unreported exception ([\w.]+)/.exec(raw);
        if (un) add('try / catch içine al', 'Surround with try/catch', () => this.surround(d.path, d.start, d.end, un[1]));
        const abs = /override abstract method (\w+)\(([^)]*)\)/.exec(raw);
        if (abs) add(`${abs[1]}() metodunu ekle`, `Implement ${abs[1]}()`, () => {
          const open = t[d.start] === '{' ? d.start : t.indexOf('{', d.start);
          const ind = this.indentAt(t, open);
          const types = abs[2] ? abs[2].split(',') : [];
          const used = {};
          const params = types.map(p => { const s = p.trim().replace(/<.*>/, '').split('.').pop(); const b = /^[a-z]/.test(s) ? s[0] : s[0].toLowerCase() + s.slice(1); used[b] = (used[b] || 0) + 1; return `${s} ${b.replace(/\W/g, '')}${used[b] > 1 ? used[b] : ''}`; });
          const ret = { getCount: 'int', getItem: 'Object', getItemId: 'long', getView: 'View', onTouch: 'boolean', onLongClick: 'boolean', onItemLongClick: 'boolean', compare: 'int', compareTo: 'int', getItemCount: 'int', call: 'Object' }[abs[1]] || 'void';
          const body = ret === 'void' ? '' : `return ${ret === 'boolean' ? 'false' : /int|long/.test(ret) ? '0' : 'null'};`;
          edit(open + 1, open + 1, `\n${ind}    @Override\n${ind}    public ${ret} ${abs[1]}(${params.join(', ')}) {\n${ind}        ${body}\n${ind}    }\n${/^\s*\}/.test(t.slice(open + 1)) ? ind : ''}`);
          this.addImport(d.path, types.map(p => p.trim().replace(/<.*>/, '')).filter(p => /^[a-z][\w.]*\.[A-Z]\w*$/.test(p)));
        });
        const init = /variable (\w+) might not have been initialized/.exec(raw);
        if (init) { const m = new RegExp(`\\b([\\w.<>\\[\\]]+)\\s+${init[1]}\\s*;`).exec(t); if (m) add('Başlangıç değeri ver', 'Initialise the variable', () => { const at = m.index + m[0].length - 1; edit(at, at, ` = ${/^(int|long|short|byte|double|float|char)$/.test(m[1]) ? '0' : m[1] === 'boolean' ? 'false' : m[1] === 'String' ? '""' : 'null'}`); }); }
        return out;
      }
      const data = d.data || {};
      if (code === 'res.missing') add(`"${data.name}" kaynağını oluştur`, `Create ${data.type} "${data.name}"`, () => this.createResource(data.type, data.name));
      if ((code === 'attr.required' || code === 'lint.orientation' || code === 'lint.a11y') && data.attr) add(`${data.attr}="${data.value}" ekle`, `Add ${data.attr}="${data.value}"`, () => { const n = X.nodeAtOffset(X.parse(t).root, d.start); app.replaceText(d.path, X.setAttr(t, n, data.attr, data.value)); });
      if (code === 'onclick.missing') add(`"${data.method}(View)" metodunu oluştur`, `Create method "${data.method}(View)"`, () => this.createClickMethod(d.path, data.method));
      if (code === 'view.unknown' && data.guess) add(`${data.guess} olarak değiştir`, `Change to ${data.guess}`, () => { const n = X.nodeAtOffset(X.parse(t).root, d.start); app.replaceText(d.path, X.setTag(t, n, data.guess)); });
      if (code === 'xml.namespace') add(`xmlns:${data.ns} ekle`, `Add xmlns:${data.ns}`, () => app.replaceText(d.path, X.setAttr(t, X.parse(t).root, 'xmlns:' + data.ns, { android: 'http://schemas.android.com/apk/res/android', app: 'http://schemas.android.com/apk/res-auto', tools: 'http://schemas.android.com/tools' }[data.ns] || 'http://schemas.android.com/apk/res-auto')));
      if (code === 'lint.sp') add(`${data.fix} yap`, `Change to ${data.fix}`, () => edit(d.start, d.end, data.fix));
      if (code === 'xml.missing-close' && d.data) add(`</${d.data}> ekle`, `Add </${d.data}>`, () => edit(t.trimEnd().length, t.length, `\n</${d.data}>\n`));
      if (code === 'xml.bad-entity') add('&amp; yaz', 'Replace with &amp;', () => edit(d.start, d.start + 1, '&amp;'));
      if (code === 'xml.attr-unquoted') add('Tırnak içine al', 'Add quotes', () => edit(d.start, d.end, `"${sel}"`));
      if (code === 'values.apostrophe') add("Kesme işaretlerini \\' yap", "Escape the apostrophes", () => edit(d.start, d.end, sel.replace(/(^|[^\\])'/g, "$1\\'")));
      if (code === 'manifest.exported') add('android:exported="true" ekle', 'Add android:exported="true"', () => { const n = X.nodeAtOffset(X.parse(t).root, d.start); app.replaceText(d.path, X.setAttr(t, n, 'android:exported', 'true')); });
      return out;
    }
    async intentions(path, o) {
      const { ws, app } = this;
      const t = ws.text(path);
      const out = [];
      if (path.endsWith('.java')) {
        const tab = app.tab(path);
        const tok = tab && tab.editor && tab.editor.tokenAt(o);
        if (tok && tok.cls === 'str') {
          const lit = t.slice(tok.start, tok.end);
          if (/^".+"$/.test(lit)) out.push({ title: L('Metni strings.xml içine taşı', 'Extract to a string resource'), run: async () => {
            const name = await this.extractString(JSON.parse(lit));
            if (name) { const call = /\b(setText|setHint|makeText|setTitle|setMessage)\([^;]*$/.test(t.slice(Math.max(0, tok.start - 60), tok.start)) && /^\s*[),]/.test(t.slice(tok.end)); app.edit(path, [{ start: tok.start, end: tok.end, text: call ? `R.string.${name}` : `getString(R.string.${name})` }]); }
          } });
        }
        out.push({ title: L('Seçili satırları try / catch içine al', 'Surround with try/catch'), run: () => { const e = app.tab(path).editor.ta; this.surround(path, e.selectionStart, e.selectionEnd, 'Exception'); } });
        out.push({ title: L('Kod üret… (getter, setter, constructor)', 'Generate… (getter, setter, constructor)'), run: () => this.generate(path) });
        out.push({ title: L('Importları düzenle', 'Organise imports'), run: () => this.organize(path) });
        return out;
      }
      if (!path.endsWith('.xml')) return out;
      const n = X.nodeAtOffset(X.parse(t).root, o);
      const a = n && n.attrs.find(x => o >= x.valueStart && o <= x.valueEnd);
      if (a && a.value && !a.value.startsWith('@')) {
        const def = A.attrDef(n.tag, a.name, ws.xmlContext(path)) || {};
        if (def.type === 'string') out.push({ title: L('Metni strings.xml içine taşı', 'Extract to a string resource'), run: async () => { const name = await this.extractString(ws.res.string(a.value)); if (name) app.edit(path, [{ start: a.valueStart, end: a.valueEnd, text: '@string/' + name }]); } });
        if (['color', 'drawable'].includes(def.type) && a.value[0] === '#') out.push({ title: L('Rengi colors.xml içine taşı', 'Extract to a color resource'), run: async () => { const name = await this.askName('color', 'renk'); if (name) { await ws.setValue('color', name, a.value); app.edit(path, [{ start: a.valueStart, end: a.valueEnd, text: '@color/' + name }]); } } });
        if (['dim', 'size'].includes(def.type) && /\d/.test(a.value)) out.push({ title: L('Ölçüyü dimens.xml içine taşı', 'Extract to a dimension resource'), run: async () => { const name = await this.askName('dimen', 'bosluk'); if (name) { await ws.setValue('dimen', name, a.value); app.edit(path, [{ start: a.valueStart, end: a.valueEnd, text: '@dimen/' + name }]); } } });
      }
      if (n && ws.kind(path) === 'layout') out.push({ title: L('Tasarım görünümünde göster', 'Show in the design view'), run: () => app.showInDesign(path, X.pathOf(n)) });
      return out;
    }
    statementStart(t, o) { const a = Math.max(t.lastIndexOf(';', o - 1), t.lastIndexOf('{', o - 1), t.lastIndexOf('}', o - 1)) + 1; return a + /^\s*/.exec(t.slice(a))[0].length; }
    indentAt(t, o) { const a = t.lastIndexOf('\n', o - 1) + 1; return /^[ \t]*/.exec(t.slice(a))[0]; }
    guessType(t, end) {
      const m = /^\s*=\s*([^;\n]+)/.exec(t.slice(end));
      if (!m) return 'int';
      const v = m[1].trim();
      const cast = /^\((\w+)\)/.exec(v);
      const made = /^new\s+([\w<>]+)/.exec(v);
      return cast ? cast[1] : made ? made[1] : /^"/.test(v) || /\.toString\(\)$|getText/.test(v) ? 'String' : /^(true|false)$/.test(v) ? 'boolean' : /\d\.\d|parseDouble/.test(v) ? 'double' : 'int';
    }
    surround(path, s, e, type) {
      const t = this.ws.text(path);
      let a = t.lastIndexOf('\n', s - 1) + 1;
      let b = t.indexOf('\n', Math.max(s, e - 1));
      if (b === -1) b = t.length;
      while (!/[;{}]\s*$/.test(t.slice(a, b)) && b < t.length) { b = t.indexOf('\n', b + 1); if (b === -1) b = t.length; }
      while (a > 0 && !t.slice(a, b).trim()) a = t.lastIndexOf('\n', a - 2) + 1;
      const ind = this.indentAt(t, a + 1);
      const body = t.slice(a, b).split('\n').map(l => (l.trim() ? '    ' + l : l)).join('\n');
      const name = type.split('.').pop();
      this.app.edit(path, [{ start: a, end: b, text: `${ind}try {\n${body}\n${ind}} catch (${name} e) {\n${ind}    e.printStackTrace();\n${ind}}` }]);
      if (type.includes('.')) this.addImport(path, type);
    }

    /* ---------- creating things ---------- */
    checkName(type) { return (v) => (!/^[a-z][a-z0-9_]*$/.test(v) && type !== 'id' ? L('Küçük harf, rakam ve _ kullan', 'Use lowercase letters, digits and _') : !/^[A-Za-z_]\w*$/.test(v) ? L('Harfle başlamalı; boşluk ve Türkçe karakter olmaz', 'Must start with a letter; no spaces') : this.ws.res.names[type].has(v) ? L('Bu ad kullanılıyor', 'This name is taken') : ''); }
    askName(type, value) { return prompt({ title: L('Yeni kaynak', 'New resource'), label: L('Ad', 'Name'), value, ok: L('Oluştur', 'Create'), cancel: L('Vazgeç', 'Cancel'), validate: this.checkName(type) }); }
    async extractString(value) {
      const res = this.ws.res;
      const same = Object.keys(res.values.string).find(k => res.values.string[k] === value);
      if (same) return same;
      const map = { ı: 'i', ğ: 'g', ü: 'u', ş: 's', ö: 'o', ç: 'c' };
      const guess = value.toLocaleLowerCase('tr').replace(/[ığüşöç]/g, c => map[c]).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^\d/, 'n$&').slice(0, 24).replace(/_+$/, '') || 'metin';
      const name = await this.askName('string', guess);
      if (name) await this.ws.setValue('string', name, value);
      return name;
    }
    async createResource(type, name) {
      const { app, ws } = this;
      if (type === 'layout' || type === 'menu') { await app.createItem(type, name); return; }
      if (type === 'drawable' || type === 'mipmap') { await app.createItem('shape', name); return; }
      if (type === 'id') {
        const layouts = [...ws.res.names.layout];
        const pick = (l) => {
          const w = ws.res.where.get('layout/' + l);
          const t = ws.text(w.path);
          const free = [];
          X.walk(X.parse(t).root, n => { if (X.getAttr(n, 'android:id') == null && n.tag !== 'requestFocus') free.push(n); });
          free.sort((a, b) => (a.children.length > 0) - (b.children.length > 0)); // containers last
          if (!free.length) { toast(L('Bu layoutta kimliksiz bileşen yok; tasarımda bir bileşen ekle', 'Every view in this layout has an id; add a view in the design')); app.open(w.path); return; }
          menu(innerWidth / 2 - 120, 160, free.slice(0, 20).map(n => ({ label: `${A.short(n.tag)} ${X.getAttr(n, 'android:text') || ''}`.trim(), run: () => { app.replaceText(w.path, X.setAttr(ws.text(w.path), n, 'android:id', '@+id/' + name)); app.open(w.path); } })));
        };
        if (layouts.length === 1) pick(layouts[0]); else menu(innerWidth / 2 - 120, 160, layouts.map(l => ({ label: l, run: () => pick(l) })));
        return;
      }
      if (['string', 'color', 'dimen'].includes(type)) await app.newValue(type, name);
      else toast(L('Bu kaynak türünü values klasöründe elle ekle', 'Add this resource type by hand in the values folder'));
    }
    /** Adds "public void name(View view)" to the activity that shows the layout. */
    createClickMethod(layoutPath, name) { this.insertMethod(this.ws.layoutOwner(layoutPath), `public void ${name}(View view) {\n        \n    }`, ['android.view.View']); }
    insertMethod(path, code, imports = []) {
      if (!path) { toast(L('Activity sınıfı bulunamadı', 'No activity class found'), 'error'); return; }
      const t = this.ws.text(path);
      const at = t.lastIndexOf('}');
      const before = t.slice(0, at).trimEnd();
      this.app.edit(path, [{ start: before.length, end: at, text: `\n\n    ${code}\n` }]);
      if (imports.length) this.addImport(path, imports);
      const now = this.ws.text(path);
      const s = now.lastIndexOf(code);
      const body = s + code.indexOf('{\n        ') + 10;
      this.app.open(path, { start: body, end: body });
    }
    createMethodFor(d, raw) {
      const m = /symbol:\s+method (\w+)\(([^)]*)\)/.exec(raw);
      const t = this.ws.text(d.path);
      const types = m[2] ? m[2].split(',').map(s => s.replace(/<.*/, '').split('.').pop().trim()) : [];
      const line = t.slice(t.lastIndexOf('\n', d.start - 1) + 1, d.start);
      const as = /(?:^|\s)(\w+)\s+\w+\s*=\s*$/.exec(line);
      const ret = as ? as[1] : /\b(if|while)\s*\(!?\s*$/.test(line) ? 'boolean' : 'void';
      const outer = /location:\s+class\s+[\w.]*?(\w+)$/m.exec(raw);
      const target = outer && this.ws.javaFiles().find(f => base(f.path) === outer[1] + '.java');
      this.insertMethod(target ? target.path : d.path, `${target && target.path !== d.path ? 'public' : 'private'} ${ret} ${m[1]}(${types.map((x, i) => `${x === '<null>' ? 'Object' : x} ${'abcdefgh'[i]}`).join(', ')}) {\n        ${ret === 'void' ? '' : `return ${ret === 'boolean' ? 'false' : /^(int|long|double|float|short|byte|char)$/.test(ret) ? '0' : 'null'};`}\n    }`);
    }
    /** What can be generated for the class in a file: { name, fields, life, activity, apply(choice) }. */
    async generator(path) {
      const out = await this.ws.lang('outline', { path }).catch(() => []);
      const cls = (out || []).find(c => c.children);
      if (!cls) return null;
      const fields = cls.children.filter(c => c.kind === 'field' && !c.modifiers.includes('static'));
      const has = new Set(cls.children.filter(c => c.kind === 'method').map(c => c.name));
      const typeOf = (f) => (/^[\w.<>\[\], ?]+/.exec(String(f.detail || '').replace(new RegExp(`\\s*\\b${f.name}\\b.*$`), '')) || ['Object'])[0].trim() || 'Object';
      const cap = (s) => s[0].toUpperCase() + s.slice(1);
      const LIFE = [['onStart', 'protected', '', ''], ['onResume', 'protected', '', ''], ['onPause', 'protected', '', ''], ['onStop', 'protected', '', ''], ['onDestroy', 'protected', '', ''], ['onSaveInstanceState', 'protected', 'Bundle outState', 'outState', 'android.os.Bundle'], ['onRestoreInstanceState', 'protected', 'Bundle savedInstanceState', 'savedInstanceState', 'android.os.Bundle']];
      const activity = /\bextends\s+\w*Activity\b/.test(this.ws.text(path));
      /** choice: { fields: [index], get, set, ctor, str, life: [name] } */
      const apply = (choice) => {
        const fs = fields.filter((_, i) => choice.fields.includes(i));
        const code = [];
        if (choice.ctor) code.push(`public ${cls.name}(${fs.map(f => `${typeOf(f)} ${f.name}`).join(', ')}) {\n${fs.map(f => `        this.${f.name} = ${f.name};`).join('\n')}\n    }`);
        for (const f of fs) {
          const ty = typeOf(f);
          const g = (ty === 'boolean' ? 'is' : 'get') + cap(f.name);
          if (choice.get && !has.has(g)) code.push(`public ${ty} ${g}() {\n        return ${f.name};\n    }`);
          if (choice.set && !has.has('set' + cap(f.name))) code.push(`public void set${cap(f.name)}(${ty} ${f.name}) {\n        this.${f.name} = ${f.name};\n    }`);
        }
        if (choice.str) code.push(`@Override\n    public String toString() {\n        return "${cls.name}{${fs.map((f, i) => `${i ? ', ' : ''}${f.name}=" + ${f.name} + "`).join('')}}";\n    }`);
        const imports = [];
        for (const l of LIFE) if (choice.life.includes(l[0])) { code.push(`@Override\n    ${l[1]} void ${l[0]}(${l[2]}) {\n        super.${l[0]}(${l[3]});\n    }`); if (l[4]) imports.push(l[4]); }
        if (!code.length) return;
        const t = this.ws.text(path);
        const at = cls.end - 1;
        const before = t.slice(0, at).trimEnd().length;
        this.app.edit(path, [{ start: before, end: at, text: `\n\n    ${code.join('\n\n    ')}\n` }]);
        if (imports.length) this.addImport(path, [...new Set(imports)]);
      };
      return { name: cls.name, activity, fields: fields.map(f => ({ name: f.name, type: typeOf(f) })), life: LIFE.map(l => l[0]).filter(n => !has.has(n)), apply };
    }
    async generate(path) {
      const g = await this.generator(path);
      if (!g) return;
      const { fields, activity } = g;
      dialog({
        title: L('Kod üret', 'Generate'),
        body: `<div class="gen"><fieldset><legend>${L('Alanlar', 'Fields')}</legend>${fields.map((f, i) => `<label><input type="checkbox" data-f="${i}" checked> ${esc(f.type)} <b>${esc(f.name)}</b></label>`).join('') || `<p class="st-hint">${L('Sınıfta alan yok', 'The class has no fields')}</p>`}</fieldset>
          <fieldset><legend>${L('Üretilecekler', 'Generate')}</legend><label><input type="checkbox" data-g="get" ${fields.length && !activity ? 'checked' : ''}> Getter</label><label><input type="checkbox" data-g="set" ${fields.length && !activity ? 'checked' : ''}> Setter</label>${activity ? '' : `<label><input type="checkbox" data-g="ctor"> Constructor</label><label><input type="checkbox" data-g="str"> toString()</label>`}</fieldset>
          ${activity ? `<fieldset><legend>${L('Yaşam döngüsü', 'Lifecycle')}</legend>${g.life.map(l => `<label><input type="checkbox" data-l="${l}"> ${l}()</label>`).join('')}</fieldset>` : ''}</div>`,
        actions: [{ label: L('Vazgeç', 'Cancel') }, { label: L('Üret', 'Generate'), primary: true, run: (dlg) => {
          const on = (s) => { const x = dlg.$(s); return Boolean(x && x.checked); };
          g.apply({ fields: fields.map((_, i) => i).filter(i => on(`[data-f="${i}"]`)), get: on('[data-g=get]'), set: on('[data-g=set]'), ctor: on('[data-g=ctor]'), str: on('[data-g=str]'), life: g.life.filter(l => on(`[data-l="${l}"]`)) });
          return true;
        } }]
      });
    }

    /* ---------- navigation ---------- */
    /** What the caret is on in an XML file. */
    xmlTarget(path, o) {
      const t = this.ws.text(path);
      const n = X.nodeAtOffset(X.parse(t).root, o);
      if (!n) return null;
      const a = n.attrs.find(x => o >= x.start && o <= x.end);
      if (a) {
        const m = /^@\+?(\w+)\/([\w.]+)$/.exec(a.value);
        if (m) return { type: m[1], name: m[2], start: a.valueEnd - m[2].length, end: a.valueEnd, id: a.value.startsWith('@+') };
        if (a.name === 'android:onClick') return { method: a.value, start: a.valueStart, end: a.valueEnd };
        if (n.parent && n.parent.tag === 'resources' && a.name === 'name') return { type: /array$/.test(n.tag) ? 'array' : n.tag, name: a.value, start: a.valueStart, end: a.valueEnd, id: true };
        if (/:name$|:context$|parentActivityName$/.test(a.name) && /^\.?[\w.]+$/.test(a.value)) return { cls: a.value.split('.').pop(), start: a.valueStart, end: a.valueEnd };
        return null;
      }
      if (n.tag.includes('.') && o >= n.nameStart && o <= n.nameEnd) return { cls: n.tag.split('.').pop(), start: n.nameStart, end: n.nameEnd };
      const text = /@(\w+)\/([\w.]+)/.exec(t.slice(n.openEnd, n.closeStart || n.openEnd));
      return text && !n.children.length ? { type: text[1], name: text[2], start: n.openEnd, end: n.closeStart } : null;
    }
    xmlHover(path, o) {
      const x = this.xmlTarget(path, o);
      if (!x || !x.type) return null;
      const res = this.ws.res;
      const v = x.type === 'color' ? res.color('@color/' + x.name) : (res.values[x.type] || {})[x.name];
      const w = res.where.get(x.type + '/' + x.name);
      if (v === undefined && !w) return null;
      return { start: x.start, end: Math.max(x.end, x.start + 1), html: `<div class="ce-sigline ce-on">${x.type === 'color' ? `<i class="ce-swatch" style="background:${esc(v)}"></i>` : ''}${esc(Array.isArray(v) ? v.join(', ') : v === undefined ? x.name : v)}</div>${w ? `<div class="ce-owner">${esc(base(w.path))}</div>` : ''}` };
    }
    async goTo(path, o) {
      const { ws, app } = this;
      if (path.endsWith('.xml')) {
        const x = this.xmlTarget(path, o);
        if (!x) return;
        if (x.type) { if (x.id) this.usagesOfResource(x.type, x.name); else this.openResource(x.type, x.name); return; }
        if (x.method) { this.goToMethod(x.method); return; }
        const f = ws.javaFiles().find(j => base(j.path) === x.cls + '.java');
        if (f) app.open(f.path);
        return;
      }
      if (!path.endsWith('.java')) return;
      let r;
      try { r = await ws.lang('definition', { path, offset: o }); } catch (e) { toast(errorText(e), 'error'); return; }
      if (!r) return;
      if (r.resource) this.openResource(r.resource.type, r.resource.name);
      else if (r.external) toast(`${r.signature}${r.owner ? ` — ${r.owner}` : ''}`, '', r.owner && /^android/.test(r.owner) ? { label: L('Belgeler', 'Docs'), run: () => openUrl('https://developer.android.com/reference/' + r.owner.split('.').join('/').replace(/\/([A-Z]\w*)\/(?=[A-Z])/g, '/$1.')) } : undefined);
      else if (r.path === path && o >= r.start && o <= r.end) this.usages(path, o);
      else app.open(r.path, { start: r.start, end: r.end, mode: 'code' });
    }
    goToMethod(name) {
      for (const f of this.ws.javaFiles()) { const m = new RegExp(`\\bvoid\\s+(${name})\\s*\\(`).exec(f.text); if (m) { const s = m.index + m[0].indexOf(name); this.app.open(f.path, { start: s, end: s + name.length }); return; } }
      toast(L(`"${name}" metodu bulunamadı`, `Method "${name}" was not found`), 'error');
    }
    openResource(type, name) {
      const w = this.ws.res.where.get(type + '/' + name) || this.ws.res.where.get(type + '/' + name.replace(/_/g, '.'));
      if (!w) { toast(L(`Kaynak yok: ${type}/${name}`, `No such resource: ${type}/${name}`), 'error'); return; }
      this.app.open(w.path, w.end ? { start: w.start, end: w.end, mode: 'code' } : {});
    }
    usagesOfResource(type, name) { this.app.dock.show('find'); this.app.find.show(L(`${type}/${name} kullanımları`, `Usages of ${type}/${name}`), this.ws.resourceUses(type, name)); }
    async usages(path, o) {
      if (path.endsWith('.xml')) { const x = this.xmlTarget(path, o); if (x && x.type) this.usagesOfResource(x.type, x.name); return; }
      const def = await this.ws.lang('definition', { path, offset: o }).catch(() => null);
      if (def && def.resource) { this.usagesOfResource(def.resource.type, def.resource.name); return; }
      const r = await this.ws.lang('references', { path, offset: o }).catch((e) => { toast(errorText(e), 'error'); return null; });
      if (!r) { toast(L('İmleç bir adın üzerinde değil', 'The caret is not on a name')); return; }
      this.app.dock.show('find');
      this.app.find.show(L(`"${r.name}" kullanımları`, `Usages of "${r.name}"`), r.items);
    }

    /* ---------- rename ---------- */
    async rename(path, o) {
      const { ws } = this;
      if (path.endsWith('.xml')) {
        const x = this.xmlTarget(path, o);
        if (!x) { toast(L('İmleci bir kimlik veya kaynak adının üzerine getir', 'Put the caret on an id or a resource name')); return; }
        if (x.type) { this.renameResource(x.type, x.name); return; }
        if (x.method) { const f = ws.javaFiles().find(j => new RegExp(`\\bvoid\\s+${x.method}\\s*\\(`).test(j.text)); if (f) this.rename(f.path, f.text.search(new RegExp(`\\b${x.method}\\s*\\(`))); }
        return;
      }
      const def = await ws.lang('definition', { path, offset: o }).catch(() => null);
      if (def && def.resource) { this.renameResource(def.resource.type, def.resource.name); return; }
      const r = await ws.lang('references', { path, offset: o }).catch((e) => { toast(errorText(e), 'error'); return null; });
      if (!r) { toast(L('İmleç bir adın üzerinde değil', 'The caret is not on a name')); return; }
      if (!r.canRename) { toast(L(`"${r.name}" Android'e ait olduğu için değiştirilemez`, `"${r.name}" belongs to a library and cannot be renamed`), 'error'); return; }
      const files = new Set(r.items.map(i => i.path)).size;
      const name = await prompt({ title: L('Yeniden adlandır', 'Rename'), label: L(`"${r.name}" için yeni ad`, `New name for "${r.name}"`), value: r.name, ok: L('Değiştir', 'Rename'), cancel: L('Vazgeç', 'Cancel'), hint: L(`${files} dosyada ${r.items.length} yer değişecek`, `${r.items.length} places in ${files} files will change`), validate: v => (!/^[A-Za-z_$\u00c0-\u024f][\w$\u00c0-\u024f]*$/.test(v) || window.StudioSyntax.KEYWORDS.has(v) ? L('Geçersiz Java adı', 'Not a valid Java name') : '') });
      if (!name || name === r.name) return;
      const owner = ws.javaFiles().find(f => base(f.path) === r.name + '.java' && r.items.some(i => i.path === f.path && i.isDefinition));
      ws.replaceRanges(r.items, name);
      // XML mentions the class or the click method by name.
      const isType = /class|interface|enum/.test(r.kind);
      for (const f of ws.files.values()) {
        if (f.text == null || !f.path.endsWith('.xml')) continue;
        const re = isType ? new RegExp(`((?:android:name|tools:context|android:parentActivityName)\\s*=\\s*"(?:[\\w.]*\\.)?)${r.name}(?=")`, 'g') : r.kind === 'method' ? new RegExp(`(android:onClick\\s*=\\s*")${r.name}(?=")`, 'g') : null;
        if (re && re.test(f.text)) ws.setText(f.path, f.text.replace(re, `$1${name}`), 'tool');
      }
      if (isType && owner) await this.app.moveFile(owner.path, owner.path.replace(/[^/]+$/, name + '.java'));
    }
    /** Moving a class to another package changes its package line and the imports that name it. */
    updatePackage(from, to) {
      const ws = this.ws;
      const src = ws.project.srcPrefix;
      const dir = (p) => p.slice(0, p.lastIndexOf('/'));
      if (!from.endsWith('.java') || !from.startsWith(src) || !to.startsWith(src) || dir(from) === dir(to)) return;
      const fq = (p) => p.slice(src.length).replace(/\.java$/, '').split('/').join('.');
      const a = fq(from);
      const b = fq(to);
      const text = ws.text(from);
      ws.setText(from, text.replace(/^(\s*package\s+)[\w.]+/m, `$1${b.replace(/\.[^.]+$/, '')}`), 'tool');
      for (const f of ws.files.values()) if (f.text != null && f.path !== from && f.text.includes(a)) ws.setText(f.path, f.text.replace(new RegExp(`(?<![\\w.])${a.replace(/\./g, '\\.')}(?!\\w)`, 'g'), b), 'tool');
      const cls = a.split('.').pop();
      for (const f of ws.javaFiles()) if (f.path !== from && dir(f.path) === dir(from) && new RegExp(`\\b${cls}\\b`).test(f.text)) this.addImport(f.path, b);
      const old = a.replace(/\.[^.]+$/, '');
      if (/(?<![\w.])R\./.test(text) && old === ws.project.packageName) this.addImport(from, old + '.R');
    }
    async renameResource(type, name) {
      const { ws, app } = this;
      const next = await prompt({ title: L('Kaynağı yeniden adlandır', 'Rename resource'), label: `${type}/${name}`, value: name, ok: L('Değiştir', 'Rename'), cancel: L('Vazgeç', 'Cancel'), hint: L(`${ws.resourceUses(type, name).length} yer değişecek`, `${ws.resourceUses(type, name).length} places will change`), validate: v => (v === name ? '' : this.checkName(type)(v)) });
      if (!next || next === name) return;
      await this.applyResourceRename(type, name, next);
      if (app.resources) app.resources.render();
    }
    async applyResourceRename(type, name, next) {
      const { ws, app } = this;
      const w = ws.res.where.get(type + '/' + name);
      ws.replaceRanges(ws.resourceUses(type, name), next);
      if (w && FILE_TYPES.has(type)) {
        for (const p of [...ws.files.keys()].filter(f => f.startsWith(ws.project.resPrefix) && f.slice(ws.project.resPrefix.length).split('/')[0].split('-')[0] === type && base(f).replace(/\.9\.png$|\.[^.]+$/, '') === name)) await app.moveFile(p, p.replace(/[^/]+$/, next + base(p).slice(name.length)));
      }
    }
    async removeResource(type, name) {
      const { ws, app } = this;
      const uses = ws.resourceUses(type, name).filter(u => { const w = ws.res.where.get(type + '/' + name); return !(w && w.path === u.path && w.start === u.start); });
      const w = ws.res.where.get(type + '/' + name);
      if (!w) return;
      if (FILE_TYPES.has(type)) { app.removePath(w.path, uses.length); return; }
      if (uses.length && !(await window.StudioUI.confirm({ title: L('Kaynağı sil', 'Delete resource'), text: L(`${type}/${name} ${uses.length} yerde kullanılıyor. Yine de silinsin mi?`, `${type}/${name} is used in ${uses.length} places. Delete it anyway?`), ok: L('Sil', 'Delete'), cancel: L('Vazgeç', 'Cancel'), danger: true }))) return;
      const t = ws.text(w.path);
      const n = X.nodeAtOffset(X.parse(t).root, w.start);
      app.replaceText(w.path, X.removeNode(t, n));
    }
  }
  window.StudioIntel = Intel;
})();
