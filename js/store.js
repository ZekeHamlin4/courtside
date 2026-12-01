/* Courtside: shared state, persistence and small DOM helpers. */
(function () {
  const CS = (window.CS = {});
  const KEY = 'courtside-v1';

  CS.uid = () => Math.random().toString(36).slice(2, 10);

  const empty = () => ({
    version: 1,
    teamName: 'My Team',
    roster: [],
    plays: [],
    rotations: [],
    practices: [],
    events: [],
  });
  CS.empty = empty;

  let memoryCopy = null; // used when localStorage is blocked
  CS.storageOk = true;

  CS.load = () => {
    try {
      const raw = localStorage.getItem(KEY);
      return raw ? Object.assign(empty(), JSON.parse(raw)) : empty();
    } catch (e) {
      CS.storageOk = false;
      return memoryCopy || empty();
    }
  };

  CS.save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(CS.state));
    } catch (e) {
      CS.storageOk = false;
      memoryCopy = CS.state;
    }
  };

  CS.replaceState = (obj) => {
    CS.state = Object.assign(empty(), obj);
    CS.save();
  };

  CS.state = CS.load();

  CS.find = (list, id) => CS.state[list].find((x) => x.id === id);
  CS.remove = (list, id) => {
    CS.state[list] = CS.state[list].filter((x) => x.id !== id);
    CS.save();
  };

  /* ---------- DOM helpers ---------- */
  const PROPS = new Set(['value', 'checked', 'disabled', 'selected', 'textContent']);
  CS.h = (tag, attrs, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (PROPS.has(k)) el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    append(el, kids);
    return el;
  };
  const SVGNS = 'http://www.w3.org/2000/svg';
  CS.s = (tag, attrs, ...kids) => {
    const el = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v);
    }
    append(el, kids);
    return el;
  };
  function append(el, kids) {
    for (const k of kids.flat(Infinity)) {
      if (k == null || k === false) continue;
      el.append(k instanceof Node ? k : document.createTextNode(String(k)));
    }
  }

  CS.toast = (msg) => {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(CS._toastT);
    CS._toastT = setTimeout(() => t.classList.remove('show'), 2400);
  };

  CS.modal = (title, ...content) => {
    const close = () => wrap.remove();
    const wrap = CS.h(
      'div',
      { class: 'modal-wrap', onclick: (e) => e.target === wrap && close() },
      CS.h('div', { class: 'modal' },
        CS.h('div', { class: 'modal-head' }, CS.h('h3', {}, title),
          CS.h('button', { class: 'btn ghost', onclick: close, 'aria-label': 'Close' }, '✕')),
        CS.h('div', { class: 'modal-body' }, ...content))
    );
    document.body.append(wrap);
    return close;
  };

  CS.confirm = (msg) => window.confirm(msg);

  /* friendly empty state with a little hoop illustration */
  CS.emptyState = (title, text, action) => {
    const s = CS.s;
    const art = s('svg', { viewBox: '0 0 120 90', class: 'empty-art', 'aria-hidden': 'true' },
      s('rect', { x: 30, y: 8, width: 60, height: 38, rx: 3, fill: 'none', stroke: 'currentColor', 'stroke-width': 3 }),
      s('rect', { x: 48, y: 24, width: 24, height: 16, fill: 'none', stroke: 'currentColor', 'stroke-width': 2 }),
      s('ellipse', { cx: 60, cy: 46, rx: 13, ry: 3.5, fill: 'none', stroke: '#3399ff', 'stroke-width': 3 }),
      s('path', { d: 'M48 47 L53 62 M72 47 L67 62 M55 48 L58 62 M65 48 L62 62 M52 56 H68', stroke: 'currentColor', 'stroke-width': 1.5, fill: 'none', opacity: 0.6 }),
      s('g', { class: 'empty-ball' },
        s('circle', { cx: 92, cy: 70, r: 13, fill: '#ff6b1a' }),
        s('path', { d: 'M79 70 H105 M92 57 V83 M83 61 Q89 70 83 79 M101 61 Q95 70 101 79', stroke: '#5a2a08', 'stroke-width': 1.6, fill: 'none' })));
    return CS.h('div', { class: 'empty-state' }, art, CS.h('h3', {}, title), text && CS.h('p', {}, text), action || null);
  };

  /* ---------- share-link encoding ---------- */
  CS.encode = (obj) => {
    const bytes = new TextEncoder().encode(JSON.stringify(obj));
    let bin = '';
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  CS.decode = (str) => {
    const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/'));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  };

  CS.copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      CS.toast('Copied to clipboard');
    } catch (e) {
      CS.toast('Select the text and copy it');
    }
  };

  /* ---------- time formatting ---------- */
  CS.fmtClock = (ms) => {
    const neg = ms < 0;
    const t = Math.round(Math.abs(ms) / 1000);
    const m = Math.floor(t / 60);
    const s = t % 60;
    return (neg ? '-' : '') + m + ':' + String(s).padStart(2, '0');
  };
  CS.fmtMin = (min) => {
    const r = Math.round(min * 10) / 10;
    return (Number.isInteger(r) ? r : r.toFixed(1)) + ' min';
  };
  CS.addMinutes = (hhmm, mins) => {
    if (!hhmm) return '';
    const [hh, mm] = hhmm.split(':').map(Number);
    const total = (hh * 60 + mm + Math.round(mins) + 24 * 60) % (24 * 60);
    return CS.fmtTime(String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0'));
  };
  CS.fmtTime = (hhmm) => {
    if (!hhmm) return '';
    const [hh, mm] = hhmm.split(':').map(Number);
    const ap = hh >= 12 ? 'pm' : 'am';
    return ((hh + 11) % 12) + 1 + ':' + String(mm).padStart(2, '0') + ap;
  };
  CS.fmtDate = (iso) => {
    if (!iso) return '';
    const d = new Date(iso + 'T12:00:00');
    if (isNaN(d)) return '';
    return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  };
  CS.today = () => {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };

  CS.playerName = (id) => {
    const p = CS.state.roster.find((r) => r.id === id);
    return p ? p.name : '(removed)';
  };
  CS.playerLabel = (p) => (p.number !== '' && p.number != null ? '#' + p.number + ' ' : '') + p.name;
})();
