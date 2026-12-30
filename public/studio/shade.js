/*
 * Notifications on the virtual phone: icons in the status bar, the banner over the app
 * and the shade that opens from the top.
 */
(function () {
  'use strict';
  const { Renderer } = window.StudioRender;
  const { icon, el, esc } = window.StudioUI;
  const { prefs, L } = window.StudioCore;
  const BANNER_MS = 6000;
  const two = (n) => String(n).padStart(2, '0');

  class Shade {
    constructor(phone) {
      this.phone = phone;
      this.list = [];
      this.seen = 0; // the highest alert number that was shown
      this.wide = new Map(); // key -> opened up by hand?
      this.status = phone.$('.dev-status');
      this.icons = el('<span class="ph-icons"></span>');
      phone.$('.ph-clock').after(this.icons);
      this.banner = el('<div class="ph-banner" role="status" hidden></div>');
      this.box = el('<div class="ph-shade" hidden></div>');
      phone.dev.append(this.banner, this.box);
      this.status.title = L('Bildirimler', 'Notifications');
      this.status.addEventListener('click', () => { if (this.pulled) this.pulled = false; else this.toggle(); });
      this.status.addEventListener('pointerdown', (e) => this.follow(e, null, (dx, dy) => { if (dy > 30) { this.pulled = true; this.toggle(true); setTimeout(() => { this.pulled = false; }); } }));
      for (const host of [this.banner, this.box]) {
        host.addEventListener('click', (e) => this.click(e));
        host.addEventListener('pointerdown', (e) => this.grab(e, host));
        host.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('.ph-reply input')) this.reply(e.target); });
      }
      setInterval(() => { for (const t of phone.dev.querySelectorAll('[data-since]')) t.textContent = this.since(Number(t.dataset.since)); }, 1000);
    }

    since(when) {
      const s = Math.max(0, Math.floor((Date.now() - when) / 1000));
      return (s >= 3600 ? Math.floor(s / 3600) + ':' : '') + two(Math.floor(s / 60) % 60) + ':' + two(s % 60);
    }
    age(when) {
      const m = Math.round((Date.now() - when) / 60000);
      if (m < 0) return m > -60 ? L(`${-m} dk sonra`, `in ${-m}m`) : L(`${Math.round(-m / 60)} sa sonra`, `in ${Math.round(-m / 60)}h`);
      return m < 1 ? L('şimdi', 'now') : m < 60 ? L(`${m} dk`, `${m}m`) : m < 1440 ? L(`${Math.floor(m / 60)} sa`, `${Math.floor(m / 60)}h`) : L(`${Math.floor(m / 1440)} gün`, `${Math.floor(m / 1440)}d`);
    }

    /** A new screen of the app; null when there is no app any more. */
    update(screen) {
      const list = (screen && screen.notifications) || [];
      if (!screen) { this.seen = 0; this.wide.clear(); this.hide(); this.toggle(false); }
      const text = JSON.stringify(list);
      if (text === this.text) return;
      this.text = text;
      this.list = list;
      const loud = list.filter(n => (n.alert || 0) > this.seen).sort((a, b) => b.alert - a.alert)[0];
      for (const n of list) this.seen = Math.max(this.seen, n.alert || 0);
      this.drawIcons();
      if (!this.box.hidden) this.draw();
      else if (loud) this.show(loud.key);
      else if (this.up) { if (list.some(n => n.key === this.up)) this.show(this.up, true); else this.hide(); }
    }

    glyph(ref, own) {
      const r = new Renderer({ res: this.phone.ws.res, dark: prefs.phone.dark, L });
      return r.glyph(ref, own) || '<i class="ph-dot"></i>';
    }
    picture(ref, cls) {
      const slot = `<span class="${cls}" data-pic="${esc(ref)}"></span>`;
      return ref.startsWith('@bitmap/') ? slot : `<span class="${cls}">${this.glyph(ref, true)}</span>`;
    }
    /** Pictures that are still on their way from the server. */
    fill(host) {
      for (const s of host.querySelectorAll('[data-pic]')) Promise.resolve(this.phone.bitmap(s.dataset.pic)).then(url => { if (url) s.replaceChildren(Object.assign(new Image(), { src: url, alt: '' })); });
    }
    small(n) { return n.icon.startsWith('@bitmap/') ? this.picture(n.icon, 'ph-nic') : `<span class="ph-nic">${this.glyph(n.icon)}</span>`; }

    drawIcons() {
      this.icons.innerHTML = this.list.slice(0, 4).map(n => this.small(n)).join('') + (this.list.length > 4 ? '<i class="ph-dot"></i>' : '');
      this.fill(this.icons);
    }

    card(n, open, inBanner) {
      const app = this.phone.ws.project ? this.phone.ws.project.name : '';
      const body = open && n.lines ? n.lines.map(l => `<span>${esc(l)}</span>`).join('') : esc((open && n.big) || n.text || '');
      const more = Boolean(n.big || n.lines || n.picture || (n.actions || []).length);
      const time = n.chronometer ? `<time data-since="${n.when}">${this.since(n.when)}</time>` : n.when ? `<time>${this.age(n.when)}</time>` : '';
      const bar = !n.max && !n.endless ? '' : n.endless ? '<div class="ph-prog ph-endless"><i></i></div>' : `<div class="ph-prog"><i style="width:${Math.max(0, Math.min(100, 100 * n.progress / n.max))}%"></i></div>`;
      return `<article class="ph-note${n.opens ? ' ph-opens' : ''}${n.quiet ? ' ph-quiet' : ''}" data-key="${esc(n.key)}"${n.fixed ? ' data-fixed' : ''} style="--note:${esc(n.color || '#5f6368')}">
        <header>${this.small(n)}<b>${esc(app)}</b>${n.sub ? `<span>${esc(n.sub)}</span>` : ''}${time}${n.number ? `<em>${n.number}</em>` : ''}<span class="ph-gap"></span>
          ${more && !inBanner ? `<button type="button" data-n="wide" aria-expanded="${open}" aria-label="${open ? L('Daralt', 'Collapse') : L('Genişlet', 'Expand')}">${icon(open ? 'up' : 'down', 13)}</button>` : ''}${n.fixed ? '' : `<button type="button" data-n="dismiss" aria-label="${L('Bildirimi kapat', 'Dismiss')}">${icon('close', 13)}</button>`}</header>
        <div class="ph-nbody"><div>${n.title || (open && n.bigTitle) ? `<h4>${esc((open && n.bigTitle) || n.title)}</h4>` : ''}${body ? `<p class="${open ? '' : 'ph-one'}">${body}</p>` : ''}</div>${n.large ? this.picture(n.large, 'ph-large') : ''}</div>
        ${bar}${open && n.picture ? this.picture(n.picture, 'ph-pic') : ''}
        ${open && (n.actions || []).length ? `<footer>${n.actions.slice(0, 3).map((a, i) => `<button type="button" data-n="action" data-i="${i}"${a.reply === undefined ? '' : ` data-reply="${esc(a.reply)}"`}>${esc(a.title)}</button>`).join('')}</footer>` : ''}</article>`;
    }

    /* ---------- the banner over the app ---------- */
    show(key, again) {
      const n = this.list.find(x => x.key === key);
      if (!n || again && this.banner.querySelector('.ph-reply')) return;
      this.up = key;
      this.banner.innerHTML = this.card(n, true, true);
      this.banner.hidden = false;
      this.banner.classList.toggle('ph-again', Boolean(again));
      this.fill(this.banner);
      if (!again) this.wait();
    }
    wait() {
      clearTimeout(this.timer);
      this.timer = setTimeout(() => { if (this.banner.matches(':hover') || this.banner.contains(document.activeElement)) this.wait(); else this.hide(); }, BANNER_MS);
    }
    hide() { clearTimeout(this.timer); this.up = null; this.banner.hidden = true; this.banner.replaceChildren(); }

    /* ---------- the shade ---------- */
    toggle(open = this.box.hidden) {
      if (open === !this.box.hidden) return;
      this.box.hidden = !open;
      if (open) { this.hide(); this.draw(); }
    }
    draw() {
      const typing = this.box.querySelector('.ph-reply input');
      const kept = typing && { key: typing.closest('.ph-note').dataset.key, i: typing.dataset.i, value: typing.value };
      const top = this.box.firstElementChild ? this.box.firstElementChild.scrollTop : 0;
      const list = [...this.list.filter(n => !n.quiet), ...this.list.filter(n => n.quiet)];
      this.box.innerHTML = `<div class="ph-list"><div class="ph-now"><b>${esc(this.phone.$('.ph-clock').textContent)}</b> ${esc(new Date().toLocaleDateString(L('tr-TR', 'en-GB'), { weekday: 'long', day: 'numeric', month: 'long' }))}</div>${list.map((n, i) => this.card(n, this.wide.has(n.key) ? this.wide.get(n.key) : i === 0)).join('')}${list.length ? (list.some(n => !n.fixed) ? `<button type="button" class="ph-clear" data-n="clear">${L('Tümünü temizle', 'Clear all')}</button>` : '') : `<p class="ph-none">${L('Bildirim yok', 'No notifications')}</p>`}</div>`;
      this.box.firstElementChild.scrollTop = top;
      this.fill(this.box);
      if (!kept) return;
      const b = [...this.box.querySelectorAll('[data-reply]')].find(x => x.closest('.ph-note').dataset.key === kept.key && x.dataset.i === kept.i);
      if (b) this.ask(b).value = kept.value;
    }

    send(ev) { this.phone.send({ type: 'notification', ...ev }); }
    click(e) {
      if (this.moved) { this.moved = false; return; }
      const b = e.target.closest('[data-n]');
      const note = e.target.closest('.ph-note');
      const key = note && note.dataset.key;
      const does = b && b.dataset.n;
      if (does === 'clear') { this.send({ op: 'clear' }); this.toggle(false); }
      else if (does === 'wide') { this.wide.set(key, b.getAttribute('aria-expanded') !== 'true'); this.draw(); }
      else if (does === 'dismiss') this.dismiss(key);
      else if (does === 'action' && b.dataset.reply !== undefined) this.ask(b);
      else if (does === 'action') { this.send({ key, op: 'action', index: Number(b.dataset.i) }); this.hide(); }
      else if (does === 'send') this.reply(b.previousElementSibling);
      else if (e.target.closest('.ph-reply')) { /* the field itself */ }
      else if (note) { if (note.classList.contains('ph-opens')) { this.send({ key, op: 'open' }); this.hide(); this.toggle(false); } }
      else if (e.currentTarget === this.box) this.toggle(false);
    }
    dismiss(key) { this.send({ key, op: 'dismiss' }); if (this.up === key) this.hide(); }
    ask(button) {
      const f = el(`<div class="ph-reply"><input type="text" data-i="${button.dataset.i}" placeholder="${esc(button.dataset.reply || button.textContent)}" aria-label="${esc(button.dataset.reply || button.textContent)}"><button type="button" data-n="send">${L('Gönder', 'Send')}</button></div>`);
      button.closest('footer').replaceWith(f);
      f.firstElementChild.focus();
      return f.firstElementChild;
    }
    reply(input) {
      if (!input.value.trim()) return;
      const text = input.value;
      const { key } = input.closest('.ph-note').dataset;
      input.closest('.ph-reply').remove();
      this.send({ key, op: 'action', index: Number(input.dataset.i), text });
      if (this.up === key) this.wait();
    }

    /* ---------- swiping ---------- */
    follow(e, move, end) {
      if (e.button) return;
      const k = this.phone.dev.getBoundingClientRect().width / this.phone.dev.offsetWidth || 1;
      const at = (x) => [(x.clientX - e.clientX) / k, (x.clientY - e.clientY) / k];
      const on = (x) => { if (x.pointerId === e.pointerId && move) move(...at(x)); };
      const off = (x) => {
        if (x.pointerId !== e.pointerId) return;
        window.removeEventListener('pointermove', on);
        window.removeEventListener('pointerup', off);
        window.removeEventListener('pointercancel', off);
        end(...(x.type === 'pointerup' ? at(x) : [0, 0]));
      };
      window.addEventListener('pointermove', on);
      window.addEventListener('pointerup', off);
      window.addEventListener('pointercancel', off);
    }
    /** Sideways removes a notification, upwards closes the banner or the shade. */
    grab(e, host) {
      const note = e.target.closest('.ph-note');
      this.moved = false;
      if (e.target.closest('input')) return;
      this.follow(e, (dx, dy) => {
        if (Math.max(Math.abs(dx), Math.abs(dy)) > 8) this.moved = true;
        if (note && Math.abs(dx) > Math.abs(dy)) note.style.transform = `translateX(${note.hasAttribute('data-fixed') ? dx / 6 : dx}px)`;
      }, (dx, dy) => {
        if (note) note.style.transform = '';
        setTimeout(() => { this.moved = false; });
        if (note && Math.abs(dx) > 90 && Math.abs(dx) > Math.abs(dy) && !note.hasAttribute('data-fixed')) { note.remove(); this.dismiss(note.dataset.key); }
        else if (dy < -40 && Math.abs(dy) > Math.abs(dx)) { if (host === this.banner) this.hide(); else if (!note || host.firstElementChild.scrollHeight <= host.firstElementChild.clientHeight) this.toggle(false); }
      });
    }
  }
  window.StudioShade = Shade;
})();
