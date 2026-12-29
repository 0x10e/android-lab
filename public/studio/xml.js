/*
 * Position-preserving XML model shared by the browser and the Node server.
 * All edits are text patches, so comments, spacing and attribute order written
 * by the user survive every change made in the visual editor.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.StudioXml = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const NAME = /[A-Za-z_][A-Za-z0-9_.\-:]*/y;

  function unescapeXml(s) {
    return String(s).replace(/&(#x[0-9a-fA-F]+|#\d+|quot|apos|lt|gt|amp);/g, (all, e) => {
      if (e === 'quot') return '"';
      if (e === 'apos') return "'";
      if (e === 'lt') return '<';
      if (e === 'gt') return '>';
      if (e === 'amp') return '&';
      const code = e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      try { return String.fromCodePoint(code); } catch (_) { return all; }
    });
  }

  function escapeXml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/\n/g, '\\n');
  }

  /** Parses text into { root, errors }. Never throws; recovers from broken input. */
  function parse(text) {
    const errors = [];
    const err = (start, end, code, data) => errors.push({ start, end: Math.max(end, start + 1), code, data });
    const doc = { tag: '#doc', attrs: [], children: [], parent: null, start: 0, end: text.length };
    let cur = doc;
    let i = 0;
    const n = text.length;

    const nameAt = (p) => {
      NAME.lastIndex = p;
      const m = NAME.exec(text);
      return m ? m[0] : '';
    };

    while (i < n) {
      if (text[i] !== '<') {
        const next = text.indexOf('<', i);
        const stop = next === -1 ? n : next;
        const chunk = text.slice(i, stop);
        if (chunk.trim()) {
          if (cur === doc) {
            const lead = chunk.length - chunk.trimStart().length;
            if (chunk.charCodeAt(0) !== 0xfeff || chunk.trim().length > 1) {
              err(i + lead, i + chunk.trimEnd().length, 'text-outside-root');
            }
          } else {
            cur.textParts = cur.textParts || [];
            cur.textParts.push({ start: i, end: stop });
          }
        }
        i = stop;
        continue;
      }
      if (text.startsWith('<!--', i)) {
        const e = text.indexOf('-->', i + 4);
        if (e === -1) { err(i, n, 'unclosed-comment'); i = n; } else i = e + 3;
        continue;
      }
      if (text.startsWith('<![CDATA[', i)) {
        const e = text.indexOf(']]>', i);
        const stop = e === -1 ? n : e + 3;
        if (e === -1) err(i, n, 'unclosed-cdata');
        cur.textParts = cur.textParts || [];
        cur.textParts.push({ start: i, end: stop, cdata: true });
        i = stop;
        continue;
      }
      if (text.startsWith('<?', i)) {
        const e = text.indexOf('?>', i);
        if (text.startsWith('<?xml', i) && i > 0 && text.slice(0, i).replace(/^\ufeff/, '') !== '') err(i, i + 5, 'xml-decl-not-first');
        if (e === -1) { err(i, n, 'unclosed-decl'); i = n; } else i = e + 2;
        continue;
      }
      if (text.startsWith('<!', i)) {
        const e = text.indexOf('>', i);
        i = e === -1 ? n : e + 1;
        continue;
      }
      if (text.startsWith('</', i)) {
        const name = nameAt(i + 2);
        const e = text.indexOf('>', i);
        const nextLt = text.indexOf('<', i + 2);
        const closed = e !== -1 && (nextLt === -1 || e < nextLt);
        const stop = closed ? e + 1 : i + 2 + name.length;
        if (!closed) err(i, stop, 'unclosed-tag', name);
        let match = cur;
        while (match !== doc && match.tag !== name) match = match.parent;
        if (match === doc) {
          err(i, stop, 'unexpected-close', name);
        } else {
          while (cur !== match) {
            err(cur.nameStart, cur.nameEnd, 'missing-close', cur.tag);
            cur.closeStart = cur.closeEnd = cur.end = i;
            cur.broken = true;
            cur = cur.parent;
          }
          cur.closeStart = i;
          cur.closeEnd = cur.end = stop;
          cur = cur.parent;
        }
        i = stop;
        continue;
      }

      // Opening tag
      const tag = nameAt(i + 1);
      if (!tag) { err(i, i + 1, 'stray-lt'); i++; continue; }
      const node = {
        tag, attrs: [], children: [], parent: cur, start: i, end: n,
        nameStart: i + 1, nameEnd: i + 1 + tag.length, openEnd: n,
        selfClosing: false, closeStart: -1, closeEnd: -1
      };
      let p = node.nameEnd;
      let terminated = false;
      const seen = new Set();
      while (p < n) {
        while (p < n && /\s/.test(text[p])) p++;
        if (p >= n) break;
        if (text[p] === '>') { p++; terminated = true; break; }
        if (text.startsWith('/>', p)) { p += 2; node.selfClosing = true; terminated = true; break; }
        if (text[p] === '<') break;
        const an = nameAt(p);
        if (!an) { err(p, p + 1, 'unexpected-char', text[p]); p++; continue; }
        const aStart = p;
        p += an.length;
        let q = p;
        while (q < n && /\s/.test(text[q])) q++;
        if (text[q] !== '=') {
          err(aStart, p, 'attr-no-value', an);
          node.attrs.push({ name: an, value: '', start: aStart, end: p, valueStart: p, valueEnd: p, broken: true });
          continue;
        }
        q++;
        while (q < n && /\s/.test(text[q])) q++;
        const quote = text[q];
        if (quote !== '"' && quote !== "'") {
          const m = /[^\s>\/]*/y;
          m.lastIndex = q;
          const raw = (m.exec(text) || [''])[0];
          err(aStart, Math.max(q, q + raw.length), 'attr-unquoted', an);
          p = q + raw.length;
          node.attrs.push({ name: an, value: raw, start: aStart, end: p, valueStart: q, valueEnd: p, broken: true });
          continue;
        }
        let endQ = text.indexOf(quote, q + 1);
        const lt = text.indexOf('<', q + 1);
        if (endQ === -1 || (lt !== -1 && lt < endQ)) {
          const nl = text.indexOf('\n', q);
          const stop = nl === -1 ? n : nl;
          err(q, stop, 'attr-unclosed', an);
          node.attrs.push({ name: an, value: unescapeXml(text.slice(q + 1, stop)), start: aStart, end: stop, valueStart: q + 1, valueEnd: stop, broken: true });
          p = stop;
          continue;
        }
        if (seen.has(an)) err(aStart, endQ + 1, 'attr-duplicate', an);
        seen.add(an);
        const raw = text.slice(q + 1, endQ);
        const badAmp = /&(?!(#x[0-9a-fA-F]+|#\d+|quot|apos|lt|gt|amp);)/.exec(raw);
        if (badAmp) err(q + 1 + badAmp.index, q + 2 + badAmp.index, 'bad-entity');
        node.attrs.push({ name: an, value: unescapeXml(raw), start: aStart, end: endQ + 1, valueStart: q + 1, valueEnd: endQ });
        p = endQ + 1;
        if (p < n && !/[\s\/>]/.test(text[p])) err(p, p + 1, 'attr-need-space');
      }
      if (!terminated) { err(node.start, node.nameEnd, 'unclosed-tag', tag); node.broken = true; }
      node.openEnd = p;
      if (cur === doc && doc.children.length > 0) err(node.start, node.nameEnd, 'multiple-roots', tag);
      cur.children.push(node);
      if (node.selfClosing) node.end = p;
      else cur = node;
      i = p;
    }
    while (cur !== doc) {
      err(cur.nameStart, cur.nameEnd, 'missing-close', cur.tag);
      cur.closeStart = cur.closeEnd = cur.end = n;
      cur.broken = true;
      cur = cur.parent;
    }
    return { doc, root: doc.children[0] || null, errors, text };
  }

  function walk(node, fn, depth = 0) {
    if (!node) return;
    fn(node, depth);
    for (const c of node.children) walk(c, fn, depth + 1);
  }

  function getAttr(node, name) {
    const a = node.attrs.find(x => x.name === name);
    return a ? a.value : undefined;
  }

  function attrsObject(node) {
    const o = {};
    for (const a of node.attrs) o[a.name] = a.value;
    return o;
  }

  function innerText(text, node) {
    return (node.textParts || []).map(p => {
      const s = text.slice(p.start, p.end);
      return p.cdata ? s.slice(9, -3) : unescapeXml(s);
    }).join('').trim();
  }

  /* Path = child indexes from the root, stable across re-parses of the same structure. */
  function pathOf(node) {
    const out = [];
    let cur = node;
    while (cur.parent && cur.parent.tag !== '#doc') {
      out.unshift(cur.parent.children.indexOf(cur));
      cur = cur.parent;
    }
    return out;
  }
  function nodeAt(rootNode, path) {
    let cur = rootNode;
    for (const i of path) {
      if (!cur) return null;
      cur = cur.children[i];
    }
    return cur || null;
  }
  function nodeAtOffset(rootNode, offset) {
    let best = null;
    walk(rootNode, nd => { if (offset >= nd.start && offset <= nd.end) best = nd; });
    return best;
  }

  function indentOf(text, pos) {
    const ls = text.lastIndexOf('\n', pos - 1) + 1;
    return (/^[ \t]*/.exec(text.slice(ls, pos)) || [''])[0];
  }

  /** Sets, adds or (value == null) removes one attribute. Returns the new text. */
  function setAttr(text, node, name, value) {
    const existing = node.attrs.find(a => a.name === name);
    if (value == null) {
      if (!existing) return text;
      let s = existing.start;
      while (s > 0 && /[ \t]/.test(text[s - 1])) s--;
      if (text[s - 1] === '\n') { s--; if (text[s - 1] === '\r') s--; }
      return text.slice(0, s) + text.slice(existing.end);
    }
    const esc = escapeXml(value);
    if (existing) {
      if (existing.broken) return text.slice(0, existing.start) + `${name}="${esc}"` + text.slice(existing.end);
      return text.slice(0, existing.valueStart) + esc + text.slice(existing.valueEnd);
    }
    const last = node.attrs[node.attrs.length - 1];
    const at = last ? last.end : node.nameEnd;
    const onOwnLine = last && text.lastIndexOf('\n', last.start) > node.start;
    let sep;
    if (onOwnLine) sep = '\n' + indentOf(text, last.start);
    else if (last) sep = ' ';
    else sep = '\n' + indentOf(text, node.start) + '    ';
    return text.slice(0, at) + `${sep}${name}="${esc}"` + text.slice(at);
  }

  function setAttrs(text, path, changes) {
    for (const [name, value] of Object.entries(changes)) {
      const node = nodeAt(parse(text).root, path);
      if (!node) return text;
      text = setAttr(text, node, name, value);
    }
    return text;
  }

  function setTag(text, node, tag) {
    if (node.closeStart > 0 && !node.selfClosing) {
      const cs = text.indexOf(node.tag, node.closeStart);
      text = text.slice(0, cs) + tag + text.slice(cs + node.tag.length);
    }
    return text.slice(0, node.nameStart) + tag + text.slice(node.nameEnd);
  }

  function reindent(block, indent) {
    const lines = block.replace(/\r\n/g, '\n').split('\n');
    let min = Infinity;
    lines.slice(1).forEach(l => { if (l.trim()) min = Math.min(min, /^[ \t]*/.exec(l)[0].length); });
    if (!isFinite(min)) min = 0;
    // Without a closing tag of its own line, the least indented lines are attributes, one step inside the element.
    if (!/^\s*(<\/|\/?>)/.test(lines[lines.length - 1])) min = Math.max(0, min - 4);
    return lines.map((l, i) => (i === 0 ? indent + l.trimStart() : (l.trim() ? indent + l.slice(min) : ''))).join('\n');
  }

  /** Inserts an XML block as child #index of parent. */
  function insertChild(text, parent, index, block) {
    const base = indentOf(text, parent.start);
    const childIndent = parent.children.length ? indentOf(text, parent.children[0].start) : base + '    ';
    const body = reindent(block.trim(), childIndent);
    if (parent.selfClosing) {
      const slash = text.lastIndexOf('/>', parent.openEnd);
      let s = slash;
      while (s > 0 && /[ \t]/.test(text[s - 1])) s--;
      return text.slice(0, s) + '>\n\n' + body + '\n\n' + base + `</${parent.tag}>` + text.slice(parent.openEnd);
    }
    if (index >= parent.children.length) {
      const prev = parent.children[parent.children.length - 1];
      const at = prev ? prev.end : parent.openEnd;
      const tail = text.slice(at, parent.closeStart);
      const lead = prev && !/\n/.test(text.slice(parent.openEnd, prev.start)) ? '\n' : '\n\n';
      const needsBreak = !/\n/.test(tail);
      return text.slice(0, at) + lead + body + (needsBreak ? '\n' + base : '') + text.slice(at);
    }
    const next = parent.children[index];
    const lineStart = text.lastIndexOf('\n', next.start - 1) + 1;
    const own = /^[ \t]*$/.test(text.slice(lineStart, next.start));
    const at = own ? lineStart : next.start;
    return text.slice(0, at) + (own ? '' : '\n') + body + '\n\n' + (own ? '' : childIndent) + text.slice(at);
  }

  function removeNode(text, node) {
    let s = node.start;
    while (s > 0 && /[ \t]/.test(text[s - 1])) s--;
    let e = node.end;
    while (e < text.length && /[ \t]/.test(text[e])) e++;
    if ((s === 0 || text[s - 1] === '\n') && (e >= text.length || text[e] === '\n' || text[e] === '\r')) {
      if (text[e] === '\r') e++;
      if (text[e] === '\n') e++;
      // Collapse the blank line that separated the removed element.
      const before = text.slice(0, s);
      const m = /^[ \t]*\r?\n/.exec(text.slice(e));
      if (m && /\n[ \t]*\r?\n$/.test(before)) e += m[0].length;
    }
    return text.slice(0, s) + text.slice(e);
  }

  /** Moves the node at `from` so it becomes child #index of the node at `toParent`. Returns { text, path }. */
  function moveNode(text, from, toParent, index) {
    if (toParent.length >= from.length && from.every((v, i) => toParent[i] === v)) return null;
    const src = nodeAt(parse(text).root, from);
    if (!src || !src.parent || src.parent.tag === '#doc') return null;
    const block = text.slice(src.start, src.end);
    const fromParent = from.slice(0, -1);
    const fromIdx = from[from.length - 1];
    let destPath = toParent.slice();
    let destIndex = index;
    if (fromParent.length === toParent.length && fromParent.every((v, i) => toParent[i] === v) && fromIdx < index) destIndex--;
    // Removing the source shifts later siblings on the way to the destination.
    if (toParent.length > fromParent.length && fromParent.every((v, i) => toParent[i] === v) && toParent[fromParent.length] > fromIdx) {
      destPath[fromParent.length]--;
    }
    const removed = removeNode(text, src);
    const dest = nodeAt(parse(removed).root, destPath);
    if (!dest) return null;
    return { text: insertChild(removed, dest, destIndex, block), path: [...destPath, Math.min(destIndex, dest.children.length)] };
  }

  /** Pretty printer in Android Studio style (one attribute per line). Returns the input when it has errors. */
  function format(text) {
    const parsed = parse(text);
    if (parsed.errors.length || !parsed.root) return text;
    const pre = text.slice(0, parsed.root.start);
    const post = text.slice(parsed.root.end).trim();
    const singleLine = /^(string|color|dimen|item|integer|bool|action|category|data|style)$/;
    const out = [];
    const between = (from, to, pad) => {
      const re = /<!--[\s\S]*?-->/g;
      const chunk = text.slice(from, to);
      let m;
      while ((m = re.exec(chunk))) out.push(pad + m[0]);
    };
    const rank = (n) => {
      if (n.startsWith('xmlns')) return 0;
      if (n === 'android:id' || n === 'name' || n === 'android:name') return 1;
      if (n === 'style') return 2;
      if (n === 'android:layout_width') return 3;
      if (n === 'android:layout_height') return 4;
      if (n.startsWith('android:layout_')) return 5;
      return n.startsWith('android:') ? 6 : 7;
    };
    const emit = (nd, depth) => {
      const pad = '    '.repeat(depth);
      const attrs = nd.attrs.map((a, i) => ({ a, i })).sort((x, y) => rank(x.a.name) - rank(y.a.name) || x.i - y.i).map(x => x.a);
      const raw = attrs.map(a => text.slice(a.start, a.end).replace(/\s*=\s*/, '='));
      const inline = singleLine.test(nd.tag) && raw.join(' ').length < 90 || raw.length <= 1;
      let open = pad + '<' + nd.tag;
      // The first xmlns stays on the line of the tag, as in Android Studio.
      if (raw.length) open += inline ? ' ' + raw.join(' ') : (raw[0].startsWith('xmlns') ? ' ' + raw.shift() + '\n' : '\n') + raw.map(r => pad + '    ' + r).join('\n');
      if (nd.selfClosing) { out.push(open + ' />'); return; }
      if (!nd.children.length) {
        const inner = text.slice(nd.openEnd, nd.closeStart);
        const only = inner.trim() ? inner : '';
        if (!only) { out.push(open + (nd.attrs.length ? ' />' : `></${nd.tag}>`)); return; }
        out.push(open + '>' + (only.includes('\n') ? only : only.trim()) + `</${nd.tag}>`);
        return;
      }
      if (nd.textParts) { out.push(pad + text.slice(nd.start, nd.end)); return; } // mixed content, e.g. <b> in strings
      out.push(open + '>');
      let pos = nd.openEnd;
      const roomy = !singleLine.test(nd.children[0].tag);
      nd.children.forEach((c) => {
        if (roomy) out.push('');
        between(pos, c.start, pad + '    ');
        emit(c, depth + 1);
        pos = c.end;
      });
      between(pos, nd.closeStart, pad + '    ');
      if (roomy) out.push('');
      out.push(pad + `</${nd.tag}>`);
    };
    emit(parsed.root, 0);
    return (pre.trim() ? pre.trim() + '\n' : '') + out.join('\n') + (post ? '\n' + post : '') + '\n';
  }

  /** Plain { tag, attrs, children } tree without positions, `<include>` expanded through loader(name). */
  function toPlain(node, loader, depth = 0) {
    if (node.tag === 'include' && loader && depth < 8) {
      const ref = getAttr(node, 'layout') || '';
      const inc = loader(ref.replace(/^@layout\//, ''));
      if (inc) {
        const plain = toPlain(inc, loader, depth + 1);
        for (const a of node.attrs) if (a.name.startsWith('android:')) plain.attrs[a.name] = a.value;
        return plain;
      }
    }
    const children = [];
    for (const c of node.children) {
      if (c.tag === 'requestFocus' || c.tag === 'tag') continue;
      const p = toPlain(c, loader, depth);
      if (p.tag === 'merge') children.push(...p.children);
      else children.push(p);
    }
    return { tag: node.tag, attrs: attrsObject(node), children };
  }

  return {
    parse, walk, getAttr, attrsObject, innerText, pathOf, nodeAt, nodeAtOffset,
    setAttr, setAttrs, setTag, insertChild, removeNode, moveNode, format, toPlain,
    escapeXml, unescapeXml, indentOf
  };
});
