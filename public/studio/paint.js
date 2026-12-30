/*
 * Repeats on a <canvas> what the app has drawn in onDraw(): the Java side records every step
 * (com.lab.LabPen), positions are pixels of the phone.
 */
(function () {
  'use strict';
  const MODES = {
    SRC: 'source-over', DST_OVER: 'destination-over', SRC_IN: 'source-in', DST_IN: 'destination-in', SRC_OUT: 'source-out', DST_OUT: 'destination-out',
    SRC_ATOP: 'source-atop', DST_ATOP: 'destination-atop', XOR: 'xor', DARKEN: 'darken', LIGHTEN: 'lighten', MULTIPLY: 'multiply', SCREEN: 'screen', ADD: 'lighter', OVERLAY: 'overlay', CLEAR: 'destination-out'
  };
  /** On Android these change only what is drawn on; a canvas would change everything around it too. */
  const INSIDE = new Set(['SRC', 'SRC_IN', 'DST_IN', 'SRC_OUT', 'DST_ATOP', 'CLEAR']);
  const FONTS = { monospace: 'monospace', mono: 'monospace', serif: 'serif', cursive: 'cursive', casual: 'cursive', 'sans-serif-condensed': '"Roboto Condensed","Arial Narrow",sans-serif' };
  const css = (c) => `rgba(${c >>> 16 & 255},${c >>> 8 & 255},${c & 255},${Math.round((c >>> 24) / 2.55) / 100})`;
  const solid = (c) => `rgb(${c >>> 16 & 255},${c >>> 8 & 255},${c & 255})`;
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };

  /** Keeps loaded pictures and paints again when a missing one has arrived. */
  class Painter {
    /** url(ref): address of a "@bitmap/id.version", or a promise for it. */
    constructor(url) {
      this.url = url;
      this.pictures = new Map(); // address or bitmap name -> { img, ready }
      this.latest = new Map(); // bitmap id -> last loaded picture
      this.waiting = new Map(); // canvas -> [drawing, part, res]
      this.made = new Map(); // changed copies of pictures
    }
    clear() { this.pictures.clear(); this.latest.clear(); this.waiting.clear(); this.made.clear(); }

    /** The loaded picture, an older version of the same bitmap, or null. */
    picture(ref) {
      const id = ref.startsWith('@bitmap/') ? ref.slice(0, ref.lastIndexOf('.')) : '';
      let p = this.pictures.get(ref);
      if (!p) {
        p = { img: new Image(), ready: false };
        this.pictures.set(ref, p);
        p.img.onload = () => {
          p.ready = true;
          if (id) this.latest.set(id, p.img);
          for (const [c, args] of [...this.waiting]) { this.waiting.delete(c); if (c.isConnected) this.paint(c, ...args); }
        };
        Promise.resolve(id ? this.url(ref) : ref).then((src) => { if (src) p.img.src = src; else this.pictures.delete(ref); });
        if (id) for (const old of [...this.pictures.keys()].filter(k => k.startsWith(id + '.')).slice(0, -3)) this.pictures.delete(old);
      }
      return p.ready ? p.img : (this.missing = true, this.latest.get(id) || null);
    }

    /** part: 'under' or 'over' the content of the view, or 'all'. */
    paint(el, drawing, part, res) {
      const { w, h, ops } = drawing;
      if (el.width !== w) el.width = w;
      if (el.height !== h) el.height = h;
      let g = el.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, h);
      g.save();
      this.missing = false;
      let mute = part === 'over';
      const layers = [];
      const paint = (i) => (i < 0 ? null : drawing.paints[i]);
      const shaped = (p, make, line) => { if (!mute) { const path = new Path2D(); make(path); this.shape(g, path, p, 'nonzero', line); } };
      for (const o of ops) {
        switch (o[0]) {
          case '=': if (part === 'under') { while (layers.length) g = this.pop(g, layers); g.restore(); if (this.missing) this.waiting.set(el, [drawing, part, res]); return; } mute = false; break;
          case 's': g.save(); layers.push(null); break;
          case 'sl': { g.save(); const top = canvas(w, h).getContext('2d'); top.setTransform(g.getTransform()); layers.push({ under: g, p: paint(o[1]) }); g = top; break; }
          case 'R': g = this.pop(g, layers); break;
          case 'x': g.transform(o[1], o[2], o[3], o[4], o[5], o[6]); break;
          case 'm': g.setTransform(o[1], o[2], o[3], o[4], o[5], o[6]); break;
          case 'cl': g.clip(new Path2D(o[1])); break;
          case 'co': { const all = new Path2D('M-1e6 -1e6H1e6V1e6H-1e6Z'); all.addPath(new Path2D(o[1])); g.clip(all, 'evenodd'); break; }
          case 'c': if (!mute) { const inv = g.getTransform().inverse(); const path = new Path2D(); const all = new Path2D(); all.rect(0, 0, w, h); path.addPath(all, inv); this.shape(g, path, { ...paint(o[1]), s: 0 }); } break;
          case 'r': shaped(paint(o[5]), (s) => s.rect(o[1], o[2], o[3] - o[1], o[4] - o[2])); break;
          case 'rr': shaped(paint(o[7]), (s) => { const W = o[3] - o[1], H = o[4] - o[2]; s.roundRect(o[1], o[2], W, H, { x: Math.max(0, Math.min(o[5], W / 2)), y: Math.max(0, Math.min(o[6], H / 2)) }); }); break;
          case 'o': shaped(paint(o[5]), (s) => s.ellipse((o[1] + o[3]) / 2, (o[2] + o[4]) / 2, Math.abs(o[3] - o[1]) / 2, Math.abs(o[4] - o[2]) / 2, 0, 0, Math.PI * 2)); break;
          case 'a': shaped(paint(o[8]), (s) => {
            const x = (o[1] + o[3]) / 2, y = (o[2] + o[4]) / 2, a = o[5] * Math.PI / 180;
            if (o[7]) s.moveTo(x, y);
            s.ellipse(x, y, Math.abs(o[3] - o[1]) / 2, Math.abs(o[4] - o[2]) / 2, 0, a, a + o[6] * Math.PI / 180, o[6] < 0);
            if (o[7]) s.closePath();
          }); break;
          case 'l': shaped(paint(o[5]), (s) => { s.moveTo(o[1], o[2]); s.lineTo(o[3], o[4]); }, true); break;
          case 'pt': { const p = paint(o[4]); shaped({ ...p, s: 0 }, (s) => { if (p.cap === 'round') s.arc(o[1], o[2], o[3], 0, Math.PI * 2); else s.rect(o[1] - o[3], o[2] - o[3], o[3] * 2, o[3] * 2); }); break; }
          case 'p': if (!mute) this.shape(g, new Path2D(o[1]), paint(o[3]), o[2] ? 'evenodd' : 'nonzero'); break;
          case 't': if (!mute) this.text(g, o[1], o[2], o[3], o[4], paint(o[5])); break;
          case 'b': if (!mute) this.bitmap(g, o, paint(o[12])); break;
          case 'd': if (!mute) this.drawable(g, res && res.drawable(o[1]), o); break;
          default:
        }
      }
      while (layers.length) g = this.pop(g, layers);
      g.restore();
      if (this.missing) this.waiting.set(el, [drawing, part, res]); else this.waiting.delete(el);
    }
    pop(g, layers) {
      if (!layers.length) return g;
      const l = layers.pop();
      if (!l) { g.restore(); return g; }
      const { under, p } = l;
      under.setTransform(1, 0, 0, 1, 0, 0);
      under.globalAlpha = p ? (p.c >>> 24) / 255 : 1;
      under.globalCompositeOperation = (p && MODES[p.x]) || 'source-over';
      under.drawImage(g.canvas, 0, 0);
      under.restore();
      return under;
    }

    /** Runs draw() with the mode, the shadow and the blur of a paint. bounds: the path that is changed. */
    styled(g, p, bounds, rule, draw) {
      g.save();
      const s = Math.hypot(g.getTransform().a, g.getTransform().b) || 1;
      if (p.blur) g.filter = `blur(${(p.blur * 0.577 + 0.5) * s}px)`;
      if (p.sd) { g.shadowColor = css(p.sc); g.shadowBlur = p.sd[0] * 1.155 + 1; g.shadowOffsetX = p.sd[1]; g.shadowOffsetY = p.sd[2]; }
      if (p.x === 'DST') { g.restore(); return; }
      if (p.x && INSIDE.has(p.x) && bounds) g.clip(bounds, rule);
      if (p.x === 'SRC' && bounds) { g.save(); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; g.fillStyle = '#000'; g.fill(bounds, rule); g.restore(); }
      if (p.x) g.globalCompositeOperation = MODES[p.x] || 'source-over';
      draw(p.x === 'CLEAR');
      g.restore();
    }
    ink(g, p, clear) {
      if (clear) return '#000';
      if (!p.sh) return css(p.c);
      g.globalAlpha *= (p.c >>> 24) / 255;
      return this.shader(g, p) || solid(p.c);
    }
    shape(g, path, p, rule = 'nonzero', line = false) {
      const stroke = line || p.s === 1;
      this.styled(g, p, stroke ? null : path, rule, (clear) => {
        const ink = this.ink(g, p, clear);
        if (!stroke || p.s === 2 && !line) {
          g.fillStyle = ink;
          if (p.lm && p.sh) {
            // The path stays where it is, only the colours move.
            g.clip(path, rule);
            g.transform(...p.lm);
            const inv = g.getTransform().inverse(), all = new Path2D(), box = new Path2D();
            box.rect(0, 0, g.canvas.width, g.canvas.height);
            all.addPath(box, inv);
            g.fill(all);
            return;
          }
          g.fill(path, rule);
          if (p.s !== 2) return;
        }
        const t = g.getTransform();
        g.strokeStyle = ink;
        g.lineWidth = p.w || 1 / (Math.sqrt(Math.abs(t.a * t.d - t.b * t.c)) || 1);
        g.lineCap = p.cap || 'butt';
        g.lineJoin = p.join || 'miter';
        g.miterLimit = 4;
        if (p.d) { g.setLineDash(p.d); g.lineDashOffset = p.dp || 0; }
        g.stroke(path);
      });
    }

    shader(g, p) {
      const [kind, at, tile, colors, positions] = p.sh;
      if (kind === 'bitmap') {
        const [, ref, w, h, tx, ty] = p.sh;
        const img = this.picture(ref);
        if (!img) return null;
        const pattern = g.createPattern(img, tx === 'CLAMP' && ty === 'CLAMP' ? 'no-repeat' : tx === 'CLAMP' ? 'repeat-y' : ty === 'CLAMP' ? 'repeat-x' : 'repeat');
        if (pattern && (img.naturalWidth !== w || img.naturalHeight !== h)) pattern.setTransform(new DOMMatrix([w / img.naturalWidth, 0, 0, h / img.naturalHeight, 0, 0]));
        return pattern;
      }
      const n = colors.length;
      const stops = colors.map((c, i) => [positions && positions.length ? Math.max(0, Math.min(1, positions[i])) : i / (n - 1), css(c)]);
      const again = tile === 'REPEAT' || tile === 'MIRROR' ? 20 : 0;
      const fill = (gr, from, to) => {
        const all = to - from;
        for (let k = from; k < to; k++) for (const [s, c] of (tile === 'MIRROR' && Math.abs(k) % 2 ? stops.map(([s, c]) => [1 - s, c]).reverse() : stops)) gr.addColorStop(Math.max(0, Math.min(1, (k - from + s) / all)), c);
        return gr;
      };
      if (kind === 'linear') {
        const [x0, y0, x1, y1] = at;
        const dx = x1 - x0, dy = y1 - y0;
        return fill(g.createLinearGradient(x0 - dx * again, y0 - dy * again, x1 + dx * again, y1 + dy * again), -again, again + 1);
      }
      if (kind === 'radial') return fill(g.createRadialGradient(at[0], at[1], 0, at[0], at[1], at[2] * (again + 1)), 0, again + 1);
      return fill(g.createConicGradient(0, at[0], at[1]), 0, 1);
    }

    text(g, text, x, y, width, p) {
      this.styled(g, p, null, 'nonzero', (clear) => {
        const ink = this.ink(g, p, clear);
        const light = /light|thin/.test(p.font || '');
        g.font = `${p.i ? 'italic ' : ''}${p.b ? 700 : /medium/.test(p.font || '') ? 500 : light ? 300 : 400} ${p.ts}px ${FONTS[p.font] || 'Roboto,"Segoe UI",system-ui,sans-serif'}`;
        g.textBaseline = 'alphabetic';
        g.translate(x, y);
        // The app has placed the text by the widths of Android's own font.
        const own = g.measureText(text).width;
        if (own > 0 && width > 0 && Math.abs(width / own - 1) < 0.3) g.scale(width / own, 1);
        if (p.s !== 1) { g.fillStyle = ink; g.fillText(text, 0, 0); }
        if (p.s) { g.strokeStyle = ink; g.lineWidth = p.w || 1; g.lineJoin = p.join || 'miter'; g.strokeText(text, 0, 0); }
        g.fillStyle = ink;
        if (p.u) g.fillRect(0, p.ts * 0.11, own, p.ts * 0.05);
        if (p.st) g.fillRect(0, -p.ts * 0.28, own, p.ts * 0.05);
      });
    }

    bitmap(g, o, p) {
      let img = this.picture(o[1]);
      if (!img) return;
      const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
      if (p && (p.cm || p.cf)) img = this.changed(o[1], img, p);
      const [l, t, r, b] = [o[8], o[9], o[10], o[11]];
      const draw = () => { try { g.drawImage(img, o[6] * W, o[7] * H, o[2] * W, o[5] * H, l, t, r - l, b - t); } catch (_) { /* a part outside of the picture */ } };
      if (!p) { draw(); return; }
      const box = new Path2D();
      box.rect(l, t, r - l, b - t);
      this.styled(g, p, box, 'nonzero', (clear) => { g.globalAlpha *= clear ? 1 : (p.c >>> 24) / 255; draw(); });
    }
    /** A copy of the picture with the colour filter of the paint. */
    changed(ref, img, p) {
      const key = ref + JSON.stringify([p.cm, p.cf]);
      let c = this.made.get(key);
      if (c && c.from === img) return c;
      c = canvas(img.naturalWidth, img.naturalHeight);
      c.from = img;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      if (p.cf) {
        const mode = p.cf[1];
        g.globalCompositeOperation = mode === 'SRC_OVER' ? 'source-atop' : MODES[mode] || 'source-atop';
        g.fillStyle = css(p.cf[0]);
        g.fillRect(0, 0, c.width, c.height);
        if (['MULTIPLY', 'SCREEN', 'DARKEN', 'LIGHTEN', 'ADD', 'OVERLAY'].includes(mode)) { g.globalCompositeOperation = 'destination-in'; g.drawImage(img, 0, 0); }
      } else {
        const m = p.cm;
        const data = g.getImageData(0, 0, c.width, c.height);
        const d = data.data;
        for (let i = 0; i < d.length; i += 4) {
          const R = d[i], G = d[i + 1], B = d[i + 2], A = d[i + 3];
          for (let k = 0; k < 4; k++) d[i + k] = m[k * 5] * R + m[k * 5 + 1] * G + m[k * 5 + 2] * B + m[k * 5 + 3] * A + m[k * 5 + 4];
        }
        g.putImageData(data, 0, 0);
      }
      if (this.made.size > 12) this.made.delete(this.made.keys().next().value);
      this.made.set(key, c);
      return c;
    }

    /** A drawable file: a picture, a vector, a colour or a shape. */
    drawable(g, d, o) {
      if (!d) return;
      const [l, t, w, h] = [o[2], o[3], o[4] - o[2], o[5] - o[3]];
      g.save();
      g.globalAlpha *= (o[6] / 255) * (d.alpha == null ? 1 : d.alpha);
      if (d.url || d.svg) {
        const img = this.picture(d.url || 'data:image/svg+xml,' + encodeURIComponent(d.svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="none" ').replaceAll('currentColor', d.tint || '#000')));
        if (img) {
          let from = img;
          if (d.tint && d.url) { from = canvas(img.naturalWidth, img.naturalHeight); const c = from.getContext('2d'); c.drawImage(img, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = d.tint; c.fillRect(0, 0, from.width, from.height); }
          g.drawImage(from, l, t, w, h);
        }
      } else if (d.shape) {
        const s = d.shape;
        const K = 2.625;
        const inset = (s.stroke || 0) * K / 2;
        const path = new Path2D();
        if (s.oval) path.ellipse(l + w / 2, t + h / 2, Math.max(0, w / 2 - inset), Math.max(0, h / 2 - inset), 0, 0, Math.PI * 2);
        else path.roundRect(l + inset, t + inset, Math.max(0, w - inset * 2), Math.max(0, h - inset * 2), (s.radii || [0, 0, 0, 0]).map(r => Math.min(r * K, w / 2, h / 2)));
        let ink = s.color;
        if (s.colors && s.colors.length > 1) {
          let gr;
          if (s.type === 'radial') gr = g.createRadialGradient(l + w / 2, t + h / 2, 0, l + w / 2, t + h / 2, Math.max(1, w / 2));
          else if (s.type === 'sweep') gr = g.createConicGradient(0, l + w / 2, t + h / 2);
          else {
            const a = (s.angle || 0) * Math.PI / 180;
            const len = Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a));
            const x = Math.sin(a) * len / 2, y = -Math.cos(a) * len / 2;
            gr = g.createLinearGradient(l + w / 2 - x, t + h / 2 - y, l + w / 2 + x, t + h / 2 + y);
          }
          s.colors.forEach((c, i) => gr.addColorStop(i / (s.colors.length - 1), c));
          ink = gr;
        }
        if (ink) { g.fillStyle = ink; g.fill(path); }
        if (s.stroke) { g.lineWidth = s.stroke * K; g.strokeStyle = s.strokeColor || '#000'; if (s.dash) g.setLineDash([g.lineWidth * 3, g.lineWidth * 2]); g.stroke(path); }
      }
      g.restore();
    }
  }
  window.StudioPaint = { Painter };
})();
