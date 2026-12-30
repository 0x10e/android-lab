/*
 * Draws an Android view tree as DOM. The design surface and the virtual phone
 * use the same code, so what is designed is what runs. 1dp = 1 CSS px.
 */
(function () {
  'use strict';
  const X = window.StudioXml;
  const { toCss, short } = window.StudioAndroid;
  const esc = window.StudioSyntax.esc;

  const ANDROID_COLORS = {
    white: '#FFFFFF', black: '#000000', transparent: '#00000000', darker_gray: '#AAAAAA', background_light: '#FFFFFF', background_dark: '#000000',
    holo_blue_light: '#33B5E5', holo_blue_dark: '#0099CC', holo_blue_bright: '#00DDFF', holo_green_light: '#99CC00', holo_green_dark: '#669900',
    holo_red_light: '#FF4444', holo_red_dark: '#CC0000', holo_orange_light: '#FFBB33', holo_orange_dark: '#FF8800', holo_purple: '#AA66CC'
  };
  const FONTS = { monospace: 'monospace', serif: 'serif', cursive: 'cursive', casual: 'cursive', 'sans-serif-condensed': '"Roboto Condensed","Arial Narrow",sans-serif' };

  /** Resolves resources from the project's (possibly unsaved) files. */
  class Resources {
    constructor(files, resPrefix, rawUrl) {
      this.files = files;           // Map path -> { text, image }
      this.prefix = resPrefix;
      this.rawUrl = rawUrl;
      this.values = { string: {}, color: {}, dimen: {}, integer: {}, bool: {}, array: {} };
      this.names = { id: new Set(), layout: new Set(), string: new Set(), color: new Set(), drawable: new Set(), mipmap: new Set(), dimen: new Set(), menu: new Set(), array: new Set(), integer: new Set(), bool: new Set(), style: new Set(), raw: new Set(), font: new Set(), anim: new Set(), animator: new Set() };
      this.where = new Map();       // 'type/name' -> { path, start, end }
      this.drawables = new Map();
      this.theme = { primary: '#212121', primaryDark: '#000000', accent: '#009688', actionBar: true };
      this.styles = {};
      this.night = { color: {}, styles: {} }; // values-night, used in dark mode
      this.dark = false;
      this.scan();
    }
    scan() {
      const list = [...this.files.keys()].filter(p => p.startsWith(this.prefix)).sort((a, b) => Number(b.split('/').slice(-2)[0].includes('-')) - Number(a.split('/').slice(-2)[0].includes('-')));
      for (const p of list) {
        const [folder, base] = p.slice(this.prefix.length).split('/');
        if (!base) continue;
        const type = folder.split('-')[0];
        const f = this.files.get(p);
        const name = base.replace(/\.9\.png$|\.[^.]+$/, '');
        if (type === 'values') {
          if (f.text == null) continue;
          const { root } = X.parse(f.text);
          if (!root) continue;
          for (const n of root.children) {
            const key = X.getAttr(n, 'name');
            if (!key) continue;
            let t = n.tag === 'item' ? X.getAttr(n, 'type') || '' : n.tag;
            if (/array$/.test(t)) t = 'array';
            if (!this.names[t]) continue;
            this.names[t].add(key);
            const a = n.attrs.find(x => x.name === 'name');
            this.where.set(t + '/' + key, { path: p, start: a.valueStart, end: a.valueEnd, vStart: n.openEnd, vEnd: n.closeStart });
            if (t === 'array') this.values.array[key] = n.children.map(c => androidString(X.innerText(f.text, c)));
            else if (t === 'style') (/-night/.test(folder) ? this.night.styles : this.styles)[key] = { parent: X.getAttr(n, 'parent') || '', items: Object.fromEntries(n.children.map(c => [X.getAttr(c, 'name') || '', X.innerText(f.text, c)])) };
            else {
              const raw = n.children.length ? f.text.slice(n.openEnd, n.closeStart).replace(/<[^>]+>/g, '') : X.innerText(f.text, n);
              (t === 'color' && /-night/.test(folder) ? this.night.color : this.values[t])[key] = t === 'string' ? androidString(raw) : raw;
            }
          }
          continue;
        }
        if (!this.names[type]) continue;
        this.names[type].add(name);
        if (type === 'drawable' || type === 'mipmap') this.drawables.set(name, p);
        this.where.set(type + '/' + name, { path: p, start: 0, end: 0 });
        if (f.text != null) {
          for (const m of f.text.matchAll(/"@\+id\/([A-Za-z_][\w.]*)"/g)) {
            if (!this.names.id.has(m[1])) this.where.set('id/' + m[1], { path: p, start: m.index + 6, end: m.index + 6 + m[1].length });
            this.names.id.add(m[1]);
          }
        }
      }
      this.useTheme(this.appTheme());
    }
    /** The theme the manifest gives the app. */
    appTheme() {
      const root = this.prefix.replace(/res\/$/, '');
      const f = this.files.get(root + 'AndroidManifest.xml');
      const m = f && f.text && /<application\b[^>]*\bandroid:theme\s*=\s*"@style\/([^"]+)"/.exec(f.text);
      return m && this.styles[m[1]] ? m[1] : 'AppTheme';
    }
    useTheme(name) {
      this.themeName = name;
      const styles = this.allStyles();
      const seen = new Set();
      const chain = [];
      let cur = styles[name] ? name : Object.keys(styles).find(k => /Theme|colorPrimary/.test(k + JSON.stringify(styles[k].items)));
      while (cur && styles[cur] && !seen.has(cur)) {
        seen.add(cur);
        chain.unshift(styles[cur]);
        // Without a parent the name itself says it: "AppTheme.Dark" continues "AppTheme".
        cur = (styles[cur].parent || (cur.includes('.') ? cur.slice(0, cur.lastIndexOf('.')) : '')).replace(/^@style\//, '');
      }
      this.theme = window.StudioTheme.build(chain, this.dark, (v, t) => { this.theme = t; return this.color(v); });
    }
    allStyles() { return this.dark ? { ...this.styles, ...this.night.styles } : this.styles; }
    setDark(on) { if (this.dark !== Boolean(on)) { this.dark = Boolean(on); this.useTheme(this.themeName); } }
    nameLists() { return Object.fromEntries(Object.entries(this.names).map(([k, v]) => [k, [...v]])); }
    string(v) {
      const m = /^@string\/([\w.]+)$/.exec(v || '');
      if (m) return this.values.string[m[1]] !== undefined ? this.values.string[m[1]] : v;
      if (/^@android:string\//.test(v || '')) return { ok: 'Tamam', cancel: 'İptal', yes: 'Tamam', no: 'İptal' }[v.slice(16)] || v.slice(16);
      return String(v == null ? '' : v).replace(/\\n/g, '\n').replace(/\\(['"@?])/g, '$1');
    }
    /** Returns a CSS colour or ''. state picks the entry of a colour list in res/color. */
    color(v, depth = 0, state = {}) {
      if (!v || depth > 6) return '';
      const s = String(v).trim();
      if (s[0] === '#') return toCss(s);
      let m = /^@color\/([\w.]+)$/.exec(s);
      if (m && this.dark && this.night.color[m[1]] !== undefined) return this.color(this.night.color[m[1]], depth + 1);
      if (m && this.values.color[m[1]] === undefined) return this.stateColor(m[1], depth, state);
      if (m) return this.color(this.values.color[m[1]], depth + 1);
      m = /^@android:color\/(\w+)$/.exec(s);
      if (m) return toCss(ANDROID_COLORS[m[1]] || '');
      m = /^\?(?:[\w.]+:)?(?:attr\/)?(?:[\w.]+:)?(\w+)$/.exec(s);
      if (m && this.theme.colors[m[1]]) return this.theme.colors[m[1]];
      if (m && m[1] === 'textColorPrimary') return 'var(--an-text)';
      if (m && /^(textColorSecondary|colorControlNormal)$/.test(m[1])) return 'var(--an-text2)';
      if (m && m[1] === 'textColorHint') return 'var(--an-hint)';
      if (m && m[1] === 'colorControlActivated') return this.theme.accent;
      if (/^\?.*colorOn(Primary|Secondary)$/.test(s)) return '#ffffff';
      if (/^\?.*colorOn(Surface|Background)$/.test(s)) return 'var(--an-text)';
      if (/^\?.*(colorSurface|colorBackground)$/.test(s)) return 'var(--an-surface)';
      return '';
    }
    stateColor(name, depth, state) {
      const w = this.where.get('color/' + name);
      const f = w && this.files.get(w.path);
      const { root } = f && f.text ? X.parse(f.text) : { root: null };
      const pick = root && root.children.find(it => it.attrs.filter(a => a.name.startsWith('android:state_')).every(a => String(Boolean(state[a.name.slice(14)])) === a.value));
      return pick ? this.color(X.getAttr(pick, 'android:color'), depth + 1) : '';
    }
    dim(v, fontScale = 1) {
      if (v == null || v === '') return null;
      let s = String(v);
      if (/^\?.*actionBarSize$/.test(s)) return this.theme.kind === 'm3' ? 64 : 56;
      const m = /^@dimen\/([\w.]+)$/.exec(s);
      if (m) s = this.values.dimen[m[1]] || '0dp';
      const d = /^(-?\d*\.?\d+)(dp|dip|sp|px|pt|in|mm)?$/.exec(s.trim());
      if (!d) return null;
      const n = parseFloat(d[1]);
      if (d[2] === 'sp') return n * fontScale;
      if (d[2] === 'px') return n / 2.625;
      if (d[2] === 'pt') return n * 2.22;
      if (d[2] === 'in') return n * 160;
      if (d[2] === 'mm') return n * 6.3;
      return n;
    }
    /** { css } | { svg } | { url } | null */
    drawable(ref, state = {}, depth = 0) {
      if (!ref || ref === '@null' || depth > 5) return null;
      const c = this.color(ref);
      if (c) return { css: { background: c }, shape: { color: c } };
      if (ref.startsWith('@bitmap/')) return { url: (this.bitmap && this.bitmap(ref)) || '', ref };
      if (ref.startsWith('@lab/draw?')) return this.made(JSON.parse(ref.slice(10)), state, depth);
      if (/^@android:drawable\//.test(ref)) return { svg: builtinIcon(ref.slice(18)) };
      const m = /^@(?:drawable|mipmap)\/([\w.]+)$/.exec(ref);
      if (!m) return null;
      const p = this.drawables.get(m[1]);
      if (!p) return null;
      const f = this.files.get(p);
      if (f.text == null || /\.svg$/i.test(p)) return { url: this.rawUrl(p) };
      const { root } = X.parse(f.text);
      return root ? this.drawableNode(root, state, depth) : null;
    }
    drawableNode(root, state, depth) {
      const at = (n, k) => X.getAttr(n, 'android:' + k);
      if (root.tag === 'vector') return { svg: this.vector(root) };
      if (root.tag === 'selector') {
        const pick = root.children.find(it => it.attrs.filter(a => a.name.startsWith('android:state_')).every(a => String(Boolean(state[a.name.slice(14)])) === a.value));
        if (!pick) return null;
        const d = at(pick, 'drawable');
        return d ? this.drawable(d, state, depth + 1) : pick.children[0] ? this.drawableNode(pick.children[0], state, depth + 1) : null;
      }
      if (root.tag === 'ripple') { const it = root.children.find(c => at(c, 'id') !== '@android:id/mask'); return it ? (at(it, 'drawable') ? this.drawable(at(it, 'drawable'), state, depth + 1) : it.children[0] && this.drawableNode(it.children[0], state, depth + 1)) : null; }
      if (root.tag === 'layer-list') {
        const it = root.children[0];
        return it ? (at(it, 'drawable') ? this.drawable(at(it, 'drawable'), state, depth + 1) : it.children[0] && this.drawableNode(it.children[0], state, depth + 1)) : null;
      }
      if (root.tag === 'animation-list') { const d = root.children[0] && at(root.children[0], 'drawable'); return d ? this.drawable(d, state, depth + 1) : null; }
      if (root.tag === 'shape') {
        const css = {};
        const oval = at(root, 'shape') === 'oval';
        const shape = { oval };
        for (const n of root.children) {
          if (n.tag === 'solid') { css.background = this.color(at(n, 'color')) || 'transparent'; shape.color = css.background; }
          if (n.tag === 'corners') {
            const r = this.dim(at(n, 'radius')) || 0;
            const k = (x) => (this.dim(at(n, x)) == null ? r : this.dim(at(n, x))) + 'px';
            const all = [k('topLeftRadius'), k('topRightRadius'), k('bottomRightRadius'), k('bottomLeftRadius')];
            css.borderRadius = all.join(' ');
            shape.radii = all.map(parseFloat);
          }
          if (n.tag === 'stroke') Object.assign(shape, { stroke: this.dim(at(n, 'width')) || 1, strokeColor: this.color(at(n, 'color')) || '#000' });
          if (n.tag === 'stroke') css.boxShadow = `inset 0 0 0 ${this.dim(at(n, 'width')) || 1}px ${this.color(at(n, 'color')) || '#000'}`;
          if (n.tag === 'gradient') {
            const cs = ['startColor', 'centerColor', 'endColor'].map(k => this.color(at(n, k))).filter(Boolean);
            Object.assign(shape, { colors: cs, type: at(n, 'type') || 'linear', angle: 90 - (parseFloat(at(n, 'angle')) || 0) });
            css.background = at(n, 'type') === 'radial' ? `radial-gradient(circle, ${cs.join(',')})` : `linear-gradient(${90 - (parseFloat(at(n, 'angle')) || 0)}deg, ${cs.join(',')})`;
          }
          if (n.tag === 'padding') css.padding = ['top', 'right', 'bottom', 'left'].map(k => (this.dim(at(n, k)) || 0) + 'px').join(' ');
        }
        if (oval) css.borderRadius = '50%';
        return { css, shape };
      }
      return null;
    }
    /** A drawable made or changed by the code of the app (see GradientDrawable.labXml). */
    made(m, state, depth) {
      if (m.ref) {
        const d = this.drawable(m.ref, state, depth + 1);
        if (!d) return null;
        const tint = this.color(m.tint);
        const out = { ...d, ...(tint ? { tint } : {}), ...(m.alpha != null ? { alpha: m.alpha } : {}) };
        if (tint && d.svg) out.svg = d.svg.replace(/(fill|stroke)="(?!none)[^"]*"/g, `$1="${tint}"`);
        if (tint && d.css) { out.css = { ...d.css, background: tint }; out.shape = { ...d.shape, color: tint, colors: null }; }
        return out;
      }
      const shape = { oval: m.oval, color: this.color(m.color), colors: m.colors && m.colors.map(c => this.color(c)), angle: m.angle, type: m.type, radii: m.radii && [m.radii[0], m.radii[2], m.radii[4], m.radii[6]], stroke: m.stroke, strokeColor: this.color(m.strokeColor), dash: m.dash };
      const css = { background: shape.color };
      if (shape.colors) css.background = m.type === 'radial' ? `radial-gradient(circle closest-side, ${shape.colors.join(',')})` : m.type === 'sweep' ? `conic-gradient(from 90deg, ${shape.colors.join(',')})` : `linear-gradient(${m.angle}deg, ${shape.colors.join(',')})`;
      if (shape.radii) css.borderRadius = m.oval ? '50%' : shape.radii.map(x => x + 'px').join(' ');
      if (m.stroke && !m.dash) css.boxShadow = `inset 0 0 0 ${m.stroke}px ${shape.strokeColor || '#000'}`;
      if (m.stroke && m.dash) { css.outline = `${m.stroke}px dashed ${shape.strokeColor || '#000'}`; css.outlineOffset = -m.stroke + 'px'; }
      return { css, shape, ...(m.alpha != null ? { alpha: m.alpha } : {}) };
    }
    vector(root) {
      const at = (n, k) => X.getAttr(n, 'android:' + k);
      const tint = this.color(at(root, 'tint'));
      const path = (n) => {
        if (n.tag === 'group') {
          const px = num(at(n, 'pivotX')), py = num(at(n, 'pivotY'));
          const tr = `translate(${num(at(n, 'translateX')) + px} ${num(at(n, 'translateY')) + py}) rotate(${num(at(n, 'rotation'))}) scale(${num(at(n, 'scaleX'), 1)} ${num(at(n, 'scaleY'), 1)}) translate(${-px} ${-py})`;
          return `<g transform="${tr}">${n.children.map(path).join('')}</g>`;
        }
        if (n.tag !== 'path') return '';
        const paint = this.color(at(n, 'fillColor'));
        const fill = (paint && tint) || paint || 'none';
        const stroke = this.color(at(n, 'strokeColor'));
        const more = [['fillType', 'fill-rule'], ['fillAlpha', 'fill-opacity'], ['strokeAlpha', 'stroke-opacity'], ['strokeLineCap', 'stroke-linecap'], ['strokeLineJoin', 'stroke-linejoin']]
          .map(([from, to]) => (at(n, from) ? ` ${to}="${esc(at(n, from).toLowerCase())}"` : '')).join('');
        return `<path d="${esc(at(n, 'pathData') || '')}" fill="${esc(fill)}"${stroke ? ` stroke="${esc(tint || stroke)}" stroke-width="${num(at(n, 'strokeWidth'), 0)}"` : ''}${more}/>`;
      };
      return `<svg viewBox="0 0 ${num(at(root, 'viewportWidth'), 24)} ${num(at(root, 'viewportHeight'), 24)}" width="${this.dim(at(root, 'width')) || 24}" height="${this.dim(at(root, 'height')) || 24}">${root.children.map(path).join('')}</svg>`;
    }
  }
  const num = (v, d = 0) => { const n = parseFloat(v); return isFinite(n) ? n : d; };
  function androidString(s) {
    let t = String(s).trim();
    if (t.length > 1 && t.startsWith('"') && t.endsWith('"')) t = t.slice(1, -1); else t = t.replace(/\s+/g, ' ');
    return t.replace(/\\(u[0-9a-fA-F]{4}|.)/g, (_, e) => (e.length === 5 ? String.fromCharCode(parseInt(e.slice(1), 16)) : e === 'n' ? '\n' : e === 't' ? '\t' : e));
  }
  function builtinIcon(name) {
    const P = {
      add: 'M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z', delete: 'M6 7h12l-1 14H7zM9 4h6l1 2H8z', search: 'M10 4a6 6 0 104 10.5l5 5 1.500-1.500-5-5A6 6 0 0010 4zm0 2a4 4 0 110 8 4 4 0 010-8z',
      email: 'M3 6h18v12H3zm9 7L4.500 7.500h15z', call: 'M6 3l4 5-2 2c1 3 3 5 6 6l2-2 5 4-3 3C10 21 3 14 3 6z', star: 'M12 3l2.700 6 6.300.600-4.800 4.300L17.700 21 12 17.500 6.300 21l1.500-7.100L3 9.600 9.300 9z',
      image: 'M4 5h16v14H4zm2 12h12l-4-6-3 4-2-2z'
    };
    const key = /add/.test(name) ? 'add' : /delete|remove|close|clear/.test(name) ? 'delete' : /search|zoom/.test(name) ? 'search' : /email|send/.test(name) ? 'email' : /call|phone/.test(name) ? 'call' : /star|btn_star/.test(name) ? 'star' : 'image';
    return `<svg viewBox="0 0 24 24" width="24" height="24"><path d="${P[key]}" fill="currentColor"/></svg>`;
  }

  const TEXT_TAGS = new Set(['TextView', 'Button', 'MaterialButton', 'CheckBox', 'RadioButton', 'Switch', 'SwitchCompat', 'SwitchMaterial', 'ToggleButton', 'Chronometer', 'CheckedTextView', 'AppCompatButton', 'AppCompatTextView', 'TextClock', 'MaterialTextView', 'ExtendedFloatingActionButton']);
  const EDIT_TAGS = new Set(['EditText', 'AutoCompleteTextView', 'TextInputEditText', 'AppCompatEditText', 'MultiAutoCompleteTextView']);
  const CHECK_TAGS = { CheckBox: 'check', RadioButton: 'radio', Switch: 'switch', SwitchCompat: 'switch', SwitchMaterial: 'switch', ToggleButton: 'toggle', MaterialCheckBox: 'check', MaterialSwitch: 'switch' };
  const FLEX = new Set(['LinearLayout', 'RadioGroup', 'AppBarLayout', 'TextInputLayout', 'Toolbar', 'MaterialToolbar']);
  /** Library classes that look like a plain widget. */
  const SAME = {
    AppCompatTextView: 'TextView', MaterialTextView: 'TextView', AppCompatButton: 'Button', AppCompatEditText: 'EditText', AppCompatImageView: 'ImageView', ShapeableImageView: 'ImageView', AppCompatImageButton: 'ImageButton',
    AppCompatCheckBox: 'CheckBox', MaterialCheckBox: 'CheckBox', AppCompatRadioButton: 'RadioButton', MaterialRadioButton: 'RadioButton', AppCompatSpinner: 'Spinner', LinearLayoutCompat: 'LinearLayout', FragmentContainerView: 'FrameLayout', fragment: 'FrameLayout'
  };
  const REL = new Set(['RelativeLayout', 'ConstraintLayout']);
  const BUTTONS = /^(Button|AppCompatButton|MaterialButton|ExtendedFloatingActionButton)$/;
  const IMAGES = new Set(['ImageView', 'ImageButton', 'FloatingActionButton']);
  /** Changes that never move another view. */
  const FAST = new Set(['android:alpha', 'android:rotation', 'android:rotationX', 'android:rotationY', 'android:scaleX', 'android:scaleY', 'android:translationX', 'android:translationY', 'android:translationZ', 'android:transformPivotX', 'android:transformPivotY', 'lab:shift']);
  /** Width in whole pixels, rounded up as Android does: offsetWidth can round down, and then the text wraps. */
  const wide = (el) => { const w = parseFloat(getComputedStyle(el).width); return el.offsetWidth && w ? Math.max(el.offsetWidth, Math.ceil(w - 0.01)) : el.offsetWidth; };
  const has = (g, k) => (g || '').split('|').some(x => x.trim() === k);
  const hAlign = (g) => (has(g, 'center') || has(g, 'center_horizontal') ? 'center' : has(g, 'end') || has(g, 'right') ? 'end' : has(g, 'start') || has(g, 'left') ? 'start' : '');
  const vAlign = (g) => (has(g, 'center') || has(g, 'center_vertical') ? 'center' : has(g, 'bottom') ? 'end' : has(g, 'top') ? 'start' : '');

  class Renderer {
    /**
     * opts: { res, design, dark, fontScale, onEvent(ev), pending: Map(key -> text), L(tr,en) }
     */
    constructor(opts) { Object.assign(this, { fontScale: 1, pending: new Map() }, opts); this.res.setDark(this.dark); this.nodes = new Map(); this.canvases = []; }

    render(tree) {
      this.nodes.clear();
      const el = this.view(tree, null, null);
      el.classList.add('av-root');
      return el;
    }

    a(node, k) { return node.attrs['android:' + k]; }
    /** The Material libraries turn every Button into their own one. */
    materialButton(tag) { return tag === 'MaterialButton' || tag === 'ExtendedFloatingActionButton' || this.res.theme.filled; }
    /** Shape, outline and icon of a Material button. */
    buttonLook(el, node, tag) {
      if (!this.materialButton(tag)) return;
      const a = node.attrs;
      const style = a['lab:look'] || a.style || '';
      el.classList.add('mb');
      const kind = /Outlined/.test(style) ? 'mb-out' : /Text|[bB]orderless/.test(style) ? 'mb-text' : /Tonal/.test(style) ? 'mb-tonal' : /Elevated/.test(style) ? 'mb-up' : '';
      if (kind) el.classList.add(kind);
      const r = this.res.dim(a['app:cornerRadius']);
      if (r != null) el.style.setProperty('--rad', r + 'px');
      const line = this.res.color(a['app:strokeColor']);
      const w = this.res.dim(a['app:strokeWidth']);
      if (w || line) el.style.setProperty('--line', `${w == null ? 1 : w}px solid ${line || 'var(--main-a)'}`);
      const g = a['app:icon'] && this.glyph(a['app:icon']);
      if (!g) return;
      const tint = this.res.color(a['app:iconTint']);
      const at = a['app:iconGravity'] || 'start';
      const size = this.res.dim(a['app:iconSize']);
      el.style.gap = (this.res.dim(a['app:iconPadding']) == null ? 8 : this.res.dim(a['app:iconPadding'])) + 'px';
      if (/top/i.test(at)) el.style.flexDirection = 'column';
      el.insertAdjacentHTML(/end/i.test(at) ? 'beforeend' : 'afterbegin', `<span class="mb-ic" style="${tint ? `color:${tint};` : ''}${size ? `--ic:${size}px` : ''}">\u200b${g}</span>`);
    }
    /** TextInputLayout: a box with a label that moves up while the field is used, helper text, error and counter. */
    textBox(el, node, get) {
      const a = node.attrs;
      const field = el.querySelector('.av-field');
      const style = a['lab:look'] || a.style || '';
      const box = a['app:boxBackgroundMode'] || (/Outlined/.test(style) ? 'outline' : /Filled/.test(style) ? 'filled' : { m3: 'outline', mc: 'filled' }[this.res.theme.kind] || 'none');
      el.classList.add('ti-' + box);
      const label = a['app:hintEnabled'] === 'false' ? '' : this.res.string(get('hint') || a['app:hint']) || (field ? field.placeholder : '');
      const color = (k, name) => { const c = this.res.color(a[k]); if (c) el.style.setProperty(name, c); };
      color('app:boxStrokeColor', '--box-on'); color('app:boxBackgroundColor', '--box-bg');
      const inner = field && field.closest('.av');
      if (label && inner) {
        field.placeholder = ' ';
        inner.insertAdjacentHTML('beforeend', `<span class="ti-label">${esc(label)}</span>`);
        inner.classList.add('ti-field');
      }
      if (field && !a['app:error'] && (a['app:endIconMode'] === 'password_toggle' || a['app:passwordToggleEnabled'] === 'true')) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'ti-eye';
        b.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M12 4.500C7 4.500 2.700 7.600 1 12c1.700 4.400 6 7.500 11 7.500s9.300-3.100 11-7.500c-1.700-4.400-6-7.500-11-7.500zm0 12.500a5 5 0 110-10 5 5 0 010 10zm0-8a3 3 0 100 6 3 3 0 000-6z" fill="currentColor"/></svg>';
        b.addEventListener('click', () => { field.type = field.type === 'password' ? 'text' : 'password'; });
        inner.appendChild(b);
      }
      const error = this.res.string(a['app:error']);
      if (error && inner) inner.insertAdjacentHTML('beforeend', '<b class="ti-bad">!</b>');
      const help = error || this.res.string(a['app:helperText']);
      const max = num(a['app:counterMaxLength']);
      const count = a['app:counterEnabled'] === 'true';
      el.classList.toggle('ti-error', Boolean(error));
      if (help || count) el.insertAdjacentHTML('beforeend', `<span class="ti-help"><span>${esc(help)}</span>${count ? '<i></i>' : ''}</span>`);
      if (count && field) { const show = () => { el.querySelector('.ti-help i').textContent = field.value.length + (max ? '/' + max : ''); }; show(); field.addEventListener('input', show); }
    }
    /** The Android class that says how a view looks: for a class of the app, the one it extends. */
    tagOf(node) { const t = node.base || short(node.tag); return SAME[t] || t; }

    view(node, parent, parentTag) {
      const tag = this.tagOf(node);
      const el = document.createElement('div');
      el.className = 'av av-' + tag.replace(/[^\w]/g, '');
      el.dataset.key = node.key;
      this.nodes.set(String(node.key), { node, el });
      const s = el.style;
      const get = (k) => (this.design && node.attrs['tools:' + k] !== undefined ? node.attrs['tools:' + k] : this.a(node, k));
      const dim = (k) => this.res.dim(get(k), this.fontScale);

      this.box(el, node, tag, parent, parentTag, dim, get);
      this.content(el, node, tag, dim, get);
      if (tag === 'TextInputLayout') this.textBox(el, node, get);

      // Generic appearance, after the widget defaults so that attributes win.
      const bg = get('background');
      if (bg) this.background(el, bg, node);
      const raw = node.attrs['app:backgroundTint'] || get('backgroundTint');
      const tint = this.res.color(raw, 0, { enabled: get('enabled') !== 'false' });
      const material = BUTTONS.test(tag) && this.materialButton(tag);
      // The stock button keeps its inset shape when it is tinted (see android.css).
      if (tint && !bg && (BUTTONS.test(tag) || tag === 'ToggleButton')) s.setProperty('--btn', tint);
      // A Material button paints its own background in its tint, which is the main colour unless the project says "@null".
      else if (bg && material && raw !== '@null') { if (s.background && !/^(none|transparent)$/.test(s.background)) s.background = tint || 'var(--main-a)'; if (s.borderColor) s.borderColor = tint || 'var(--main-a)'; }
      else if (tint) s.background = tint;
      const pad = this.padding(node);
      if (pad) for (const [side, v] of Object.entries(pad)) s['padding' + side] = v + 'px';
      this.move(el, node, get);
      const elev = dim('elevation');
      if (elev) s.boxShadow = `${s.boxShadow ? s.boxShadow + ',' : ''}0 ${elev / 2}px ${elev * 1.4}px rgba(0,0,0,.28)`;
      const vis = get('visibility');
      if (vis === 'gone') el.classList.add('av-gone');
      if (vis === 'invisible') el.classList.add('av-invisible');
      if (get('enabled') === 'false') el.classList.add('av-disabled');
      if (node.hasClick || get('onClick') || get('clickable') === 'true') el.classList.add('av-click');
      if (node.touch) el.classList.add('av-touch');
      if (node.draw || node.back) this.canvas(el, node);
      return el;
    }

    /** Position, turn, size and transparency: everything an animation changes. */
    move(el, node, get = (k) => this.a(node, k)) {
      const s = el.style;
      const dim = (k) => this.res.dim(get(k), this.fontScale);
      const { m, a } = node.anim || {};
      const alpha = get('alpha');
      s.opacity = alpha != null || a != null ? num(alpha, 1) * (a == null ? 1 : a) : '';
      const tf = [];
      const px = dim('transformPivotX');
      const py = dim('transformPivotY');
      const ox = px == null ? '50%' : px + 'px';
      const oy = py == null ? '50%' : py + 'px';
      if (m) tf.push(`translate(calc(-1 * ${ox}),calc(-1 * ${oy}))`, `matrix(${m[0]},${m[1]},${m[2]},${m[3]},${m[4] / 2.625},${m[5] / 2.625})`, `translate(${ox},${oy})`);
      const shift = node.attrs['lab:shift'];
      if (shift) tf.push(`translate(${shift.split(',').map(x => (this.res.dim(x) || 0) + 'px').join(',')})`);
      if (get('translationX') || get('translationY')) tf.push(`translate(${dim('translationX') || 0}px,${dim('translationY') || 0}px)`);
      if (num(get('rotationX')) || num(get('rotationY'))) tf.push('perspective(1280px)');
      if (get('rotation')) tf.push(`rotate(${num(get('rotation'))}deg)`);
      if (get('rotationX')) tf.push(`rotateX(${num(get('rotationX'))}deg)`);
      if (get('rotationY')) tf.push(`rotateY(${num(get('rotationY'))}deg)`);
      if (get('scaleX') || get('scaleY')) tf.push(`scale(${num(get('scaleX'), 1)},${num(get('scaleY'), 1)})`);
      s.transform = tf.join(' ');
      s.transformOrigin = px == null && py == null ? '' : `${ox} ${oy}`;
    }

    /** What the view draws itself (onDraw), under and over its own content. */
    canvas(el, node) {
      const want = [];
      if (node.back) want.push(['back', node.back, 'all']);
      if (node.draw) {
        const at = node.draw.ops.findIndex(o => o[0] === '=');
        if (at < 0) want.push(['over', node.draw, 'all']);
        else {
          if (at > 0) want.push(['under', node.draw, 'under']);
          if (at < node.draw.ops.length - 1) want.push(['over', node.draw, 'over']);
        }
        el.classList.toggle('av-own', at < 0);
      } else el.classList.remove('av-own');
      el.classList.toggle('av-drawn', want.length > 0);
      for (const c of [...el.children]) if (c.classList.contains('av-canvas') && !want.some(w => w[0] === c.dataset.layer)) c.remove();
      for (const [layer, drawing, part] of want) {
        let c = [...el.children].find(x => x.classList.contains('av-canvas') && x.dataset.layer === layer);
        if (!c) {
          c = document.createElement('canvas');
          c.className = 'av-canvas';
          c.dataset.layer = layer;
          if (layer === 'over') el.append(c); else if (layer === 'back') el.prepend(c); else { const b = el.querySelector(':scope > [data-layer=back]'); if (b) b.after(c); else el.prepend(c); }
        }
        if (this.painter) this.painter.paint(c, drawing, part, this.res);
      }
    }

    /**
     * Shows a newer version of the tree by changing only what differs: 2 = positions may have changed too,
     * 1 = only drawings, movements or nothing, 0 = not possible, the tree has to be drawn again.
     */
    patch(old, next) {
      const jobs = [];
      let level = 1;
      const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
      const walk = (a, b) => {
        const list = (n) => [...n.children, ...(n.itemViews || [])];
        const ca = list(a);
        const cb = list(b);
        if (a.key !== b.key || ca.length !== cb.length) return false;
        const entry = this.nodes.get(String(a.key));
        if (!entry) return false;
        for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (k[0] !== '_' && !['children', 'itemViews', 'attrs', 'draw', 'back', 'anim', 'src'].includes(k) && !same(a[k], b[k])) return false;
        const { el } = entry;
        const tag = this.tagOf(b);
        let moved = !same(a.anim, b.anim);
        for (const k of new Set([...Object.keys(a.attrs), ...Object.keys(b.attrs)])) {
          const v = b.attrs[k];
          if (a.attrs[k] === v) continue;
          if (FAST.has(k)) moved = true;
          else if (k === 'android:text' && v && a.attrs[k] && TEXT_TAGS.has(tag) && !CHECK_TAGS[tag]) { jobs.push(() => { el.querySelector(':scope > .av-text').textContent = this.res.string(v); }); level = 2; }
          else if (k === 'android:text' && EDIT_TAGS.has(tag)) jobs.push(() => { const f = el.querySelector('.av-field'); const t = this.pending.has(b.key) ? this.pending.get(b.key) : this.res.string(v); if (f && f.value !== t) f.value = t; });
          else if (k === 'android:progress' && tag === 'SeekBar') jobs.push(() => { const f = el.querySelector('input'); if (f && document.activeElement !== f) f.value = num(v); });
          else if (k === 'android:progress' && tag === 'ProgressBar' && el.classList.contains('av-hprog')) jobs.push(() => { el.querySelector('.av-track b').style.width = pct(v, this.a(b, 'max'), this.a(b, 'min')) + '%'; });
          else if (k === 'android:src' && /^@bitmap\//.test(v || '') && /^@bitmap\//.test(a.attrs[k] || '') && same(a.natural, b.natural)) { /* the picture itself is in src */ }
          else return false;
        }
        if (!same(a.src, b.src)) {
          const img = el.querySelector('.av-pic');
          if (!img || img.tagName !== 'IMG' || !/^@bitmap\//.test(b.src || '')) return false;
          jobs.push(() => this.bitmapInto(img, b.src));
        }
        if (moved) jobs.push(() => this.move(el, b));
        if (!same(a.draw, b.draw) || !same(a.back, b.back)) jobs.push(() => this.canvas(el, b));
        for (const k of Object.keys(a)) if (k[0] === '_') b[k] = a[k];
        jobs.push(() => { entry.node = b; });
        return ca.every((c, i) => walk(c, cb[i]));
      };
      if (!walk(old, next)) return 0;
      for (const job of jobs) job();
      return level;
    }
    bitmapInto(img, ref) {
      const url = this.res.bitmap && this.res.bitmap(ref);
      img.dataset.ref = ref;
      Promise.resolve(url).then((u) => { if (u && img.dataset.ref === ref) img.src = u; });
    }

    padding(node) {
      const d = (k) => this.res.dim(this.a(node, k), this.fontScale);
      const all = d('padding');
      const h = d('paddingHorizontal');
      const v = d('paddingVertical');
      const pick = (...xs) => xs.find(x => x != null);
      // Same precedence as android.view.View: start/end, then padding, then the axis pair, then single sides.
      const p = { Top: pick(all, v, d('paddingTop')), Bottom: pick(all, v, d('paddingBottom')), Left: pick(d('paddingStart'), all, h, d('paddingLeft')), Right: pick(d('paddingEnd'), all, h, d('paddingRight')) };
      const out = Object.fromEntries(Object.entries(p).filter(([, x]) => x != null));
      return Object.keys(out).length ? out : null;
    }
    margins(node) {
      const d = (k) => this.res.dim(this.a(node, 'layout_' + k), this.fontScale);
      const all = d('margin');
      const pick = (...xs) => { const f = xs.find(x => x != null); return f == null ? 0 : f; };
      return { t: pick(all, d('marginTop'), d('marginVertical')), b: pick(all, d('marginBottom'), d('marginVertical')), l: pick(all, d('marginStart'), d('marginLeft'), d('marginHorizontal')), r: pick(all, d('marginEnd'), d('marginRight'), d('marginHorizontal')) };
    }

    size(node, axis, parentTag) {
      const own = (node.attrs['lab:measured'] || '').split(',')[axis === 'w' ? 0 : 1];
      if (own) return this.res.dim(own);
      const v = this.a(node, axis === 'w' ? 'layout_width' : 'layout_height');
      if (v === 'match_parent' || v === 'fill_parent') return 'match';
      const d = this.res.dim(v, this.fontScale);
      if (d != null) return d;
      // A view without content of its own takes all the room it is given.
      if (v === 'wrap_content' && ['View', 'SurfaceView'].includes(this.tagOf(node))) return 'match';
      if (v == null && (parentTag === 'TableLayout' || parentTag === 'TableRow')) return axis === 'w' && parentTag === 'TableLayout' ? 'match' : 'wrap';
      return 'wrap';
    }

    box(el, node, tag, parent, parentTag, dim) {
      const s = el.style;
      const w = this.size(node, 'w', parentTag);
      const h = this.size(node, 'h', parentTag);
      node._w = w;
      node._h = h;
      const minW = dim('minWidth');
      const minH = dim('minHeight');
      if (minW) s.minWidth = minW + 'px';
      if (minH) s.minHeight = minH + 'px';
      if (!parent) { s.width = w === 'match' ? '100%' : w === 'wrap' ? 'auto' : w + 'px'; s.height = h === 'match' ? '100%' : h === 'wrap' ? 'auto' : h + 'px'; return; }
      const m = this.margins(node);
      node._m = m;
      const lg = this.a(node, 'layout_gravity');
      if (REL.has(parentTag)) {
        s.position = 'absolute';
        if (typeof w === 'number' && w > 0) s.width = w + 'px';
        if (typeof h === 'number' && h > 0) s.height = h + 'px';
        return;
      }
      if (m.t || m.b || m.l || m.r) s.margin = `${m.t}px ${m.r}px ${m.b}px ${m.l}px`;
      if (FLEX.has(parentTag) || parentTag === 'TableRow') {
        const vertical = parentTag === 'TableRow' ? false : this.vertical(parent);
        const g = this.a(parent, 'gravity');
        const weight = num(this.a(node, 'layout_weight'));
        const main = vertical ? h : w;
        const cross = vertical ? w : h;
        if (parentTag !== 'TableRow') {
          if (weight > 0) { s.flex = main === 0 ? `${weight} 1 0px` : `${weight} 1 auto`; s[vertical ? 'minHeight' : 'minWidth'] = '0'; }
          else if (main === 'match') { s.flex = '1 1 100%'; s[vertical ? 'minHeight' : 'minWidth'] = '0'; }
          else if (typeof main === 'number') { s.flex = '0 0 auto'; s[vertical ? 'height' : 'width'] = main + 'px'; } else s.flex = '0 0 auto';
          if (!vertical && main === 'wrap' && !weight) s.maxWidth = '100%';
        } else {
          const span = num(this.a(node, 'layout_span'), 1);
          const col = this.a(node, 'layout_column');
          s.gridColumn = `${col != null ? num(col) + 1 : 'auto'} / span ${span}`;
        }
        if (cross === 'match') s.alignSelf = 'stretch';
        else {
          const al = (vertical ? hAlign(lg) || hAlign(g) : vAlign(lg) || vAlign(g)) || 'start';
          s.alignSelf = al === 'center' ? 'center' : 'flex-' + al;
          // A horizontal LinearLayout puts its texts on one line.
          if (!vertical && al === 'start' && parentTag === 'LinearLayout' && (TEXT_TAGS.has(tag) || CHECK_TAGS[tag] || EDIT_TAGS.has(tag)) && this.a(parent, 'baselineAligned') !== 'false') s.alignSelf = 'baseline';
          if (typeof cross === 'number') s[vertical ? 'width' : 'height'] = cross + 'px';
          else if (vertical) s.maxWidth = '100%';
        }
        return;
      }
      if (parentTag === 'TableLayout') { s.gridColumn = '1 / -1'; if (typeof h === 'number') s.height = h + 'px'; return; }
      if (parentTag === 'GridLayout') {
        const cs = num(this.a(node, 'layout_columnSpan'), 1);
        const rs = num(this.a(node, 'layout_rowSpan'), 1);
        const c = this.a(node, 'layout_column');
        const r = this.a(node, 'layout_row');
        s.gridColumn = `${c != null ? num(c) + 1 : 'auto'} / span ${cs}`;
        s.gridRow = `${r != null ? num(r) + 1 : 'auto'} / span ${rs}`;
        const fill = w === 'match' || (w === 0 && this.a(node, 'layout_columnWeight')) || has(lg, 'fill_horizontal') || has(lg, 'fill');
        s.justifySelf = fill ? 'stretch' : hAlign(lg) || 'start';
        s.alignSelf = h === 'match' || has(lg, 'fill') || has(lg, 'fill_vertical') ? 'stretch' : vAlign(lg) || 'start';
        if (typeof w === 'number' && w) s.width = w + 'px';
        if (typeof h === 'number' && h) s.height = h + 'px';
        return;
      }
      // FrameLayout and every other single-cell container
      s.gridArea = '1 / 1';
      if (w === 'match') s.justifySelf = 'stretch';
      else { s.justifySelf = hAlign(lg) || 'start'; if (typeof w === 'number') s.width = w + 'px'; else if (parentTag !== 'HorizontalScrollView') s.maxWidth = '100%'; }
      if (h === 'match') { s.alignSelf = 'stretch'; } else { s.alignSelf = vAlign(lg) || 'start'; if (typeof h === 'number') s.height = h + 'px'; }
    }

    vertical(node) {
      const t = this.tagOf(node);
      const o = this.a(node, 'orientation');
      if (/Toolbar$/.test(t)) return false;
      if (t === 'LinearLayout') return o === 'vertical';
      return o !== 'horizontal';
    }

    background(el, ref, node) {
      const d = this.res.drawable(ref, { checked: node.attrs['android:checked'] === 'true', enabled: node.attrs['android:enabled'] !== 'false' });
      if (!d) { if (ref === '@null') { el.style.background = 'none'; el.style.boxShadow = 'none'; } return; }
      el.classList.add('av-bg');
      if (d.css) Object.assign(el.style, d.css);
      if (d.css && d.alpha != null) el.style.background = `color-mix(in srgb, ${d.shape.color} ${d.alpha * 100}%, transparent)`;
      if (d.ref) { Promise.resolve(d.url).then((u) => { if (u) el.style.background = `url("${u}") center / 100% 100% no-repeat`; }); return; }
      const url = d.url || (d.svg ? 'data:image/svg+xml,' + encodeURIComponent(d.svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" ')) : '');
      if (url) { el.style.background = `url("${url}") center / 100% 100% no-repeat`; }
    }

    textStyle(el, node, get) {
      const s = el.style;
      const look = get('textAppearance') && window.StudioTheme.text(get('textAppearance'), this.res.allStyles());
      if (look) {
        const own = look.items || {};
        const px = (own.textSize && this.res.dim(own.textSize, this.fontScale)) || look.size * this.fontScale;
        if (px) s.fontSize = px + 'px';
        s.fontWeight = /bold/.test(own.textStyle || '') ? '700' : look.weight || '400';
        if (/italic/.test(own.textStyle || '')) s.fontStyle = 'italic';
        if (own.textAllCaps ? own.textAllCaps === 'true' : look.caps) s.textTransform = 'uppercase';
        s.color = this.res.color(own.textColor) || (look.color ? `var(--an-text${look.color === 2 ? '2' : ''})` : s.color);
      }
      const c = this.res.color(get('textColor'));
      if (c) s.color = c;
      const size = this.res.dim(get('textSize'), this.fontScale);
      if (size) s.fontSize = size + 'px';
      const st = get('textStyle') || '';
      if (has(st, 'bold')) s.fontWeight = '700';
      if (has(st, 'italic')) s.fontStyle = 'italic';
      const ff = get('fontFamily') || get('typeface');
      if (ff) { if (FONTS[ff]) s.fontFamily = FONTS[ff]; if (ff === 'sans-serif-medium') s.fontWeight = '500'; if (ff === 'sans-serif-light') s.fontWeight = '300'; }
      if (get('textAllCaps')) s.textTransform = get('textAllCaps') === 'true' ? 'uppercase' : 'none';
      if (get('letterSpacing')) s.letterSpacing = num(get('letterSpacing')) + 'em';
      if (get('lineSpacingMultiplier')) s.lineHeight = 1.17 * num(get('lineSpacingMultiplier'), 1);
      const g = get('gravity');
      const ta = { center: 'center', textEnd: 'end', viewEnd: 'end', textStart: 'start', viewStart: 'start' }[get('textAlignment')];
      if (g || ta) {
        const h = ta || hAlign(g);
        if (h) { s.textAlign = h; s.justifyContent = h === 'center' ? 'center' : 'flex-' + h; }
        const v = vAlign(g);
        if (v) s.alignItems = v === 'center' ? 'center' : 'flex-' + v;
      }
    }

    content(el, node, tag, dim, get) {
      const s = el.style;
      const kids = () => { for (const c of node.children) el.appendChild(this.view(c, node, tag)); };
      const send = (ev) => { if (!this.design && this.onEvent) this.onEvent({ ...ev, key: node.key }); };

      if (Renderer.widgets[tag]) {
        s.display = FLEX.has(tag) ? 'flex' : 'grid';
        if (tag === 'AppBarLayout') s.flexDirection = 'column';
        else if (s.display === 'grid') { s.gridTemplate = 'minmax(0,1fr) / minmax(0,1fr)'; if (node._h === 'wrap') s.gridTemplateRows = 'auto'; }
        if (/^(TabLayout|NavigationRailView|BottomNavigationView|Chip|ChipGroup)$/.test(tag)) s.display = 'flex';
        Renderer.widgets[tag].call(this, el, node, { get, dim, kids, send });
        return;
      }
      if (CHECK_TAGS[tag]) { this.checkable(el, node, tag, get); return; }
      if (EDIT_TAGS.has(tag)) {
        this.textStyle(el, node, get);
        const it = get('inputType') || '';
        const multi = has(it, 'textMultiLine') || num(get('minLines')) > 1 || num(get('lines')) > 1;
        const inp = document.createElement(multi ? 'textarea' : 'input');
        if (!multi) {
          inp.type = /[pP]assword/.test(it) && !/Visible/.test(it) ? 'password' : 'text';
          if (/number|phone/.test(it)) inp.inputMode = 'decimal';
        } else inp.rows = num(get('lines') || get('minLines'), 2);
        inp.className = 'av-field';
        inp.value = this.pending.has(node.key) ? this.pending.get(node.key) : this.res.string(get('text'));
        inp.placeholder = this.res.string(get('hint'));
        const hc = this.res.color(get('textColorHint'));
        if (hc) inp.style.setProperty('--hint', hc);
        if (get('maxLength')) inp.maxLength = num(get('maxLength'));
        if (this.design) { inp.tabIndex = -1; inp.readOnly = true; }
        inp.disabled = get('enabled') === 'false';
        inp.autocomplete = 'off';
        inp.addEventListener('input', () => {
          if (/^number/.test(it) && !has(it, 'numberPassword')) {
            const ok = inp.value.replace(has(it, 'numberDecimal') ? /[^\d.\-]/g : /[^\d\-]/g, '').replace(/(?!^)-/g, '');
            if (ok !== inp.value) inp.value = ok;
          }
          send({ type: 'text', value: inp.value });
        });
        el.appendChild(inp);
        const err = node.attrs['android:error'];
        if (err) { const e = document.createElement('div'); e.className = 'av-error'; e.textContent = err; el.appendChild(e); }
        return;
      }
      if (TEXT_TAGS.has(tag)) {
        this.textStyle(el, node, get);
        const txt = this.res.string(get('text'));
        const span = document.createElement('span');
        span.className = 'av-text';
        span.textContent = txt || (tag === 'Chronometer' ? '00:00' : '') || (!txt && get('hint') ? this.res.string(get('hint')) : '');
        if (!txt && get('hint')) span.classList.add('av-hint');
        const lines = get('singleLine') === 'true' ? 1 : num(get('maxLines') || get('lines'));
        if (lines) { span.style.display = '-webkit-box'; span.style.webkitLineClamp = lines; span.style.webkitBoxOrient = 'vertical'; span.style.overflow = 'hidden'; }
        const gap = dim('drawablePadding') || 0;
        const icon = (k, after, column) => {
          const d = this.res.drawable(get(k));
          if (!d || d.css) return;
          const i = document.createElement('span');
          i.className = 'av-icon';
          if (d.svg) i.innerHTML = '\u200b' + d.svg; else i.innerHTML = `\u200b<img src="${esc(d.url)}" alt="">`;
          if (column) s.flexDirection = 'column';
          s.gap = gap + 'px';
          if (after) el.append(i); else el.prepend(i);
        };
        el.appendChild(span);
        if (BUTTONS.test(tag)) this.buttonLook(el, node, tag);
        icon('drawableStart'); icon('drawableLeft'); icon('drawableTop', false, true);
        icon('drawableEnd', true); icon('drawableRight', true); icon('drawableBottom', true, true);
        return;
      }
      if (FLEX.has(tag)) {
        const v = this.vertical(node);
        s.display = 'flex';
        s.flexDirection = v ? 'column' : 'row';
        const g = this.a(node, 'gravity');
        const j = v ? vAlign(g) : hAlign(g);
        s.justifyContent = j === 'center' ? 'safe center' : j ? 'flex-' + j : 'flex-start';
        // Android aligns text baselines inside a horizontal LinearLayout by default.
        kids();
        return;
      }
      if (REL.has(tag)) { el.classList.add('av-rel'); s.display = 'block'; kids(); return; }
      if (tag === 'TableLayout') {
        s.display = 'grid';
        const cols = Math.max(1, ...node.children.map(r => (this.tagOf(r) === 'TableRow' ? r.children.reduce((n, c) => n + num(c.attrs['android:layout_span'], 1), 0) : 1)));
        const st = get('stretchColumns') || '';
        const stretch = (i) => st === '*' || st.split(',').map(x => x.trim()).includes(String(i));
        s.gridTemplateColumns = Array.from({ length: cols }, (_, i) => (stretch(i) ? 'auto' : 'max-content')).join(' ');
        s.justifyContent = st ? 'stretch' : 'start';
        s.alignContent = 'start';
        kids();
        return;
      }
      if (tag === 'TableRow') { s.display = 'grid'; s.gridTemplateColumns = 'subgrid'; kids(); return; }
      if (tag === 'GridLayout') {
        s.display = 'grid';
        const n = num(get('columnCount'), Math.max(1, node.children.length));
        const weighted = node.children.some(c => c.attrs['android:layout_columnWeight']);
        s.gridTemplateColumns = `repeat(${n}, ${weighted ? 'minmax(0,1fr)' : 'max-content'})`;
        s.alignContent = 'start';
        kids();
        return;
      }
      if (/ScrollView$/.test(tag)) {
        s.display = 'grid';
        s.gridTemplate = tag === 'HorizontalScrollView' ? 'minmax(0,1fr) / max-content' : 'minmax(min-content,1fr) / minmax(0,1fr)';
        s[tag === 'HorizontalScrollView' ? 'overflowX' : 'overflowY'] = 'auto';
        el.classList.add('av-scroll');
        kids();
        return;
      }
      if (IMAGES.has(tag)) {
        const ref = node.src || get('src') || node.attrs['app:srcCompat'];
        const d = this.res.drawable(ref);
        const c = this.res.color(get('tint') || node.attrs['app:tint']) || (d && d.url && d.tint) || (tag === 'FloatingActionButton' && this.res.theme.filled ? 'var(--fab-on)' : '');
        if (c) s.color = c;
        const st = get('scaleType') || (tag === 'ImageView' ? 'fitCenter' : 'center');
        el.dataset.scale = st;
        if (d && d.svg) el.innerHTML = c ? d.svg.replace(/fill="(?!none)[^"]*"/g, 'fill="currentColor"') : d.svg;
        else if (d && (d.url || d.ref)) this.photo(el, node, d, c, st, get);
        else if (d && d.css) { const b = document.createElement('i'); b.className = 'av-fill'; Object.assign(b.style, d.css); el.appendChild(b); }
        else if (this.design) el.innerHTML = `<span class="av-noimg">${builtinIcon('image')}</span>`;
        return;
      }
      if (tag === 'ProgressBar') {
        const horizontal = /[hH]orizontal/.test(node.attrs.style || '') || get('indeterminate') === 'false' || (!node.attrs.style && node.attrs['android:progress'] !== undefined && node._w !== 'wrap');
        const tint = this.res.color(get('progressTint') || get('indeterminateTint'));
        if (tint) s.setProperty('--tint', tint);
        if (horizontal) el.innerHTML = `<i class="av-track"><b style="width:${pct(get('progress'), get('max'), get('min'))}%"></b></i>`;
        else el.innerHTML = '<i class="av-spinner"></i>';
        el.classList.add(horizontal ? 'av-hprog' : 'av-circ');
        return;
      }
      if (tag === 'SeekBar') {
        const r = document.createElement('input');
        r.type = 'range';
        r.min = num(get('min'));
        r.max = num(get('max'), 100);
        r.value = num(get('progress'));
        const tint = this.res.color(get('progressTint'));
        const thumb = this.res.color(get('thumbTint'));
        if (tint) s.setProperty('--tint', tint);
        if (thumb) s.setProperty('--thumb', thumb);
        const part = () => r.style.setProperty('--p', pct(r.value, r.max, r.min) + '%');
        part();
        r.addEventListener('input', part);
        if (this.design) r.tabIndex = -1;
        r.addEventListener('input', () => send({ type: 'progress', value: Number(r.value) }));
        el.appendChild(r);
        return;
      }
      if (tag === 'RatingBar') {
        const n = num(get('numStars'), 5);
        const val = num(get('rating'));
        const step = num(get('stepSize'), 0.5);
        for (let i = 1; i <= n; i++) {
          const b = document.createElement('i');
          b.className = 'av-star';
          b.style.setProperty('--f', Math.max(0, Math.min(1, val - i + 1)) * 100 + '%');
          if (get('isIndicator') !== 'true') b.addEventListener('click', (e) => {
            e.stopPropagation();
            const r = b.getBoundingClientRect();
            const v = i - 1 + Math.max(step, Math.ceil(((e.clientX - r.left) / r.width) / step) * step);
            send({ type: 'rating', value: Math.min(i, v) });
          });
          el.appendChild(b);
        }
        return;
      }
      if (tag === 'Spinner') {
        const items = this.items(node, get);
        const sel = document.createElement('select');
        sel.innerHTML = items.map((t, i) => `<option value="${i}">${esc(t)}</option>`).join('') || (this.design ? '<option>Öğe 1</option>' : '');
        sel.selectedIndex = node.selected || 0;
        if (this.design) sel.tabIndex = -1;
        sel.addEventListener('change', () => send({ type: 'select', position: sel.selectedIndex }));
        el.appendChild(sel);
        return;
      }
      if (['ListView', 'GridView', 'RecyclerView', 'ExpandableListView'].includes(tag)) {
        el.classList.add('av-scroll', 'av-list');
        if (tag === 'GridView') { s.display = 'grid'; s.gridTemplateColumns = `repeat(${/^\d+$/.test(get('numColumns') || '') ? get('numColumns') : 'auto-fit'}, minmax(${/^\d+$/.test(get('numColumns') || '') ? 0 : 90}px,1fr))`; s.gap = `${dim('verticalSpacing') || 0}px ${dim('horizontalSpacing') || 0}px`; }
        const rows = node.itemViews || null;
        const items = rows ? [] : this.items(node, get);
        const names = !rows && !items.length && this.design ? Array.from({ length: 12 }, (_, i) => `Item ${i + 1}`) : items;
        const row = (inner, i) => {
          const r = document.createElement('div');
          r.className = 'av-row' + (node.checkedItems && node.checkedItems.includes(i) ? ' av-row-on' : '');
          if (typeof inner === 'string') {
            r.textContent = inner;
            r.classList.add('av-row-text');
            if (node.mark) { const on = r.classList.contains('av-row-on'); r.classList.remove('av-row-on'); r.insertAdjacentHTML('beforeend', node.mark === 'tick' ? `<b class="av-tick">${on ? '✓' : ''}</b>` : `<i class="av-${node.mark}${on ? ' av-on' : ''}"></i>`); }
          } else r.appendChild(inner);
          if (tag !== 'RecyclerView') { r.dataset.pos = i; r.dataset.list = node.key; }
          el.appendChild(r);
        };
        if (rows) rows.forEach((n, i) => { const v = this.view(n, { tag: 'FrameLayout', attrs: {}, children: [] }, 'FrameLayout'); if (n._w === 'match') v.style.width = '100%'; row(v, i); });
        else names.forEach(row);
        if (!this.design && !names.length && !(rows && rows.length)) el.classList.add('av-empty');
        return;
      }
      if (tag === 'DatePicker' || tag === 'TimePicker' || tag === 'CalendarView') {
        const i = document.createElement('input');
        i.type = tag === 'TimePicker' ? 'time' : 'date';
        i.value = tag === 'TimePicker' ? '09:30' : new Date().toISOString().slice(0, 10);
        i.className = 'av-field av-picker';
        i.readOnly = Boolean(this.design);
        i.addEventListener('change', () => send({ type: 'text', value: i.value }));
        el.appendChild(i);
        return;
      }
      if (tag === 'WebView') { el.innerHTML = `<span class="av-web">${esc(node.attrs['android:url'] || 'WebView')}</span>`; return; }
      if (tag === 'CardView' || tag === 'MaterialCardView') {
        s.background = this.res.color(node.attrs['app:cardBackgroundColor']) || (this.res.theme.filled ? 'var(--an-surface)' : this.dark ? '#424242' : '#fff');
        const mat = tag === 'MaterialCardView' ? this.res.theme.kind : '';
        const r = this.res.dim(node.attrs['app:cardCornerRadius']);
        s.borderRadius = (r == null ? { m3: 12, '': 2 }[mat] || 4 : r) + 'px';
        const e = this.res.dim(node.attrs['app:cardElevation']);
        const ev = e == null ? { m3: 0, '': 2 }[mat] === 0 ? 0 : mat ? 1 : 2 : e;
        const line = this.res.dim(node.attrs['app:strokeWidth']);
        if (line || (line == null && mat === 'm3')) s.outline = `${line || 1}px solid ${this.res.color(node.attrs['app:strokeColor']) || 'var(--an-out2)'}`, s.outlineOffset = `-${line || 1}px`;
        s.boxShadow = ev ? `0 ${ev / 2}px ${ev * 1.5}px rgba(0,0,0,.25)` : 'none';
        const cp = this.res.dim(node.attrs['app:contentPadding']);
        if (cp) s.padding = cp + 'px';
      }
      if (tag === 'include') { el.innerHTML = `<span class="av-web">${esc(node.attrs.layout || '')}</span>`; return; }
      // FrameLayout, CardView, custom containers, plain View
      s.display = 'grid';
      s.gridTemplate = 'minmax(0,1fr) / minmax(0,1fr)';
      if (node._h === 'wrap') s.gridTemplateRows = 'auto';
      if (node.tag.includes('.') && !node.children.length && !['CardView', 'MaterialCardView'].includes(tag) && this.design) el.innerHTML = `<span class="av-web">${esc(tag)}</span>`;
      kids();
    }

    /** A photo the way ImageView shows it; its size in dp comes from the app (node.natural). */
    photo(el, node, d, tint, scale, get) {
      if (d.alpha != null) el.style.setProperty('--pic', d.alpha);
      if (!node.natural) { el.innerHTML = `<img src="${esc(d.url)}" alt="">`; return; }
      const [w, h] = node.natural;
      const area = document.createElement('div');
      area.className = 'av-area';
      const room = document.createElement('i');
      room.className = 'av-room';
      const adjust = get('adjustViewBounds') === 'true';
      Object.assign(room.style, adjust ? { width: node._w === 'wrap' ? w + 'px' : '100%', maxWidth: '100%', aspectRatio: `${w} / ${h}` } : { width: w + 'px', height: h + 'px' });
      const img = document.createElement(tint ? 'i' : 'img');
      img.className = 'av-pic';
      const s = img.style;
      const fixed = scale === 'center' || scale === 'matrix';
      if (fixed) Object.assign(s, { width: w + 'px', height: h + 'px' });
      if (scale === 'center') Object.assign(s, { left: '50%', top: '50%', transform: 'translate(-50%,-50%)' });
      if (scale === 'matrix') Object.assign(s, { transformOrigin: '0 0', transform: node.matrix ? `matrix(${node.matrix.join(',')})` : '' });
      if (scale === 'centerInside') Object.assign(s, { width: `min(100%, ${w}px)`, height: `min(100%, ${h}px)`, inset: '0', margin: 'auto' });
      const fit = { fitXY: ['fill', '100% 100%'], centerCrop: ['cover', 'cover'], matrix: ['fill', '100% 100%'], center: ['fill', '100% 100%'] }[scale] || ['contain', 'contain'];
      const at = scale === 'fitStart' ? '0 0' : scale === 'fitEnd' ? '100% 100%' : '50% 50%';
      if (tint) {
        Object.assign(s, { background: tint, maskSize: fit[1], maskPosition: at, maskRepeat: 'no-repeat' });
        Promise.resolve(d.url).then((u) => { if (u) s.maskImage = `url("${u}")`; });
      } else {
        img.alt = '';
        img.draggable = false;
        Object.assign(s, { objectFit: fit[0], objectPosition: at });
        if (d.ref) this.bitmapInto(img, d.ref); else img.src = d.url;
        if (node.colors) s.filter = matrixFilter(node.colors);
      }
      area.append(room, img);
      el.appendChild(area);
    }

    items(node, get) {
      if (node.items) return node.items;
      const m = /^@array\/(\w+)$/.exec(get('entries') || '');
      return m ? this.res.values.array[m[1]] || [] : [];
    }

    checkable(el, node, tag, get) {
      this.textStyle(el, node, get);
      const kind = CHECK_TAGS[tag];
      const on = get('checked') === 'true';
      el.classList.add('av-checkable');
      el.classList.toggle('av-on', on);
      const tint = this.res.color(get('buttonTint') || get('thumbTint'));
      if (tint) el.style.setProperty('--tint', tint);
      let label = this.res.string(get('text'));
      if (kind === 'toggle') label = this.res.string(get(on ? 'textOn' : 'textOff')) || (this.L ? this.L(on ? 'Açık' : 'Kapalı', on ? 'On' : 'Off') : on ? 'On' : 'Off');
      const text = `<span class="av-text">${esc(label)}</span>`;
      el.innerHTML = kind === 'toggle' ? `${text}<i class="av-bar"></i>` : kind === 'switch' ? `${text}<i class="av-sw"></i>` : `<i class="av-${kind}">\u200b</i>${text}`;
    }

    /* ---------- RelativeLayout / ConstraintLayout ---------- */
    /** Must run once the element is in the document. */
    solve(root) {
      const list = [root, ...root.querySelectorAll('.av-rel')].filter(e => e.classList.contains('av-rel'));
      for (let pass = 0; pass < 2; pass++) for (const el of (pass ? [...list].reverse() : list)) this.solveOne(el);
      for (const el of list) this.solveOne(el);
    }
    /** After a text has changed in a tree that is already on the screen. */
    settle(root) {
      for (const el of [root, ...root.querySelectorAll('.av-rel')]) {
        const entry = el.classList.contains('av-rel') && this.nodes.get(el.dataset.key);
        if (entry && entry.node._h === 'wrap') el.style.minHeight = (this.res.dim(this.a(entry.node, 'minHeight')) || 0) + 'px';
      }
      this.solve(root);
    }
    solveOne(el) {
      const entry = this.nodes.get(el.dataset.key);
      if (!entry) return;
      const { node } = entry;
      const constraint = this.tagOf(node) === 'ConstraintLayout';
      const cs = getComputedStyle(el);
      const pl = parseFloat(cs.paddingLeft);
      const pt = parseFloat(cs.paddingTop);
      const pr = parseFloat(cs.paddingRight);
      const pb = parseFloat(cs.paddingBottom);
      const kids = node.children.map(n => ({ n, el: this.nodes.get(String(n.key)).el, id: (n.attrs['android:id'] || '').replace(/^@\+?id\//, ''), m: n._m || { t: 0, b: 0, l: 0, r: 0 } })).filter(k => !k.el.classList.contains('av-gone') || constraint);
      if (!kids.length) { if (node._w === 'wrap') el.style.minWidth = pl + pr + 'px'; return; }
      const byId = new Map(kids.map(k => [k.id, k]));
      const ref = (v) => byId.get((v || '').replace(/^@\+?id\//, ''));

      const wrapW = node._w === 'wrap' && !el.style.flex.includes('1');
      if (wrapW) el.style.width = '';
      let W = el.clientWidth - pl - pr;
      for (const k of kids) { if (typeof k.n._w !== 'number' || k.n._w === 0) k.el.style.width = 'max-content'; k.el.style.maxWidth = Math.max(0, wrapW ? 2000 : W - k.m.l - k.m.r) + 'px'; }
      const place = constraint ? this.constrain : this.relate;
      if (wrapW) {
        W = 0;
        for (const k of kids) W = Math.max(W, wide(k.el) + k.m.l + k.m.r);
        place.call(this, kids, ref, 'x', W);
        W = Math.max(W, ...kids.map(k => k.x1 + k.m.r));
        el.style.width = W + pl + pr + 'px';
      }
      place.call(this, kids, ref, 'x', W);
      for (const k of kids) { k.el.style.left = pl + k.x0 + 'px'; k.el.style.maxWidth = 'none'; k.el.style.width = Math.max(0, k.x1 - k.x0) + 'px'; }

      const wrapH = node._h === 'wrap';
      for (const k of kids) if (typeof k.n._h !== 'number' || k.n._h === 0) k.el.style.height = 'auto';
      let H = el.clientHeight - pt - pb;
      if (wrapH) {
        H = Math.max(...kids.map(k => k.el.offsetHeight + k.m.t + k.m.b));
        place.call(this, kids, ref, 'y', H);
        H = Math.max(H, ...kids.map(k => k.y1 + k.m.b));
        el.style.minHeight = H + pt + pb + 'px';
      }
      place.call(this, kids, ref, 'y', H);
      for (const k of kids) { k.el.style.top = pt + k.y0 + 'px'; k.el.style.height = Math.max(0, k.y1 - k.y0) + 'px'; }
    }

    relate(kids, ref, ax, size) {
      const X_ = ax === 'x';
      const r = X_
        ? { ps: ['alignParentStart', 'alignParentLeft'], pe: ['alignParentEnd', 'alignParentRight'], c: ['centerHorizontal', 'centerInParent'], after: ['toEndOf', 'toRightOf'], before: ['toStartOf', 'toLeftOf'], as: ['alignStart', 'alignLeft'], ae: ['alignEnd', 'alignRight'] }
        : { ps: ['alignParentTop'], pe: ['alignParentBottom'], c: ['centerVertical', 'centerInParent'], after: ['below'], before: ['above'], as: ['alignTop', 'alignBaseline'], ae: ['alignBottom'] };
      const val = (k, names) => { for (const n of names) { const v = k.n.attrs['android:layout_' + n]; if (v !== undefined && v !== 'false') return v; } return undefined; };
      const [s, e, ms, me, dim] = X_ ? ['x0', 'x1', 'l', 'r', '_w'] : ['y0', 'y1', 't', 'b', '_h'];
      for (const k of kids) { k[s] = 0; k[e] = 0; }
      for (let pass = 0; pass <= Math.min(kids.length, 8); pass++) {
        for (const k of kids) {
          let a = null;
          let b = null;
          if (val(k, r.ps)) a = k.m[ms];
          if (val(k, r.pe)) b = size - k.m[me];
          const af = ref(val(k, r.after)); if (af) a = af[e] + af.m[me] + k.m[ms];
          const bf = ref(val(k, r.before)); if (bf) b = bf[s] - bf.m[ms] - k.m[me];
          const as = ref(val(k, r.as)); if (as) a = as[s] + k.m[ms];
          const ae = ref(val(k, r.ae)); if (ae) b = ae[e] - k.m[me];
          const natural = X_ ? wide(k.el) : k.el.offsetHeight;
          const n = k.n[dim];
          const len = typeof n === 'number' ? n : (X_ && k.nat == null ? (k.nat = natural) : X_ ? k.nat : natural);
          if (n === 'match') { a = a == null ? k.m[ms] : a; b = b == null ? size - k.m[me] : b; k[s] = a; k[e] = Math.max(a, b); } else if (a != null && b != null && typeof n !== 'number') { k[s] = a; k[e] = Math.max(a, b); } else if (a != null) { k[s] = a; k[e] = a + len; } else if (b != null) { k[e] = b; k[s] = b - len; } else if (val(k, r.c)) { k[s] = (size - len) / 2; k[e] = k[s] + len; } else { k[s] = k.m[ms]; k[e] = k[s] + len; }
        }
      }
      if (X_) for (const k of kids) k.nat = null;
    }

    constrain(kids, ref, ax, size) {
      const X_ = ax === 'x';
      const [s, e, ms, me, dim] = X_ ? ['x0', 'x1', 'l', 'r', '_w'] : ['y0', 'y1', 't', 'b', '_h'];
      const names = X_ ? { S: ['Start', 'Left'], E: ['End', 'Right'] } : { S: ['Top'], E: ['Bottom'] };
      const find = (k, side) => {
        for (const me_ of names[side]) for (const other of ['S', 'E']) for (const o of names[other]) {
          const v = k.n.attrs[`app:layout_constraint${me_}_to${o}Of`];
          if (v) return v === 'parent' ? { parent: true, side: other } : ref(v) ? { k: ref(v), side: other } : null;
        }
        return null;
      };
      for (const k of kids) {
        k.S = find(k, 'S');
        k.E = find(k, 'E');
        k.gone = k.el.classList.contains('av-gone');
        const n = k.n[dim];
        k.len = k.gone ? 0 : typeof n === 'number' && n > 0 ? n : X_ ? wide(k.el) : k.el.offsetHeight;
        const ratio = /^(?:[WH],)?([\d.]+):([\d.]+)$/.exec(k.n.attrs['app:layout_constraintDimensionRatio'] || '');
        if (ratio && !X_ && n === 0) k.len = (k.x1 - k.x0) * (ratio[2] / ratio[1]);
        k.ratio = Boolean(ratio) && !X_ && n === 0;
        k[s] = 0;
        k[e] = k.len;
        k.chain = null;
      }
      const at = (c) => (c.parent ? (c.side === 'S' ? 0 : size) : c.side === 'S' ? c.k[s] : c.k[e]);
      // Chains: neighbours that point at each other
      const chains = [];
      for (const k of kids) {
        const next = (x) => (x.E && x.E.k && x.E.side === 'S' && x.E.k.S && x.E.k.S.k === x && x.E.k.S.side === 'E' ? x.E.k : null);
        const prev = k.S && k.S.k && k.S.side === 'E' && next(k.S.k) === k;
        if (prev || !next(k)) continue;
        const list = [k];
        while (next(list[list.length - 1]) && list.length < 60) list.push(next(list[list.length - 1]));
        list.forEach(x => { x.chain = list; });
        chains.push(list);
      }
      const axis = X_ ? 'Horizontal' : 'Vertical';
      for (let pass = 0; pass <= Math.min(kids.length + 1, 9); pass++) {
        for (const list of chains) {
          const head = list[0];
          const last = list[list.length - 1];
          const a = head.S ? at(head.S) : 0;
          const b = last.E ? at(last.E) : size;
          const flex = list.filter(k => k.n[dim] === 0 && !k.gone);
          const fixed = list.reduce((t, k) => t + (flex.includes(k) ? 0 : k.len) + k.m[ms] + k.m[me], 0);
          const free = Math.max(0, b - a - fixed);
          const style = head.n.attrs[`app:layout_constraint${axis}_chainStyle`] || 'spread';
          let gap = 0;
          let p = a;
          if (flex.length) {
            const wt = (k) => num(k.n.attrs[`app:layout_constraint${axis}_weight`], 1);
            const sum = flex.reduce((t, k) => t + wt(k), 0) || 1;
            flex.forEach(k => { k.len = free * wt(k) / sum; });
          } else if (style === 'packed') p = a + free * num(head.n.attrs[`app:layout_constraint${axis}_bias`], 0.5);
          else if (style === 'spread_inside') gap = list.length > 1 ? free / (list.length - 1) : 0;
          else { gap = free / (list.length + 1); p = a + gap; }
          for (const k of list) { p += k.m[ms]; k[s] = p; k[e] = p + k.len; p = k[e] + k.m[me] + gap; }
        }
        for (const k of kids) {
          if (k.chain) continue;
          const n = k.n[dim];
          if (n === 'match') { k[s] = k.m[ms]; k[e] = size - k.m[me]; continue; }
          const a = k.S ? at(k.S) + k.m[ms] : null;
          const b = k.E ? at(k.E) - k.m[me] : null;
          if (a != null && b != null) {
            if (n === 0 && !k.ratio) { k[s] = a; k[e] = Math.max(a, b); } else { const bias = num(k.n.attrs[`app:layout_constraint${axis}_bias`], 0.5); k[s] = a + (b - a - k.len) * bias; k[e] = k[s] + k.len; }
          } else if (a != null) { k[s] = a; k[e] = a + k.len; } else if (b != null) { k[e] = b; k[s] = b - k.len; } else {
            const bl = !X_ && ref(k.n.attrs['app:layout_constraintBaseline_toBaselineOf']);
            k[s] = bl ? (bl[s] + bl[e] - k.len) / 2 : k.m[ms];
            k[e] = k[s] + k.len;
          }
        }
      }
    }
  }
  /** A ColorMatrix as a CSS filter. */
  function matrixFilter(m) {
    const v = m.map((x, i) => (i % 5 === 4 ? x / 255 : x)).join(' ');
    return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg"><filter id="f" color-interpolation-filters="sRGB"><feColorMatrix values="${v}"/></filter></svg>`)}#f")`;
  }
  const pct = (v, max, min) => { const a = num(min); const m = num(max, 100); return Math.max(0, Math.min(100, ((num(v) - a) / ((m - a) || 1)) * 100)); };

  Renderer.widgets = {}; // filled by widgets.js
  window.StudioRender = { Resources, Renderer, CHECK_TAGS, EDIT_TAGS, androidString };
})();
