/* Tokenizers and highlighters shared by the lesson editor and Project Studio. */
(function () {
  'use strict';

  const KEYWORDS = new Set(('abstract assert boolean break byte case catch char class const continue default do double else enum extends false final finally float for goto if implements import instanceof int interface long native new null package private protected public return short static strictfp super switch synchronized this throw throws transient true try void volatile while').split(' '));
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  const JAVA_RE = new RegExp([
    '\\/\\/[^\\n]*',
    '\\/\\*[\\s\\S]*?(?:\\*\\/|$)',
    '"""[\\s\\S]*?(?:"""|$)',
    '"(?:\\\\.|[^"\\\\\\n])*"?',
    "'(?:\\\\.|[^'\\\\\\n])*'?",
    '@(?:interface\\b|[A-Za-z_][\\w.]*)',
    '0[xX][0-9a-fA-F_]+[lL]?',
    '0[bB][01_]+[lL]?',
    '(?:\\d[\\d_]*\\.?[\\d_]*|\\.\\d[\\d_]*)(?:[eE][+-]?\\d+)?[fFdDlL]?',
    '[A-Za-z_$\\u00c0-\\u024f][\\w$\\u00c0-\\u024f]*',
    '[{}()\\[\\];,.]',
    '[-+*/%=<>!&|^~?:]+'
  ].join('|'), 'g');

  /** Returns [{ start, end, cls }] covering every significant token. cls: kw type fn const str num ann cmt op punc id */
  function tokenizeJava(code) {
    const out = [];
    let m;
    JAVA_RE.lastIndex = 0;
    while ((m = JAVA_RE.exec(code)) !== null) {
      const t = m[0];
      const c = t[0];
      let cls = 'id';
      if (t.startsWith('//') || t.startsWith('/*')) cls = 'cmt';
      else if (c === '"' || c === "'") cls = 'str';
      else if (c === '@') cls = t === '@interface' ? 'kw' : 'ann';
      else if (/[0-9]/.test(c) || (c === '.' && t.length > 1)) cls = 'num';
      else if (/[A-Za-z_$\u00c0-\u024f]/.test(c)) {
        if (KEYWORDS.has(t)) cls = 'kw';
        else {
          let p = JAVA_RE.lastIndex;
          while (p < code.length && (code[p] === ' ' || code[p] === '\t')) p++;
          const next = code[p];
          if (t === 'var' && /[A-Za-z_$]/.test(next || '')) cls = 'kw';
          else if (next === '(' && !/^[A-Z]/.test(t)) cls = 'fn';
          else if (/^[A-Z][A-Z0-9_]+$/.test(t)) cls = 'const';
          else if (/^[A-Z]/.test(t)) cls = 'type';
        }
      } else if (/[{}()\[\];,.]/.test(c)) cls = 'punc';
      else cls = 'op';
      out.push({ start: m.index, end: JAVA_RE.lastIndex, cls });
    }
    return out;
  }

  /** XML tokenizer that keeps colouring correctly while a tag or a quote is still open. */
  function tokenizeXml(xml) {
    const out = [];
    const push = (start, end, cls) => { if (end > start) out.push({ start, end, cls }); };
    const n = xml.length;
    let i = 0;
    while (i < n) {
      if (xml[i] !== '<') { const j = xml.indexOf('<', i); i = j === -1 ? n : j; continue; }
      if (xml.startsWith('<!--', i)) { const j = xml.indexOf('-->', i); const e = j === -1 ? n : j + 3; push(i, e, 'cmt'); i = e; continue; }
      if (xml.startsWith('<![CDATA[', i)) { const j = xml.indexOf(']]>', i); const e = j === -1 ? n : j + 3; push(i, e, 'str'); i = e; continue; }
      const lead = /<[\/?!]?[A-Za-z_][\w.\-:]*|<[\/?!]?/y;
      lead.lastIndex = i;
      const head = lead.exec(xml)[0];
      push(i, i + head.length, 'tag');
      i += head.length;
      while (i < n) {
        const c = xml[i];
        if (/\s/.test(c)) { i++; continue; }
        if (c === '<') break;
        if (c === '>') { push(i, i + 1, 'tag'); i++; break; }
        if (xml.startsWith('/>', i) || xml.startsWith('?>', i)) { push(i, i + 2, 'tag'); i += 2; break; }
        if (c === '"' || c === "'") {
          let j = i + 1;
          while (j < n && xml[j] !== c && xml[j] !== '<' && xml[j] !== '\n') j++;
          const e = xml[j] === c ? j + 1 : j;
          const inner = xml.slice(i + 1, e);
          push(i, e, /^[@?][\w+:.]+\//.test(inner) ? 'ref' : 'str');
          i = e;
          continue;
        }
        const a = /[\w.\-]+/y;
        a.lastIndex = i;
        const m = a.exec(xml);
        if (m) {
          const e = i + m[0].length;
          push(i, e, xml[e] === ':' ? 'ns' : 'attr');
          i = e;
        } else i++;
      }
    }
    return out;
  }

  const GENERIC_RE = /\/\/[^\n]*|#[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|"(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|\b(?:true|false|null|def|val|var|fun|class|import|package|if|else|for|while|return|new|plugins|android|dependencies|implementation|apply)\b|\b\d[\d_.]*\b/g;
  function tokenizeGeneric(text) {
    const out = [];
    for (const m of text.matchAll(GENERIC_RE)) {
      const c = m[0][0];
      const cls = c === '/' || c === '#' ? 'cmt' : c === '"' || c === "'" ? 'str' : /\d/.test(c) ? 'num' : 'kw';
      out.push({ start: m.index, end: m.index + m[0].length, cls });
    }
    return out;
  }

  function tokenize(text, lang) {
    if (lang === 'java') return tokenizeJava(text);
    if (lang === 'xml') return tokenizeXml(text);
    if (lang === 'text') return [];
    return tokenizeGeneric(text);
  }

  const SILENT = new Set(['id', 'punc']);
  function toHtml(text, tokens) {
    let out = '';
    let last = 0;
    for (const t of tokens) {
      if (SILENT.has(t.cls)) continue;
      if (t.start > last) out += esc(text.slice(last, t.start));
      out += `<span class="tok-${t.cls}">${esc(text.slice(t.start, t.end))}</span>`;
      last = t.end;
    }
    return out + esc(text.slice(last));
  }

  const langOf = (path) => {
    if (/\.java$/i.test(path)) return 'java';
    if (/\.(xml|html|svg)$/i.test(path)) return 'xml';
    if (/\.(txt|md|csv|gitignore)$/i.test(path)) return 'text';
    return 'generic';
  };

  window.StudioSyntax = {
    KEYWORDS, tokenize, tokenizeJava, tokenizeXml, toHtml, langOf, esc,
    highlight: (text, lang) => toHtml(text, tokenize(text, lang))
  };
})();
