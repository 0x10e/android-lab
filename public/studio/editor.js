/*
 * CodeEditor: a dependency-free code editor built on a native textarea.
 * The textarea keeps caret, selection, IME and accessibility native; coloured
 * text, squiggles and highlights are drawn on layers underneath it.
 */
(function () {
  'use strict';
  const { tokenize, toHtml, esc } = window.StudioSyntax;
  const PAIRS = { '(': ')', '[': ']', '{': '}', '"': '"', "'": "'" };
  const CLOSERS = new Set([')', ']', '}', '"', "'"]);
  const PAD_TOP = 8;
  const PAD_LEFT = 10;

  const DEFAULTS = {
    fontSize: 13, lineHeight: 1.6, tabSize: 4, ligatures: false, autoClose: true, autoPopup: true,
    highlightLine: true, showWhitespace: false, guides: true, hoverDocs: true
  };

  class CodeEditor {
    constructor(host, opts = {}) {
      this.host = host;
      this.lang = opts.lang || 'text';
      this.provider = opts.provider || {};
      this.onChange = opts.onChange || (() => {});
      this.onCursor = opts.onCursor || (() => {});
      this.onGutter = opts.onGutter || null; // (line, event) for a click on a line number and for its context menu
      this.labels = opts.labels || ((_tr, en) => en);
      this.options = { ...DEFAULTS, ...(opts.options || {}) };
      this.diagnostics = [];
      this.undoStack = [];
      this.redoStack = [];
      this.changedLines = new Set();
      this.find = { open: false, matches: [], index: -1 };
      this.pop = null;
      this.reqId = 0;
      this.build(opts.readOnly);
      this.ta.value = String(opts.text || '').replace(/\r\n/g, '\n');
      this.last = this.snapshot();
      this.applyOptions();
    }

    build(readOnly) {
      const root = document.createElement('div');
      root.className = 'ce';
      root.innerHTML = `
        <div class="ce-find" hidden></div>
        <div class="ce-scroll">
          <div class="ce-gutter" aria-hidden="true"></div>
          <div class="ce-stage">
            <div class="ce-deco" aria-hidden="true"></div>
            <div class="ce-debug" aria-hidden="true"></div>
            <pre class="ce-code" aria-hidden="true"></pre>
            <textarea class="ce-input" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" wrap="off"></textarea>
            <div class="ce-squiggles" aria-hidden="true"></div>
          </div>
        </div>
        <div class="ce-marks" aria-hidden="true"></div>`;
      this.root = root;
      this.scroller = root.querySelector('.ce-scroll');
      this.gutter = root.querySelector('.ce-gutter');
      this.stage = root.querySelector('.ce-stage');
      this.deco = root.querySelector('.ce-deco');
      this.debugLayer = root.querySelector('.ce-debug');
      this.code = root.querySelector('.ce-code');
      this.ta = root.querySelector('.ce-input');
      this.squiggles = root.querySelector('.ce-squiggles');
      this.marks = root.querySelector('.ce-marks');
      this.findBar = root.querySelector('.ce-find');
      this.ta.readOnly = Boolean(readOnly);
      this.ta.setAttribute('aria-label', this.labels('Kod editörü', 'Code editor'));
      this.host.appendChild(root);

      this.ta.addEventListener('input', (e) => this.handleInput(e));
      this.ta.addEventListener('keydown', (e) => this.handleKey(e));
      this.ta.addEventListener('beforeinput', (e) => {
        if (e.inputType === 'historyUndo') { e.preventDefault(); this.undo(); }
        if (e.inputType === 'historyRedo') { e.preventDefault(); this.redo(); }
      });
      this.ta.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== this.ta) this.closePopup(); }, 120));
      const sel = () => { if (document.activeElement === this.ta) this.cursorMoved(); };
      this.ta.addEventListener('keyup', sel);
      this.ta.addEventListener('mouseup', () => setTimeout(sel));
      this.ta.addEventListener('select', sel);
      this.ta.addEventListener('mousedown', () => this.closePopup());
      this.ta.addEventListener('click', (e) => {
        if ((e.ctrlKey || e.metaKey) && this.provider.definition) this.provider.definition(this.ta.selectionStart);
      });
      this.ta.addEventListener('mousemove', (e) => this.handleHover(e));
      this.ta.addEventListener('mouseleave', () => { clearTimeout(this.hoverTimer); this.scheduleTipClose(); });
      this.scroller.addEventListener('scroll', () => { this.closeTip(); this.positionPopup(); }, { passive: true });
      this.gutter.addEventListener('click', (e) => {
        const line = this.gutterLine(e);
        if (!line) return;
        const d = this.diagnostics.find(x => this.pos(x.start).line === line);
        // The dot of a problem is left of the number; the number itself belongs to the breakpoint.
        if (this.onGutter && !(d && e.clientX - this.gutter.getBoundingClientRect().left < 14)) { this.onGutter(line, e); return; }
        this.gotoLine(line);
        if (d) { this.setSelection(d.start, d.start); this.showFixes(); }
      });
      this.gutter.addEventListener('contextmenu', (e) => { const line = this.onGutter && this.gutterLine(e); if (line) { e.preventDefault(); this.onGutter(line, e); } });
      root.classList.toggle('ce-points', Boolean(this.onGutter));
      this.resizeObs = new ResizeObserver(() => { if (this.root.offsetWidth) this.layout(); });
      this.resizeObs.observe(this.scroller);
    }

    gutterLine(e) { const line = Math.floor((e.clientY - this.gutter.getBoundingClientRect().top - PAD_TOP) / this.lh) + 1; return line > 0 && line <= this.lineStarts().length ? line : 0; }

    destroy() { this.resizeObs.disconnect(); this.closePopup(); this.closeTip(); this.root.remove(); }

    /* ---------- text model ---------- */
    get text() { return this.ta.value; }
    getText() { return this.ta.value; }
    snapshot() { return { text: this.ta.value, s: this.ta.selectionStart, e: this.ta.selectionEnd }; }

    pushUndo(kind) {
      const now = Date.now();
      const merge = kind && kind === this.undoKind && now - this.undoAt < 900 && this.undoStack.length;
      if (!merge) {
        this.undoStack.push(this.last);
        if (this.undoStack.length > 300) this.undoStack.shift();
      }
      this.undoKind = kind;
      this.undoAt = now;
      this.redoStack = [];
    }

    /** Replaces the whole document as one undoable step. */
    setText(text, { sel, source = 'api', undo = true } = {}) {
      const t = String(text).replace(/\r\n/g, '\n');
      if (t === this.ta.value) return;
      if (undo) this.pushUndo(null); else { this.undoStack = []; this.redoStack = []; }
      const old = this.ta.value;
      const s = sel ? sel[0] : Math.min(this.ta.selectionStart, t.length);
      const e = sel ? sel[1] : s;
      this.ta.value = t;
      this.ta.setSelectionRange(s, e);
      this.changed(old, source);
    }

    /** Replaces [from, to) as one undoable step and places the caret. */
    replace(from, to, insert, caretStart, caretEnd, kind = null) {
      if (this.ta.readOnly) return;
      this.pushUndo(kind);
      const old = this.ta.value;
      this.ta.value = old.slice(0, from) + insert + old.slice(to);
      const cs = caretStart == null ? from + insert.length : caretStart;
      this.ta.setSelectionRange(cs, caretEnd == null ? cs : caretEnd);
      this.changed(old, 'user');
      this.reveal();
    }

    applyEdits(edits) {
      let t = this.ta.value;
      let caret = this.ta.selectionStart;
      for (const ed of [...edits].sort((a, b) => b.start - a.start)) {
        t = t.slice(0, ed.start) + ed.text + t.slice(ed.end);
        if (ed.end <= caret) caret += ed.text.length - (ed.end - ed.start);
        else if (ed.start < caret) caret = ed.start + ed.text.length;
      }
      this.setText(t, { sel: [caret, caret], source: 'user' });
    }

    handleInput(e) {
      const old = this.last.text;
      const type = e.inputType || '';
      const data = e.data || '';
      const kind = type === 'insertText' && data.length === 1 && !/\s/.test(data) ? 'type' : (type.startsWith('deleteContent') ? 'del' : null);
      this.pushUndo(kind);
      this.changed(old, 'user');
      if (this.lang === 'xml' && data === '>' ) this.closeXmlTag();
      if (this.lang === 'xml' && data === '/') this.completeXmlClose();
      if (e.isComposing) return;
      if (type === 'insertText') {
        if (/[\w$\u00c0-\u024f]/.test(data) || data === '.' || (this.lang === 'xml' && /[<:"@/ ]/.test(data))) this.requestCompletion(false);
        else this.closePopup();
        if (data === '(' || data === ',') this.requestSignature();
      } else if (this.pop && type.startsWith('delete')) this.requestCompletion(false);
      else if (type !== 'insertCompositionText') this.closePopup();
    }

    changed(old, source) {
      const t = this.ta.value;
      // Single changed span between old and new text, used to keep squiggles in place until the next check.
      let a = 0;
      const max = Math.min(old.length, t.length);
      while (a < max && old.charCodeAt(a) === t.charCodeAt(a)) a++;
      let b = 0;
      while (b < max - a && old.charCodeAt(old.length - 1 - b) === t.charCodeAt(t.length - 1 - b)) b++;
      const oldEnd = old.length - b;
      const delta = t.length - old.length;
      this.diagnostics = this.diagnostics.filter(d => !(d.start >= a && d.end <= oldEnd && d.end > d.start && oldEnd > a)).map(d => (
        d.start >= oldEnd ? { ...d, start: d.start + delta, end: d.end + delta } : d.end >= oldEnd ? { ...d, end: Math.max(d.start + 1, d.end + delta) } : d));
      this.last = this.snapshot();
      this.lines = null;
      this.render();
      if (this.find.open) this.runFind(false);
      this.onChange(t, { source, start: a, oldEnd, newEnd: t.length - b });
      this.cursorMoved();
    }

    undo() { this.travel(this.undoStack, this.redoStack); }
    redo() { this.travel(this.redoStack, this.undoStack); }
    travel(from, to) {
      if (!from.length) return;
      const st = from.pop();
      const old = this.ta.value;
      to.push(this.snapshot());
      this.ta.value = st.text;
      this.ta.setSelectionRange(st.s, st.e);
      this.undoKind = null;
      this.closePopup();
      this.changed(old, 'undo');
      this.reveal();
    }

    /* ---------- geometry ---------- */
    lineStarts() {
      if (this.lines) return this.lines;
      const t = this.ta.value;
      const out = [0];
      for (let i = t.indexOf('\n'); i !== -1; i = t.indexOf('\n', i + 1)) out.push(i + 1);
      this.lines = out;
      return out;
    }
    pos(offset) {
      const ls = this.lineStarts();
      let lo = 0;
      let hi = ls.length - 1;
      while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (ls[mid] <= offset) lo = mid; else hi = mid - 1; }
      return { line: lo + 1, col: offset - ls[lo] + 1 };
    }
    offsetAt(line, col = 1) {
      const ls = this.lineStarts();
      const l = Math.max(1, Math.min(line, ls.length));
      const end = l < ls.length ? ls[l] - 1 : this.ta.value.length;
      return Math.min(ls[l - 1] + Math.max(0, col - 1), end);
    }
    visualCol(lineStart, offset) {
      let c = 0;
      const t = this.ta.value;
      for (let i = lineStart; i < offset; i++) c += t[i] === '\t' ? this.options.tabSize - (c % this.options.tabSize) : 1;
      return c;
    }
    coords(offset) {
      const p = this.pos(offset);
      const ls = this.lineStarts()[p.line - 1];
      return { x: PAD_LEFT + this.visualCol(ls, offset) * this.cw, y: PAD_TOP + (p.line - 1) * this.lh, line: p.line };
    }
    offsetFromPoint(clientX, clientY) {
      const r = this.stage.getBoundingClientRect();
      const line = Math.floor((clientY - r.top - PAD_TOP) / this.lh);
      const ls = this.lineStarts();
      if (line < 0 || line >= ls.length) return -1;
      const vc = Math.floor((clientX - r.left - PAD_LEFT) / this.cw);
      if (vc < 0) return -1;
      const end = line + 1 < ls.length ? ls[line + 1] - 1 : this.ta.value.length;
      for (let o = ls[line], c = 0; o < end; o++) {
        c += this.ta.value[o] === '\t' ? this.options.tabSize - (c % this.options.tabSize) : 1;
        if (c > vc) return o;
      }
      return -1;
    }

    setOptions(o) { Object.assign(this.options, o); this.applyOptions(); }
    applyOptions() {
      const o = this.options;
      this.root.style.setProperty('--ce-fs', o.fontSize + 'px');
      this.root.style.setProperty('--ce-tab', o.tabSize);
      this.root.classList.toggle('ce-lig', o.ligatures);
      this.root.classList.toggle('ce-noline', !o.highlightLine);
      this.layout();
    }
    layout() {
      const probe = document.createElement('span');
      probe.className = 'ce-probe';
      probe.textContent = 'x'.repeat(100);
      this.stage.appendChild(probe);
      const w = probe.getBoundingClientRect().width / 100;
      probe.remove();
      if (!w) return;
      this.cw = w;
      this.lh = Math.round(this.options.fontSize * this.options.lineHeight);
      this.root.style.setProperty('--ce-lh', this.lh + 'px');
      this.render();
      this.cursorMoved(true);
    }

    render() {
      if (!this.cw) return;
      const t = this.ta.value;
      const ls = this.lineStarts();
      this.tokens = tokenize(t, this.lang);
      let html = toHtml(t, this.tokens);
      if (this.options.showWhitespace) html = html.replace(/ (?![^<]*>)/g, '<i class="ce-ws"> </i>');
      this.code.innerHTML = html + '\n';
      let longest = 0;
      for (let i = 0; i < ls.length; i++) longest = Math.max(longest, (i + 1 < ls.length ? ls[i + 1] - 1 : t.length) - ls[i]);
      this.stage.style.height = Math.max(ls.length * this.lh + PAD_TOP * 2 + this.lh * 6, this.scroller.clientHeight) + 'px';
      this.stage.style.minWidth = (longest + 6) * this.cw + PAD_LEFT * 2 + 'px';
      this.renderGutter();
      this.renderSquiggles();
      this.renderGuides(t, ls);
      this.renderDebug();
    }

    /** { points: Map(line -> { cls, title }), exec: { line, cls } | null, inline: Map(line -> text) } */
    setDebug(debug) { this.debug = debug; this.renderGutter(); this.renderDebug(); }
    renderDebug() {
      const d = this.debug;
      if (!d || !this.cw) return;
      const ls = this.lineStarts();
      const top = (line) => `top:${PAD_TOP + (line - 1) * this.lh}px`;
      let html = '';
      for (const [line, p] of d.points) if (/ce-bp-on/.test(p.cls) && !(d.exec && d.exec.line === line)) html += `<div class="ce-bpline" style="${top(line)}"></div>`;
      if (d.exec) html += `<div class="${d.exec.cls}" style="${top(d.exec.line)}"></div>`;
      for (const [line, text] of d.inline) {
        if (line > ls.length) continue;
        const end = line < ls.length ? ls[line] - 1 : this.ta.value.length;
        html += `<span class="ce-inline" style="${top(line)};left:${PAD_LEFT + (this.visualCol(ls[line - 1], end) + 3) * this.cw}px">${esc(text)}</span>`;
      }
      this.debugLayer.innerHTML = html;
    }

    renderGutter() {
      const count = this.lineStarts().length;
      const sev = new Map();
      for (const d of this.diagnostics) {
        const l = this.pos(d.start).line;
        if (sev.get(l) !== 'error') sev.set(l, d.severity);
      }
      let html = '';
      for (let i = 1; i <= count; i++) {
        const s = sev.get(i);
        const p = this.debug && this.debug.points.get(i);
        const cls = [s && 'ce-' + s, p && 'ce-bp ' + p.cls, this.debug && this.debug.exec && this.debug.exec.line === i && 'ce-here'].filter(Boolean).join(' ');
        html += `<div data-l="${i}"${cls ? ` class="${cls}"` : ''}${p && p.title ? ` title="${esc(p.title)}"` : ''}>${this.colors && this.colors.has(i) ? `<i class="ce-swatch" style="background:${this.colors.get(i)}"></i>` : ''}${i}</div>`;
      }
      this.gutter.innerHTML = html;
      this.gutter.style.minWidth = Math.max(3, String(count).length) * this.cw + 26 + 'px';
      if (this.lineNow) this.markLine(this.lineNow);
    }

    renderGuides(t, ls) {
      this.guideHtml = '';
      if (!this.options.guides || ls.length > 2500) return;
      const unit = 4;
      let prev = 0;
      const runs = [];
      for (let i = 0; i < ls.length; i++) {
        const end = i + 1 < ls.length ? ls[i + 1] - 1 : t.length;
        const line = t.slice(ls[i], end);
        const ind = line.trim() ? Math.floor(/^ */.exec(line)[0].length / unit) : prev;
        prev = ind;
        for (let g = 1; g < ind; g++) {
          const r = runs[g];
          if (r && r.end === i) r.end = i + 1;
          else { if (r) this.guideHtml += this.guide(g, r); runs[g] = { start: i, end: i + 1 }; }
        }
      }
      runs.forEach((r, g) => { if (r) this.guideHtml += this.guide(g, r); });
    }
    guide(g, r) {
      return `<div class="ce-guide" style="left:${PAD_LEFT + g * 4 * this.cw}px;top:${PAD_TOP + r.start * this.lh}px;height:${(r.end - r.start) * this.lh}px"></div>`;
    }

    /* Rectangles for a text range, one per visual line. */
    rects(start, end, cls, minWidth = 0) {
      const ls = this.lineStarts();
      let html = '';
      const a = this.pos(start).line;
      const b = this.pos(Math.max(start, end)).line;
      for (let l = a; l <= b && l < a + 60; l++) {
        const from = l === a ? start : ls[l - 1];
        const to = l === b ? end : ls[l] - 1;
        const x1 = this.visualCol(ls[l - 1], from) * this.cw;
        const x2 = this.visualCol(ls[l - 1], to) * this.cw;
        html += `<div class="${cls}" style="left:${PAD_LEFT + x1}px;top:${PAD_TOP + (l - 1) * this.lh}px;width:${Math.max(minWidth, x2 - x1)}px"></div>`;
      }
      return html;
    }
    renderSquiggles() {
      this.squiggles.innerHTML = this.diagnostics.slice(0, 200).map(d => this.rects(d.start, Math.max(d.end, d.start + 1), `ce-sq ce-sq-${d.severity}${/unused/.test(d.code || '') ? ' ce-unused' : ''}`, this.cw)).join('');
      const total = this.lineStarts().length;
      this.marks.innerHTML = this.diagnostics.slice(0, 200).map(d => `<i class="ce-mark-${d.severity}" style="top:${((this.pos(d.start).line - 1) / Math.max(total, 1)) * 100}%"></i>`).join('');
    }
    setDiagnostics(list) {
      const max = this.ta.value.length;
      this.diagnostics = list.map(d => ({ ...d, start: Math.min(d.start, max), end: Math.min(d.end, max) }));
      this.renderGutter();
      this.renderSquiggles();
    }
    setGutterColors(map) { this.colors = map; this.renderGutter(); }

    markLine(line) {
      const prev = this.gutter.querySelector('.ce-now');
      if (prev) prev.classList.remove('ce-now');
      const g = this.gutter.children[line - 1];
      if (g) g.classList.add('ce-now');
      this.lineNow = line;
    }

    cursorMoved(force) {
      if (!this.cw) return;
      const s = this.ta.selectionStart;
      const e = this.ta.selectionEnd;
      if (!force && this.lastCursor === `${s}:${e}:${this.ta.value.length}` && this.decoDone) return;
      this.lastCursor = `${s}:${e}:${this.ta.value.length}`;
      this.decoDone = true;
      this.last.s = s;
      this.last.e = e;
      const p = this.pos(s);
      let html = `<div class="ce-line" style="top:${PAD_TOP + (p.line - 1) * this.lh}px"></div>` + (this.guideHtml || '');
      for (const m of this.find.matches.slice(0, 500)) html += this.rects(m[0], m[1], 'ce-match' + (m === this.find.matches[this.find.index] ? ' ce-match-now' : ''));
      if (s === e) {
        html += this.occurrences(s);
        for (const b of this.matchBracket(s)) html += this.rects(b, b + 1, 'ce-bracket');
      }
      this.deco.innerHTML = html;
      this.markLine(p.line);
      this.onCursor({ line: p.line, col: p.col, offset: s, selected: e - s });
      if (this.pop && this.pop.type === 'complete' && (s < this.pop.from || s !== e)) this.closePopup();
    }

    occurrences(at) {
      const w = this.wordAt(at);
      if (!w || w.text.length < 2 || !this.tokens) return '';
      const hits = this.tokens.filter(t => t.end - t.start === w.text.length && !['kw', 'cmt', 'str', 'num', 'tag'].includes(t.cls) && this.ta.value.startsWith(w.text, t.start));
      return hits.length > 1 && hits.length < 400 ? hits.map(h => this.rects(h.start, h.end, 'ce-occ')).join('') : '';
    }
    wordAt(offset) {
      const t = this.ta.value;
      let a = offset;
      let b = offset;
      while (a > 0 && /[\w$\u00c0-\u024f]/.test(t[a - 1])) a--;
      while (b < t.length && /[\w$\u00c0-\u024f]/.test(t[b])) b++;
      return b > a ? { start: a, end: b, text: t.slice(a, b) } : null;
    }
    matchBracket(at) {
      if (!this.tokens || this.lang === 'xml') return [];
      const list = this.tokens.filter(t => t.cls === 'punc' && t.end - t.start === 1 && '()[]{}'.includes(this.ta.value[t.start]));
      let i = list.findIndex(t => t.start === at - 1);
      if (i === -1) i = list.findIndex(t => t.start === at);
      if (i === -1) return [];
      const ch = this.ta.value[list[i].start];
      const open = '([{'.includes(ch);
      const mate = open ? PAIRS[ch] : { ')': '(', ']': '[', '}': '{' }[ch];
      let depth = 0;
      for (let k = i; k >= 0 && k < list.length; k += open ? 1 : -1) {
        const c = this.ta.value[list[k].start];
        if (c === ch) depth++;
        else if (c === mate && --depth === 0) return [list[i].start, list[k].start];
      }
      return [];
    }
    tokenAt(offset) {
      return (this.tokens || []).find(t => offset > t.start && offset < t.end) || null;
    }

    reveal(center) {
      const c = this.coords(this.ta.selectionEnd);
      const sc = this.scroller;
      const gw = this.gutter.offsetWidth;
      if (center || c.y < sc.scrollTop + this.lh) sc.scrollTop = c.y - (center ? sc.clientHeight / 2.6 : this.lh);
      else if (c.y + this.lh * 2 > sc.scrollTop + sc.clientHeight) sc.scrollTop = c.y + this.lh * 2.5 - sc.clientHeight;
      if (c.x < sc.scrollLeft + 20) sc.scrollLeft = Math.max(0, c.x - 60);
      else if (c.x > sc.scrollLeft + sc.clientWidth - gw - 30) sc.scrollLeft = c.x - sc.clientWidth + gw + 80;
    }
    setSelection(s, e = s, { center = true, focus = true } = {}) {
      if (focus) this.ta.focus({ preventScroll: true });
      this.ta.setSelectionRange(s, e);
      this.cursorMoved(true);
      this.reveal(center);
    }
    gotoLine(line, col = 1) { const o = this.offsetAt(line, col); this.setSelection(o, o); }
    focus() { this.ta.focus({ preventScroll: true }); }

    /* ---------- editing commands ---------- */
    selectedLines() {
      const t = this.ta.value;
      const s = this.ta.selectionStart;
      let e = this.ta.selectionEnd;
      if (e > s && t[e - 1] === '\n') e--;
      const a = t.lastIndexOf('\n', s - 1) + 1;
      const nl = t.indexOf('\n', e);
      return { a, b: nl === -1 ? t.length : nl, s, e: this.ta.selectionEnd };
    }
    mapLines(fn) {
      const { a, b, s, e } = this.selectedLines();
      const before = this.ta.value.slice(a, b);
      const after = before.split('\n').map(fn).join('\n');
      if (before === after) return;
      const first = after.split('\n')[0].length - before.split('\n')[0].length;
      this.replace(a, b, after, Math.max(a, s + first), Math.max(a, e + after.length - before.length));
    }
    indent(out) {
      const unit = ' '.repeat(this.options.tabSize);
      if (out) return this.mapLines(l => l.replace(new RegExp(`^(\\t| {1,${this.options.tabSize}})`), ''));
      const { selectionStart: s, selectionEnd: e } = this.ta;
      if (s === e || !this.ta.value.slice(s, e).includes('\n')) {
        const col = this.pos(s).col - 1;
        return this.replace(s, e, ' '.repeat(this.options.tabSize - (col % this.options.tabSize)));
      }
      return this.mapLines(l => (l ? unit + l : l));
    }
    toggleComment() {
      const { a, b } = this.selectedLines();
      const lines = this.ta.value.slice(a, b).split('\n').filter(l => l.trim());
      if (this.lang === 'xml') {
        const seg = this.ta.value.slice(a, b);
        const m = /^(\s*)<!--\s?([\s\S]*?)\s?-->(\s*)$/.exec(seg);
        const next = m ? m[1] + m[2] + m[3] : seg.replace(/^(\s*)([\s\S]*?)(\s*)$/, '$1<!-- $2 -->$3');
        return this.replace(a, b, next, a, a + next.length);
      }
      const all = lines.length && lines.every(l => /^\s*\/\//.test(l));
      const min = Math.min(...lines.map(l => /^\s*/.exec(l)[0].length));
      return this.mapLines(l => (!l.trim() ? l : all ? l.replace(/^(\s*)\/\/ ?/, '$1') : l.slice(0, min) + '// ' + l.slice(min)));
    }
    duplicate() {
      const { selectionStart: s, selectionEnd: e } = this.ta;
      if (s !== e) { const seg = this.ta.value.slice(s, e); return this.replace(e, e, seg, e, e + seg.length); }
      const { a, b } = this.selectedLines();
      const line = this.ta.value.slice(a, b);
      return this.replace(b, b, '\n' + line, s + line.length + 1);
    }
    deleteLine() {
      const { a, b } = this.selectedLines();
      const t = this.ta.value;
      if (b < t.length) this.replace(a, b + 1, '', a);
      else this.replace(Math.max(0, a - 1), b, '');
    }
    moveLine(dir) {
      const { a, b, s, e } = this.selectedLines();
      const t = this.ta.value;
      const seg = t.slice(a, b);
      if (dir < 0) {
        if (a === 0) return;
        const pa = t.lastIndexOf('\n', a - 2) + 1;
        const prev = t.slice(pa, a - 1);
        this.replace(pa, b, seg + '\n' + prev, s - prev.length - 1, e - prev.length - 1);
      } else {
        if (b >= t.length) return;
        const nb = t.indexOf('\n', b + 1) === -1 ? t.length : t.indexOf('\n', b + 1);
        const next = t.slice(b + 1, nb);
        this.replace(a, nb, next + '\n' + seg, s + next.length + 1, e + next.length + 1);
      }
    }
    newline() {
      const t = this.ta.value;
      const { selectionStart: s, selectionEnd: e } = this.ta;
      const ls = t.lastIndexOf('\n', s - 1) + 1;
      const before = t.slice(ls, s);
      const ind = /^[ \t]*/.exec(before)[0];
      const unit = ' '.repeat(this.options.tabSize);
      const trimmed = before.trimEnd();
      const after = t.slice(e);
      const token = this.tokenAt(s);
      if (token && token.cls === 'cmt' && t.startsWith('/*', token.start)) {
        const star = /^\s*(\/\*\*?|\*)/.test(before) ? (before.trimStart().startsWith('/*') ? ind + ' * ' : ind + '* ') : ind;
        return this.replace(s, e, '\n' + star);
      }
      if (this.lang === 'xml') {
        if (/<[A-Za-z][^<>]*$/.test(t.slice(0, s)) && !/["'][^"'<>=]*$/.test(before.split('=').pop() || '')) {
          const extra = /^\s*<[^>]*$/.test(before) ? unit : '';
          return this.replace(s, e, '\n' + ind + extra);
        }
        if (/>$/.test(trimmed) && !/\/>$|<\/[^>]*>$|-->$|\?>$/.test(trimmed)) {
          const close = /^\s*<\//.test(after);
          return this.replace(s, e, '\n' + ind + unit + (close ? '\n' + ind : ''), s + 1 + ind.length + unit.length);
        }
        return this.replace(s, e, '\n' + ind);
      }
      if (/[{(\[]$/.test(trimmed)) {
        const closer = PAIRS[trimmed.slice(-1)];
        if (after.startsWith(closer)) return this.replace(s, e, '\n' + ind + unit + '\n' + ind, s + 1 + ind.length + unit.length);
        return this.replace(s, e, '\n' + ind + unit);
      }
      if (/^\s*(case\b.*|default\s*):$/.test(trimmed) || /^\s*(if|for|while|else)\b.*[^;{}]$/.test(trimmed) && /\)$|else$/.test(trimmed)) return this.replace(s, e, '\n' + ind + unit);
      return this.replace(s, e, '\n' + ind);
    }
    closeXmlTag() {
      const s = this.ta.selectionStart;
      const m = /<([A-Za-z_][\w.\-:]*)(?:\s[^<>]*)?>$/.exec(this.ta.value.slice(0, s));
      if (!m || m[0].endsWith('/>') || this.ta.value.startsWith(`</${m[1]}>`, s)) return;
      this.replace(s, s, `</${m[1]}>`, s);
    }
    completeXmlClose() {
      const s = this.ta.selectionStart;
      const t = this.ta.value;
      if (!t.slice(0, s).endsWith('</')) return;
      const stack = [];
      for (const m of t.slice(0, s - 2).replace(/<!--[\s\S]*?-->/g, c => ' '.repeat(c.length)).matchAll(/<(\/?)([A-Za-z_][\w.\-:]*)((?:"[^"]*"|'[^']*'|[^<>"'])*?)(\/?)>/g)) {
        if (m[1]) stack.pop(); else if (!m[4]) stack.push(m[2]);
      }
      const name = stack.pop();
      if (name) this.replace(s, s, name + '>');
    }

    /* ---------- keyboard ---------- */
    handleKey(e) {
      if (e.isComposing) return;
      const key = e.key;
      if (this.pop) {
        const n = this.pop.items.length;
        if (key === 'ArrowDown' || key === 'ArrowUp') { e.preventDefault(); this.selectItem((this.pop.sel + (key === 'ArrowDown' ? 1 : n - 1)) % n); return; }
        if (key === 'PageDown' || key === 'PageUp') { e.preventDefault(); this.selectItem(Math.max(0, Math.min(n - 1, this.pop.sel + (key === 'PageDown' ? 8 : -8)))); return; }
        if ((key === 'Enter' && !e.ctrlKey) || key === 'Tab') { e.preventDefault(); this.acceptItem(this.pop.sel); return; }
        if (key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.closePopup(); return; }
      }
      if (key === 'Escape') {
        if (this.tip) { this.closeTip(); e.stopPropagation(); return; }
        if (this.find.open) { this.closeFind(); e.stopPropagation(); return; }
      }
      const mod = (e.ctrlKey || e.metaKey) && !e.getModifierState('AltGraph');
      if (mod && !e.altKey) {
        const k = key.toLowerCase();
        if (k === 'z') { e.preventDefault(); if (e.shiftKey) this.redo(); else this.undo(); return; }
        if (key === ' ') { e.preventDefault(); this.requestCompletion(true); return; }
        if (e.shiftKey && key === 'Enter') return; // complete statement is a studio command
      }
      if (this.ta.readOnly || mod || (e.altKey && !e.getModifierState('AltGraph'))) return;
      const s = this.ta.selectionStart;
      const en = this.ta.selectionEnd;
      const t = this.ta.value;
      if (key === 'Tab') { e.preventDefault(); this.indent(e.shiftKey); return; }
      if (key === 'Enter') { e.preventDefault(); this.newline(); return; }
      if (key === 'Home' && !e.shiftKey) {
        const ls = t.lastIndexOf('\n', s - 1) + 1;
        const first = ls + /^[ \t]*/.exec(t.slice(ls))[0].length;
        if (s !== first) { e.preventDefault(); this.setSelection(first, first, { center: false }); }
        return;
      }
      if (!this.options.autoClose) return;
      const tok = this.tokenAt(s);
      const inText = tok && (tok.cls === 'str' || tok.cls === 'cmt');
      if (s === en && CLOSERS.has(key) && t[s] === key && (key !== '"' && key !== "'" || inText)) {
        // Type over the closing character that was inserted automatically.
        if (key === '"' && t[s - 1] === '\\') return;
        e.preventDefault();
        this.setSelection(s + 1, s + 1, { center: false });
        this.closePopup();
        return;
      }
      if (PAIRS[key] && !(this.lang === 'xml' && key !== '"')) {
        if (s !== en) { e.preventDefault(); this.replace(s, en, key + t.slice(s, en) + PAIRS[key], s + 1, en + 1); return; }
        const next = t[s] || '';
        const quote = key === '"' || key === "'";
        if (inText || (quote && /[\w"']/.test(t[s - 1] || '')) || !/^[\s)\]};,:/>]?$/.test(next)) return;
        e.preventDefault();
        this.replace(s, s, key + PAIRS[key], s + 1, s + 1, 'type');
        if (key === '(') this.requestSignature();
        if (this.lang === 'xml') this.requestCompletion(false);
        return;
      }
      if (key === 'Backspace' && s === en && s > 0 && PAIRS[t[s - 1]] && t[s] === PAIRS[t[s - 1]] && !(tok && tok.cls === 'cmt')) {
        const token = (this.tokens || []).find(x => x.start === s - 1);
        if (token && (token.cls === 'punc' || token.end === s + 1)) { e.preventDefault(); this.replace(s - 1, s + 1, ''); return; }
      }
      if (key === '}' && this.lang === 'java') {
        const ls = t.lastIndexOf('\n', s - 1) + 1;
        const pre = t.slice(ls, s);
        if (pre && !pre.trim() && s === en) { e.preventDefault(); const cut = Math.min(this.options.tabSize, pre.length); this.replace(s - cut, s, '}'); }
      }
    }

    /* ---------- completion, signature, hover ---------- */
    requestCompletion(force) {
      clearTimeout(this.compTimer);
      if (!this.provider.complete || this.ta.readOnly || (!force && !this.options.autoPopup)) return;
      const tok = this.tokenAt(this.ta.selectionStart);
      if (!force && this.lang === 'java' && tok && (tok.cls === 'cmt' || tok.cls === 'str' || tok.cls === 'num')) return;
      if (this.pop && this.pop.type === 'complete') this.filterPopup();
      const id = ++this.reqId;
      this.compTimer = setTimeout(async () => {
        const at = this.ta.selectionStart;
        let res = null;
        try { res = await this.provider.complete(at, { force }); } catch (_) { return; }
        if (id !== this.reqId || document.activeElement !== this.ta || this.ta.selectionStart !== at) return;
        if (!res || !res.items.length) { this.closePopup(); return; }
        const typed = this.ta.value.slice(res.from, at);
        if (!force && res.items.length === 1 && res.items[0].insert === typed) { this.closePopup(); return; }
        this.openPopup({ type: 'complete', from: res.from, to: res.to == null ? at : res.to, items: res.items, all: res.items });
      }, force ? 0 : 70);
    }
    filterPopup() {
      const q = this.ta.value.slice(this.pop.from, this.ta.selectionStart).toLowerCase();
      const items = this.pop.all.filter(i => fuzzy(i.label, q));
      this.pop.to = this.ta.selectionStart;
      if (!items.length) { this.closePopup(); return; }
      this.pop.items = items;
      this.pop.sel = 0;
      this.renderPopup();
    }
    openPopup(p) {
      this.closeTip();
      if (!this.popEl) { this.popEl = document.createElement('div'); this.popEl.className = 'ce-pop'; document.body.appendChild(this.popEl); }
      this.pop = { sel: 0, ...p };
      this.renderPopup();
    }
    renderPopup() {
      const q = this.pop.type === 'complete' ? this.ta.value.slice(this.pop.from, this.ta.selectionStart) : '';
      this.popEl.innerHTML = this.pop.items.map((it, i) => `
        <div class="ce-item${i === this.pop.sel ? ' ce-sel' : ''}" data-i="${i}">
          <i class="ce-kind ce-k-${it.kind || 'text'}">${it.swatch ? `<b style="background:${esc(it.swatch)}"></b>` : KIND[it.kind] || '·'}</i>
          <span class="ce-label">${markMatch(it.label, q)}</span>
          <span class="ce-detail">${esc(it.import ? it.import.replace(/\.[^.]+$/, '') : it.detail || '')}</span>
        </div>`).join('');
      this.popEl.onmousedown = (e) => {
        e.preventDefault();
        const it = e.target.closest('[data-i]');
        if (it) this.acceptItem(Number(it.dataset.i));
      };
      this.popEl.hidden = false;
      this.positionPopup();
    }
    positionPopup() {
      if (!this.pop) return;
      const c = this.coords(this.pop.from == null ? this.ta.selectionStart : this.pop.from);
      const r = this.stage.getBoundingClientRect();
      const box = this.scroller.getBoundingClientRect();
      const x = r.left + c.x;
      const y = r.top + c.y;
      if (y < box.top - this.lh || y > box.bottom) { this.closePopup(); return; }
      const w = this.popEl.offsetWidth;
      const h = this.popEl.offsetHeight;
      const below = y + this.lh + h + 8 < innerHeight;
      this.popEl.style.left = Math.max(4, Math.min(x - 26, innerWidth - w - 8)) + 'px';
      this.popEl.style.top = (below ? y + this.lh + 2 : Math.max(4, y - h - 2)) + 'px';
    }
    selectItem(i) {
      this.pop.sel = i;
      this.popEl.querySelectorAll('.ce-item').forEach((el, k) => el.classList.toggle('ce-sel', k === i));
      const el = this.popEl.children[i];
      if (el) el.scrollIntoView({ block: 'nearest' });
    }
    acceptItem(i) {
      const p = this.pop;
      const it = p.items[i];
      this.closePopup();
      this.focus();
      if (!it) return;
      if (it.run) { it.run(); return; }
      const at = this.ta.selectionStart;
      const line = this.ta.value.lastIndexOf('\n', p.from - 1) + 1;
      const ind = /^[ \t]*/.exec(this.ta.value.slice(line, p.from))[0];
      let ins = it.raw ? it.insert : it.insert.replace(/\n/g, '\n' + ind); // raw: already indented by the language engine
      let caret = ins.indexOf('$0');
      if (caret !== -1) ins = ins.replace('$0', '');
      else caret = ins.length;
      const to = Math.max(at, p.to);
      // Do not double the parentheses or the quote that already follow the caret.
      const follow = this.ta.value.slice(to);
      if (/\(\)?$/.test(ins) && follow.startsWith('(')) { ins = ins.replace(/\(\)?$/, ''); caret = Math.min(caret, ins.length); }
      if (/\);?$/.test(ins) && follow.startsWith('(') && /^\w+\(/.test(ins)) { ins = ins.slice(0, ins.indexOf('(')); caret = ins.length; }
      this.replace(p.from, to, ins, p.from + caret);
      if (it.import && this.provider.addImport) this.provider.addImport(it.imports || it.import);
      if (it.again) this.requestCompletion(true);
      else if (ins.slice(0, caret).endsWith('(')) this.requestSignature();
    }
    closePopup() {
      clearTimeout(this.compTimer);
      this.reqId++;
      this.pop = null;
      if (this.popEl) this.popEl.hidden = true;
    }

    async requestSignature() {
      if (!this.provider.signature) return;
      const at = this.ta.selectionStart;
      let sig = null;
      try { sig = await this.provider.signature(at); } catch (_) { return; }
      if (!sig || !sig.overloads || !sig.overloads.length || this.pop || this.ta.selectionStart !== at) return;
      const list = sig.overloads.slice(0, 6);
      this.showTip(at, list.map((o, i) => {
        const params = o.params.map((p, k) => (i === sig.active && k === sig.param ? `<b>${esc(p)}</b>` : esc(p))).join(', ');
        return `<div class="ce-sigline${i === sig.active ? ' ce-on' : ''}">${params || `<em>${this.labels('parametre yok', 'no parameters')}</em>`}</div>`;
      }).join(''), { above: true });
    }

    handleHover(e) {
      if (e.buttons) return;
      clearTimeout(this.hoverTimer);
      const { clientX, clientY } = e;
      this.hoverTimer = setTimeout(async () => {
        const o = this.offsetFromPoint(clientX, clientY);
        if (o < 0) { this.scheduleTipClose(); return; }
        if (this.tip && o >= this.tip.start && o < this.tip.end) return;
        const diags = this.diagnostics.filter(d => o >= d.start && o < Math.max(d.end, d.start + 1));
        if (diags.length) { this.showDiag(diags); return; }
        if (!this.options.hoverDocs || !this.provider.hover || this.pop) { this.closeTip(); return; }
        let h = null;
        try { h = await this.provider.hover(o); } catch (_) { return; }
        if (!h || this.pop) { this.closeTip(); return; }
        this.showTip(h.start, h.html || `<div class="ce-sigline ce-on">${window.StudioSyntax.highlight(h.signature, 'java')}</div>${h.owner ? `<div class="ce-owner">${esc(h.owner)}</div>` : ''}`, { start: h.start, end: h.end, above: true });
      }, 380);
    }
    showDiag(diags) {
      const fixes = this.provider.fixes ? diags.flatMap(d => this.provider.fixes(d)) : [];
      const el = this.showTip(diags[0].start, diags.map(d => `<div class="ce-diag ce-diag-${d.severity}">${esc(d.message)}${d.hint ? `<small>${esc(d.hint)}</small>` : ''}</div>`).join('') +
        (fixes.length ? `<div class="ce-fixes">${fixes.map((f, i) => `<button type="button" data-f="${i}">${esc(f.title)}</button>`).join('')}</div>` : ''), { start: diags[0].start, end: diags[0].end });
      el.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => { this.closeTip(); this.focus(); fixes[Number(b.dataset.f)].run(); }));
    }
    /** Alt+Enter: list the fixes available at the caret. */
    async showFixes() {
      const s = this.ta.selectionStart;
      const line = this.pos(s).line;
      const at = this.diagnostics.filter(d => s >= d.start && s <= d.end);
      const near = at.length ? at : this.diagnostics.filter(d => this.pos(d.start).line === line);
      const fixes = near.flatMap(d => (this.provider.fixes ? this.provider.fixes(d) : []));
      if (this.provider.intentions) fixes.push(...(await this.provider.intentions(s)));
      if (fixes.length) this.openPopup({ type: 'fix', from: null, items: fixes.map(f => ({ label: f.title, kind: 'fix', run: f.run })) });
      else if (near.length) this.showDiag(near);
      return fixes.length;
    }
    showTip(offset, html, { start = offset, end = offset + 1, above = false } = {}) {
      this.closeTip();
      const el = document.createElement('div');
      el.className = 'ce-tip';
      el.innerHTML = html;
      document.body.appendChild(el);
      const c = this.coords(offset);
      const r = this.stage.getBoundingClientRect();
      const y = r.top + c.y;
      const up = above ? y - el.offsetHeight - 4 > 4 : y + this.lh + el.offsetHeight + 8 > innerHeight;
      el.style.left = Math.max(4, Math.min(r.left + c.x, innerWidth - el.offsetWidth - 8)) + 'px';
      el.style.top = (up ? y - el.offsetHeight - 4 : y + this.lh + 4) + 'px';
      el.addEventListener('mouseenter', () => clearTimeout(this.tipTimer));
      el.addEventListener('mouseleave', () => this.scheduleTipClose());
      this.tip = { el, start, end };
      return el;
    }
    scheduleTipClose() { clearTimeout(this.tipTimer); this.tipTimer = setTimeout(() => this.closeTip(), 260); }
    closeTip() { clearTimeout(this.tipTimer); if (this.tip) { this.tip.el.remove(); this.tip = null; } }

    /* ---------- find and replace ---------- */
    openFind(withReplace) {
      const L = this.labels;
      const sel = this.ta.value.slice(this.ta.selectionStart, this.ta.selectionEnd);
      const f = this.find;
      if (!this.findBar.childElementCount) {
        this.findBar.innerHTML = `
          <div class="ce-frow"><input class="ce-q" type="text" spellcheck="false" placeholder="${L('Bul', 'Find')}" aria-label="${L('Bul', 'Find')}">
            <button type="button" data-t="case" title="${L('Büyük/küçük harf', 'Match case')}">Aa</button><button type="button" data-t="word" title="${L('Tam kelime', 'Whole word')}">W</button><button type="button" data-t="regex" title="Regex">.*</button>
            <span class="ce-count"></span>
            <button type="button" data-a="prev" title="Shift+Enter">↑</button><button type="button" data-a="next" title="Enter">↓</button><button type="button" data-a="close" title="Esc">✕</button></div>
          <div class="ce-frow ce-rrow"><input class="ce-r" type="text" spellcheck="false" placeholder="${L('Yerine yaz', 'Replace with')}" aria-label="${L('Yerine yaz', 'Replace with')}">
            <button type="button" data-a="one">${L('Değiştir', 'Replace')}</button><button type="button" data-a="all">${L('Tümünü değiştir', 'Replace all')}</button></div>`;
        const q = this.findBar.querySelector('.ce-q');
        q.addEventListener('input', () => this.runFind(true));
        this.findBar.addEventListener('keydown', (e) => {
          if (e.key === 'Escape') { e.stopPropagation(); this.closeFind(); this.focus(); }
          if (e.key === 'Enter' && e.target === q) { e.preventDefault(); this.stepFind(e.shiftKey ? -1 : 1); }
          if (e.key === 'Enter' && e.target.classList.contains('ce-r')) { e.preventDefault(); this.replaceOne(); }
        });
        this.findBar.addEventListener('click', (e) => {
          const b = e.target.closest('button');
          if (!b) return;
          if (b.dataset.t) { f[b.dataset.t] = !f[b.dataset.t]; b.classList.toggle('ce-on', f[b.dataset.t]); this.runFind(true); }
          else ({ prev: () => this.stepFind(-1), next: () => this.stepFind(1), close: () => { this.closeFind(); this.focus(); }, one: () => this.replaceOne(), all: () => this.replaceAll() })[b.dataset.a]();
        });
      }
      this.findBar.hidden = false;
      this.findBar.querySelector('.ce-rrow').hidden = !withReplace;
      f.open = true;
      const q = this.findBar.querySelector('.ce-q');
      if (sel && !sel.includes('\n')) q.value = sel;
      q.focus();
      q.select();
      this.runFind(true);
    }
    closeFind() { this.find.open = false; this.find.matches = []; this.find.index = -1; this.findBar.hidden = true; this.cursorMoved(true); }
    findRegex() {
      const q = this.findBar.querySelector('.ce-q').value;
      if (!q) return null;
      const f = this.find;
      let src = f.regex ? q : q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (f.word) src = `(?<![\\w$])(?:${src})(?![\\w$])`;
      try { return new RegExp(src, f.case ? 'gm' : 'gim'); } catch (_) { return null; }
    }
    runFind(jump) {
      const f = this.find;
      const re = this.findRegex();
      f.matches = [];
      if (re) for (const m of this.ta.value.matchAll(re)) { if (m[0]) f.matches.push([m.index, m.index + m[0].length]); if (f.matches.length > 5000) break; }
      const at = this.ta.selectionStart;
      f.index = f.matches.findIndex(m => m[0] >= at);
      if (f.index === -1 && f.matches.length) f.index = 0;
      if (jump && f.index >= 0) this.showMatch();
      this.updateFindCount();
      this.cursorMoved(true);
    }
    updateFindCount() {
      const f = this.find;
      const c = this.findBar.querySelector('.ce-count');
      if (c) c.textContent = f.matches.length ? `${f.index + 1}/${f.matches.length}` : this.labels('sonuç yok', 'no results');
    }
    showMatch() {
      const m = this.find.matches[this.find.index];
      this.setSelection(m[0], m[1], { focus: false });
    }
    stepFind(d) {
      const f = this.find;
      if (!f.matches.length) return;
      f.index = (f.index + d + f.matches.length) % f.matches.length;
      this.showMatch();
      this.updateFindCount();
    }
    replaceOne() {
      const f = this.find;
      const m = f.matches[f.index];
      if (!m) return;
      const r = this.findBar.querySelector('.ce-r').value;
      const seg = this.ta.value.slice(m[0], m[1]);
      const re = this.findRegex();
      re.lastIndex = 0;
      const out = f.regex ? seg.replace(re, r) : r;
      this.replace(m[0], m[1], out);
      this.runFind(true);
    }
    replaceAll() {
      const re = this.findRegex();
      if (!re) return;
      const r = this.findBar.querySelector('.ce-r').value;
      this.setText(this.find.regex ? this.ta.value.replace(re, r) : this.ta.value.replace(re, () => r), { source: 'user' });
      this.runFind(false);
    }
  }

  const KIND = { method: 'm', field: 'f', variable: 'v', class: 'C', interface: 'I', enum: 'E', keyword: 'k', snippet: '▸', package: 'p', constant: 'c', attr: 'a', tag: '‹›', value: '=', resource: '@', fix: '✦' };

  /** Prefix, substring or camel-hump match. */
  function fuzzy(label, q) {
    if (!q) return true;
    const l = label.toLowerCase();
    const ql = q.toLowerCase();
    if (l.includes(ql)) return true;
    const humps = (label.match(/^[a-z]|[A-Z0-9]|(?<=[_.:])[a-z]/g) || []).join('').toLowerCase();
    return humps.startsWith(ql);
  }
  function markMatch(label, q) {
    const i = q ? label.toLowerCase().indexOf(q.toLowerCase()) : -1;
    if (i < 0) return esc(label);
    return esc(label.slice(0, i)) + '<b>' + esc(label.slice(i, i + q.length)) + '</b>' + esc(label.slice(i + q.length));
  }

  window.CodeEditor = CodeEditor;
  window.StudioFuzzy = fuzzy;
})();
