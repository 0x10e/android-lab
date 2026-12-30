/*
 * Link to VS Code when the studio runs inside the extension (see vscode-extension/lib/studioPanels.js).
 *
 * mode "full":   the whole studio in an editor tab.
 * mode "design": only the designer of one layout file. The text belongs to the VS Code document.
 * mode "phone":  only the virtual phone.
 * mode "data":   only the databases of the app on the virtual phone.
 * mode "libs":   only the libraries of the project.
 */
(function () {
  'use strict';
  const q = new URLSearchParams(location.search);
  const mode = q.get('embed');
  if (!mode || window.parent === window) { window.StudioBridge = null; return; }
  const waiting = new Map();
  const handlers = {};
  let next = 1;
  const post = (type, data = {}) => window.parent.postMessage({ type, ...data }, '*');
  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || !e.data) return;
    const m = e.data;
    if (m.type === 'reply') { const done = waiting.get(m.id); waiting.delete(m.id); if (done) done(m.result); return; }
    if (handlers[m.type]) handlers[m.type](m);
  });
  // Keys that the studio does not use belong to VS Code (Ctrl+Shift+P, Ctrl+Tab and so on).
  window.addEventListener('keydown', (e) => {
    if (!e.ctrlKey && !e.altKey && !e.metaKey && !/^F\d+$/.test(e.key)) return;
    setTimeout(() => { if (!e.defaultPrevented) post('key', { event: { key: e.key, code: e.code, keyCode: e.keyCode, ctrlKey: e.ctrlKey, altKey: e.altKey, shiftKey: e.shiftKey, metaKey: e.metaKey, repeat: e.repeat } }); });
  });
  window.StudioBridge = {
    mode, path: q.get('path') || '', solo: mode !== 'full', post,
    on: (type, fn) => { handlers[type] = fn; },
    /** Sends a message and resolves with the answer of the extension. */
    ask: (type, data) => new Promise((resolve) => { const id = next++; waiting.set(id, resolve); post(type, { id, ...data }); })
  };
})();
