// home.lordbismark.me: private developer homepage.
// Notes, to-dos, links and settings are saved in Supabase through /api/data. Every change is
// written to this browser first and sent in order, so nothing is lost if the connection drops.

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const h = (tag, props = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid);
  return el;
};
const LS = {
  get(k, d = null) { try { const v = localStorage.getItem('hp:' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('hp:' + k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem('hp:' + k); } catch {} },
};
const uuid = () => crypto.randomUUID();
const nowIso = () => new Date().toISOString();
const isTyping = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
const debounce = (fn, ms) => { let t; const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; d.now = () => clearTimeout(t); return d; };
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

function ago(iso) {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (!Number.isFinite(s)) return '';
  if (s < 45) return 'just now';
  const m = Math.round(s / 60); if (m < 60) return `${m} min ago`;
  const hr = Math.round(m / 60); if (hr < 24) return plural(hr, 'hour') + ' ago';
  const d = Math.round(hr / 24); if (d < 30) return plural(d, 'day') + ' ago';
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}
function download(name, text, type = 'text/markdown') {
  const url = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied'); }
  catch { toast('Copy did not work in this browser'); }
}

/* ---------------- Toast and confirm ---------------- */
let toastTimer;
function toast(msg, action) {
  const t = $('#toast');
  t.replaceChildren(h('span', { text: msg }));
  if (action) t.append(h('button', { type: 'button', text: action.label, onclick: () => { t.hidden = true; action.run(); } }));
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, action ? 6000 : 2600);
}
function confirmBox({ title, text, yes = 'Yes' }) {
  const d = $('#dlg-confirm');
  $('#confirm-h').textContent = title;
  $('#confirm-text').textContent = text;
  $('#confirm-yes').textContent = yes;
  d.returnValue = '';
  d.showModal();
  return new Promise((resolve) => d.addEventListener('close', () => resolve(d.returnValue === 'yes'), { once: true }));
}

/* ---------------- Data: cache, outbox, server ---------------- */
const TYPES = ['notes', 'todos', 'links'];
const state = Object.assign({ notes: [], todos: [], links: [], settings: {} }, LS.get('cache', {}));
let outbox = LS.get('outbox', []);
let mode = 'loading'; // cloud | local | signedout | loading
let lastLoad = 0;

const persist = debounce(() => LS.set('cache', { notes: state.notes, todos: state.todos, links: state.links, settings: state.settings }), 150);
const saveOutbox = () => LS.set('outbox', outbox);

function setSync(s, title) {
  const el = $('#sync');
  const words = { cloud: 'Saved', saving: 'Saving…', local: 'On this device only', signedout: 'Signed out: reload', loading: 'Loading' };
  el.dataset.state = s === 'signedout' ? 'local' : s;
  el.textContent = words[s] || s;
  if (title) el.title = title;
}
function syncIdle() {
  if (mode === 'cloud') setSync(outbox.length ? 'saving' : 'cloud', 'Saved to your database');
  else if (mode === 'signedout') setSync('signedout', 'Your sign-in ended. Reload to sign in again; changes made meanwhile are kept on this device.');
  else if (mode === 'local') setSync('local', 'Not connected to the database right now. Changes are kept on this device and will be sent when it is back.');
}

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
async function api(method, body, path = '/api/data') {
  let res;
  try {
    res = await fetch(path, {
      method, credentials: 'same-origin', redirect: 'manual', cache: 'no-store',
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch { throw new HttpError(0, 'No connection'); }
  if (res.type === 'opaqueredirect' || res.status === 401) throw new HttpError(401, 'Signed out');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new HttpError(res.status, data.error || `Error ${res.status}`);
  return data;
}

function applyOp(op) {
  const b = op.body;
  if (op.method === 'PUT') { state.settings[b.key] = b.value; return; }
  const list = state[b.type];
  if (!list) return;
  if (op.method === 'POST') {
    for (const item of b.items) {
      const i = list.findIndex((x) => x.id === item.id);
      if (i >= 0) list[i] = { ...list[i], ...item }; else list.push({ ...item });
    }
  } else if (op.method === 'PATCH') {
    const it = list.find((x) => x.id === b.id);
    if (it) Object.assign(it, b.patch);
  } else if (op.method === 'DELETE') {
    state[b.type] = list.filter((x) => x.id !== b.id);
  }
}

let flushing = null;
let retryTimer;
function queue(op) {
  // Join quick edits to the same item into one request.
  const last = outbox[outbox.length - 1];
  const inFlight = flushing && outbox.length === 1;
  if (op.method === 'PATCH' && last && !inFlight && last.method === 'PATCH' && last.body.type === op.body.type && last.body.id === op.body.id) {
    Object.assign(last.body.patch, op.body.patch);
  } else if (op.method === 'POST' && last && !inFlight && last.method === 'POST' && last.body.type === op.body.type && last.body.items.length < 100) {
    last.body.items.push(...op.body.items); // many new rows go in one request
  } else if (op.method === 'PUT' && last && !inFlight && last.method === 'PUT' && last.body.key === op.body.key) {
    last.body.value = op.body.value;
  } else {
    outbox.push(op);
  }
  saveOutbox();
  flush();
}
function flush() {
  if (flushing) return flushing;
  if (mode === 'signedout') return Promise.resolve();
  flushing = (async () => {
    await null; // let `flushing` be set before the loop can finish
    let sent = 0;
    while (outbox.length) {
      if (mode === 'cloud') setSync('saving');
      const op = outbox[0];
      try {
        await api(op.method, op.body);
        outbox.shift(); saveOutbox(); sent += 1;
      } catch (e) {
        if (e.status === 401) { mode = 'signedout'; break; }
        if (e.status >= 400 && e.status < 500 && ![408, 425, 429].includes(e.status)) {
          outbox.shift(); saveOutbox(); // the server will never take this one
          toast(`Not saved: ${e.message}`);
          continue;
        }
        if (mode === 'cloud') mode = 'local';
        clearTimeout(retryTimer);
        retryTimer = setTimeout(flush, 15000);
        break;
      }
    }
    syncIdle();
    return sent;
  })().then((sent) => {
    flushing = null;
    if (outbox.length && mode === 'cloud') flush(); // more came in at the very end
    // The server is back after being away: fetch fresh data once everything is sent.
    else if (mode === 'local' && sent && !outbox.length) loadFromServer().then(renderAll);
  });
  return flushing;
}

const db = {
  add(type, item) {
    const row = { id: uuid(), created_at: nowIso(), updated_at: nowIso(), ...item };
    state[type].push(row);
    persist(); queue({ method: 'POST', body: { type, items: [row] } });
    return row;
  },
  put(type, row) { // put back a deleted row (undo)
    state[type].push(row);
    persist(); queue({ method: 'POST', body: { type, items: [row] } });
  },
  update(type, id, patch) {
    const it = state[type].find((x) => x.id === id);
    if (!it) return;
    Object.assign(it, patch, { updated_at: nowIso() });
    persist(); queue({ method: 'PATCH', body: { type, id, patch } });
  },
  remove(type, id) {
    const it = state[type].find((x) => x.id === id);
    state[type] = state[type].filter((x) => x.id !== id);
    persist(); queue({ method: 'DELETE', body: { type, id } });
    return it;
  },
  setting(key, value) {
    state.settings[key] = value;
    persist(); queue({ method: 'PUT', body: { type: 'settings', key, value } });
  },
};

async function loadFromServer() {
  flushAllNotes(); // typed text joins the outbox, so it is laid over what the server sends
  try {
    const data = await api('GET');
    for (const t of TYPES) state[t] = Array.isArray(data[t]) ? data[t] : [];
    state.settings = data.settings || {};
    outbox.forEach(applyOp); // changes still on their way
    mode = 'cloud';
    lastLoad = Date.now();
    persist.now();
    LS.set('cache', { notes: state.notes, todos: state.todos, links: state.links, settings: state.settings });
  } catch (e) {
    mode = e.status === 401 ? 'signedout' : 'local';
    if (e.status === 503) setSync('local', 'The database settings are missing on the server. Changes stay on this device until they are added.');
  }
  syncIdle();
  flush();
}

/* ---------------- Header: greeting, clock, theme ---------------- */
function tickClock() {
  const d = new Date();
  const h24 = LS.get('clock24', false);
  let hr = d.getHours();
  const mm = String(d.getMinutes()).padStart(2, '0');
  let hm;
  if (h24) hm = `${String(hr).padStart(2, '0')}:${mm}`;
  else { const ap = hr < 12 ? 'AM' : 'PM'; hr = hr % 12 || 12; hm = `${hr}:${mm} ${ap}`; }
  $('#clock-hm').textContent = hm;
  $('#clock-s').textContent = String(d.getSeconds()).padStart(2, '0');
  const part = d.getHours() < 5 ? 'Working late' : d.getHours() < 12 ? 'Good morning' : d.getHours() < 17 ? 'Good afternoon' : 'Good evening';
  $('#greet').textContent = `${part}, Bismark`;
  $('#today-date').textContent = d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
$('.clock').addEventListener('click', () => { LS.set('clock24', !LS.get('clock24', false)); tickClock(); });
$('.clock').title = 'Click to switch 12 or 24 hour';

function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('hp:theme', t); } catch {} // theme.js reads this raw value
  $('meta[name="theme-color"]').content = t === 'light' ? '#f6f7f9' : '#0d1117';
}
const toggleTheme = () => setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light');
$('#theme-btn').addEventListener('click', toggleTheme);

/* ---------------- Log out ---------------- */
$('#logout-btn').addEventListener('click', async () => {
  const pending = outbox.length;
  const ok = await confirmBox({
    title: 'Log out?',
    text: 'You will be signed out of home.lordbismark.me in this browser. To come back you will need to sign in with your email again.'
      + (pending ? ` ${plural(pending, 'change')} still saving; they will be sent first.` : ''),
    yes: 'Log out',
  });
  if (!ok) return;
  if (outbox.length) await Promise.race([flush(), new Promise((r) => setTimeout(r, 4000))]);
  LS.del('cache'); // keep nothing private on a shared browser
  location.href = '/cdn-cgi/access/logout';
});

/* ---------------- Search ---------------- */
const ENGINES = [
  { group: 'Popular' },
  { id: 'google', name: 'Google', bang: 'g', url: 'https://www.google.com/search?q=' },
  { id: 'ddg', name: 'DuckDuckGo', bang: 'd', url: 'https://duckduckgo.com/?q=' },
  { id: 'bing', name: 'Bing', bang: 'b', url: 'https://www.bing.com/search?q=' },
  { id: 'brave', name: 'Brave Search', bang: 'br', url: 'https://search.brave.com/search?q=' },
  { id: 'perplexity', name: 'Perplexity', bang: 'p', url: 'https://www.perplexity.ai/search?q=' },
  { id: 'ecosia', name: 'Ecosia', bang: 'e', url: 'https://www.ecosia.org/search?q=' },
  { group: 'Private and open source' },
  { id: 'startpage', name: 'Startpage', bang: 'sp', url: 'https://www.startpage.com/sp/search?query=' },
  { id: 'searxng', name: 'SearXNG (searx.be)', bang: 'sx', url: 'https://searx.be/search?q=' },
  { id: 'metager', name: 'MetaGer', bang: 'mg', url: 'https://metager.org/meta/meta.ger3?eingabe=' },
  { id: 'qwant', name: 'Qwant', bang: 'q', url: 'https://www.qwant.com/?q=' },
  { id: 'mojeek', name: 'Mojeek', bang: 'mj', url: 'https://www.mojeek.com/search?q=' },
];
const BANGS = [
  ...ENGINES.filter((e) => e.id),
  { name: 'GitHub', bang: 'gh', url: 'https://github.com/search?type=repositories&q=' },
  { name: 'GitHub code', bang: 'ghc', url: 'https://github.com/search?type=code&q=' },
  { name: 'Arch Wiki', bang: 'aw', url: 'https://wiki.archlinux.org/index.php?search=' },
  { name: 'AUR packages', bang: 'aur', url: 'https://aur.archlinux.org/packages?K=' },
  { name: 'MDN', bang: 'mdn', url: 'https://developer.mozilla.org/en-US/search?q=' },
  { name: 'npm', bang: 'npm', url: 'https://www.npmjs.com/search?q=' },
  { name: 'Stack Overflow', bang: 'so', url: 'https://stackoverflow.com/search?q=' },
  { name: 'CVE search (NVD)', bang: 'cve', url: 'https://nvd.nist.gov/vuln/search/results?form_type=Basic&results_type=overview&query=' },
  { name: 'YouTube', bang: 'yt', url: 'https://www.youtube.com/results?search_query=' },
  { name: 'Wikipedia', bang: 'w', url: 'https://en.wikipedia.org/w/index.php?search=' },
  { name: 'Google Maps', bang: 'm', url: 'https://www.google.com/maps/search/' },
  { name: 'Google Translate', bang: 'tr', url: 'https://translate.google.com/?sl=auto&tl=en&text=' },
  { name: 'Claude', bang: 'c', url: 'https://claude.ai/new?q=' },
];
const engineById = (id) => ENGINES.find((e) => e.id === id) || ENGINES[1];
let engine = engineById(LS.get('engine') || 'google');

function setEngine(e, save = true) {
  engine = e;
  $('#engine-name').textContent = e.name;
  $('#search-input').placeholder = `Search ${e.name} or type an address`;
  if (save) { LS.set('engine', e.id); db.setting('engine', e.id); }
}
function renderEngineMenu() {
  const ul = $('#engine-menu');
  ul.replaceChildren(...ENGINES.map((e) => e.group
    ? h('li', { class: 'grp', role: 'presentation', text: e.group })
    : h('li', { role: 'option', class: e.id === engine.id ? 'on' : '', 'aria-selected': 'false', 'data-id': e.id, tabindex: '-1' },
      h('span', { text: e.name }), h('span', { class: 'key', text: '!' + e.bang }))));
}
function openEngines(open) {
  const ul = $('#engine-menu');
  if (open) { renderEngineMenu(); closeSuggest(); }
  ul.hidden = !open;
  $('#engine-btn').setAttribute('aria-expanded', String(open));
  if (open) { const cur = $(`li[data-id="${engine.id}"]`, ul); cur?.setAttribute('aria-selected', 'true'); cur?.focus(); }
}
$('#engine-btn').addEventListener('click', () => openEngines($('#engine-menu').hidden));
$('#engine-menu').addEventListener('click', (ev) => {
  const li = ev.target.closest('li[data-id]');
  if (!li) return;
  setEngine(engineById(li.dataset.id));
  openEngines(false);
  $('#search-input').focus();
});
$('#engine-menu').addEventListener('keydown', (ev) => {
  const opts = $$('li[data-id]', ev.currentTarget);
  const i = opts.indexOf(document.activeElement);
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
    ev.preventDefault();
    const n = opts[(i + (ev.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length];
    opts.forEach((o) => o.setAttribute('aria-selected', String(o === n)));
    n.focus();
  } else if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); document.activeElement.click(); }
  else if (ev.key === 'Escape') { openEngines(false); $('#engine-btn').focus(); }
});

function asUrl(q) {
  if (/\s/.test(q)) return null;
  if (/^https?:\/\/\S+$/i.test(q)) return q;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?(\/\S*)?$/i.test(q)) return 'http://' + q;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(:\d+)?([/?#]\S*)?$/i.test(q)) return 'https://' + q;
  return null;
}
/** Works out where a search goes: a typed address, a !shortcut, or the chosen engine. */
function resolve(q) {
  q = q.trim();
  if (!q) return null;
  const url = asUrl(q);
  if (url) return { url, label: `Open ${q}` };
  const m = q.match(/(?:^|\s)!([a-z]+)(?=\s|$)/i);
  if (m) {
    const b = BANGS.find((x) => x.bang === m[1].toLowerCase());
    if (b) {
      const rest = q.replace(m[0], ' ').trim();
      if (!rest) return { url: new URL(b.url).origin, label: `Open ${b.name}` };
      return { url: b.url + encodeURIComponent(rest), label: `${b.name}: ${rest}`, query: rest };
    }
  }
  return { url: engine.url + encodeURIComponent(q), label: `${engine.name}: ${q}`, query: q };
}
function remember(q) {
  if (!q) return;
  const list = LS.get('recent', []).filter((x) => x !== q);
  list.unshift(q);
  LS.set('recent', list.slice(0, 25));
}
function go(target, newTab) {
  if (!target) return;
  if (target.query) remember(target.query);
  if (newTab) window.open(target.url, '_blank', 'noopener');
  else location.href = target.url;
}

let suggestions = [];
let active = 0;
function closeSuggest() { $('#suggest').hidden = true; $('#search-input').setAttribute('aria-expanded', 'false'); suggestions = []; }
function buildSuggestions(q) {
  const out = [];
  const t = q.trim();
  const lower = t.toLowerCase();
  if (!t) {
    const recent = LS.get('recent', []).slice(0, 6);
    if (recent.length) {
      out.push({ group: 'Recent searches' });
      recent.forEach((r) => out.push({ kind: 'Search', text: r, run: (nt) => go(resolve(r), nt) }));
      out.push({ kind: '', text: 'Clear recent searches', run: () => { LS.set('recent', []); closeSuggest(); toast('Recent searches cleared'); } });
    }
    return out;
  }
  const bangOnly = t.match(/^!([a-z]*)$/i);
  if (bangOnly) {
    out.push({ group: 'Shortcuts' });
    const k = bangOnly[1].toLowerCase();
    const score = (b) => (b.bang === k ? 0 : b.bang.startsWith(k) ? 1 : b.name.toLowerCase().startsWith(k) ? 2 : 3);
    BANGS.filter((b) => b.bang.startsWith(k) || b.name.toLowerCase().includes(k))
      .sort((a, b) => score(a) - score(b))
      .slice(0, 10)
      .forEach((b) => out.push({ kind: '!' + b.bang, text: b.name, run: () => { const inp = $('#search-input'); inp.value = `!${b.bang} `; inp.focus(); onSearchInput(); } }));
    return out;
  }
  const main = resolve(t);
  out.push({ kind: asUrl(t) ? 'Open' : 'Search', text: main.label, run: (nt) => go(main, nt) });
  const links = state.links.filter((l) => l.title.toLowerCase().includes(lower) || l.url.toLowerCase().includes(lower)).slice(0, 5);
  if (links.length) {
    out.push({ group: 'Your links' });
    links.forEach((l) => out.push({ kind: 'Link', text: `${l.title}  ·  ${hostOf(l.url)}`, run: (nt) => { countClick(l); if (nt) window.open(l.url, '_blank', 'noopener'); else location.href = l.url; } }));
  }
  const notes = state.notes.filter((n) => !n.archived && ((n.title || '').toLowerCase().includes(lower) || (n.body || '').toLowerCase().includes(lower))).slice(0, 4);
  if (notes.length) {
    out.push({ group: 'Your notes' });
    notes.forEach((n) => out.push({ kind: 'Note', text: n.title || firstLine(n.body) || 'Untitled', run: () => { openNote(n.id); $('#notes').scrollIntoView(); } }));
  }
  const recent = LS.get('recent', []).filter((r) => r !== t && r.toLowerCase().startsWith(lower)).slice(0, 3);
  if (recent.length) {
    out.push({ group: 'Recent searches' });
    recent.forEach((r) => out.push({ kind: 'Search', text: r, run: (nt) => go(resolve(r), nt) }));
  }
  return out;
}
function renderSuggest() {
  const ul = $('#suggest');
  if (!suggestions.length) { closeSuggest(); return; }
  let idx = -1;
  ul.replaceChildren(...suggestions.map((s) => {
    if (s.group) return h('li', { class: 'grp', role: 'presentation', text: s.group });
    idx += 1;
    const my = idx;
    return h('li', { role: 'option', id: `sg-${my}`, 'aria-selected': String(my === active), onmousedown: (e) => e.preventDefault(), onclick: (e) => { pick(my, e.ctrlKey || e.metaKey); } },
      h('span', { class: 'kind', text: s.kind }), h('span', { class: 'txt', text: s.text }));
  }));
  ul.hidden = false;
  $('#search-input').setAttribute('aria-expanded', 'true');
  $('#search-input').setAttribute('aria-activedescendant', `sg-${active}`);
}
const choices = () => suggestions.filter((s) => !s.group);
function pick(i, newTab) { const c = choices()[i]; if (c) { if (!/Clear/.test(c.text)) closeSuggest(); c.run(newTab); } }
function onSearchInput() {
  suggestions = buildSuggestions($('#search-input').value);
  active = 0;
  renderSuggest();
}
const searchInput = $('#search-input');
searchInput.addEventListener('input', onSearchInput);
searchInput.addEventListener('focus', () => { openEngines(false); onSearchInput(); });
searchInput.addEventListener('blur', () => setTimeout(closeSuggest, 120));
searchInput.addEventListener('keydown', (ev) => {
  const n = choices().length;
  if (ev.key === 'ArrowDown' && n) { ev.preventDefault(); active = (active + 1) % n; renderSuggest(); }
  else if (ev.key === 'ArrowUp' && n) { ev.preventDefault(); active = (active - 1 + n) % n; renderSuggest(); }
  else if (ev.key === 'Enter') {
    ev.preventDefault();
    const newTab = ev.ctrlKey || ev.metaKey;
    if (!$('#suggest').hidden && n) pick(active, newTab);
    else go(resolve(searchInput.value), newTab);
  } else if (ev.key === 'Escape') { if (!$('#suggest').hidden) closeSuggest(); else searchInput.blur(); }
});
$('#search-form').addEventListener('submit', (ev) => { ev.preventDefault(); go(resolve(searchInput.value), false); });

/* ---------------- Links ---------------- */
const DEFAULT_LINKS = [
  ['Daily', 'Gmail', 'https://mail.google.com/'],
  ['Daily', 'Calendar', 'https://calendar.google.com/'],
  ['Daily', 'Drive', 'https://drive.google.com/'],
  ['Daily', 'WhatsApp Web', 'https://web.whatsapp.com/'],
  ['Daily', 'Blacksky', 'https://blacksky.community/'],
  ['Daily', 'YouTube', 'https://www.youtube.com/'],
  ['Daily', 'Claude', 'https://claude.ai/'],
  ['Build', 'GitHub', 'https://github.com/'],
  ['Build', 'Vercel', 'https://vercel.com/dashboard'],
  ['Build', 'Supabase', 'https://supabase.com/dashboard/projects'],
  ['Build', 'Cloudflare', 'https://dash.cloudflare.com/'],
  ['Build', 'Render', 'https://dashboard.render.com/'],
  ['Build', 'Netlify', 'https://app.netlify.com/'],
  ['Build', 'Resend', 'https://resend.com/emails'],
  ['Learn', 'TryHackMe', 'https://tryhackme.com/'],
  ['Learn', 'KNUST', 'https://www.knust.edu.gh/'],
  ['Learn', 'freeCodeCamp', 'https://www.freecodecamp.org/learn'],
  ['Other', 'Notion', 'https://www.notion.so/'],
  ['Other', 'Blogger', 'https://www.blogger.com/'],
  ['Other', 'Linear', 'https://linear.app/'],
];
function seedLinks() {
  if (state.settings.seeded_links || state.links.length) return;
  DEFAULT_LINKS.forEach(([group_name, title, url], i) => db.add('links', { group_name, title, url, sort: i * 10, clicks: 0 }));
  db.setting('seeded_links', true);
}
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
function initials(t) {
  const words = t.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '·';
  if (words.length > 1) return (words[0][0] + words[1][0]).toUpperCase();
  return words[0][0].toUpperCase() + (words[0][1] || '').toLowerCase();
}
function hue(s) { let x = 0; for (const c of s) x = (x * 31 + c.codePointAt(0)) >>> 0; return x % 360; }
const sortLinks = (a, b) => (a.sort ?? 0) - (b.sort ?? 0) || String(a.created_at).localeCompare(String(b.created_at));
let editingLinks = false;

function countClick(l) { db.update('links', l.id, { clicks: (l.clicks || 0) + 1 }); }
function linkTile(l, groupList) {
  const mark = h('span', { class: 'tile__mark', 'data-c': '', text: initials(l.title) });
  mark.style.background = `hsl(${hue(hostOf(l.url))} 55% 38%)`;
  const a = h('a', { class: 'tile', href: l.url, target: '_blank', rel: 'noopener', title: `${l.title} · ${hostOf(l.url)}` }, mark, h('span', { text: l.title }));
  a.addEventListener('click', () => { if (!editingLinks) countClick(l); });
  a.addEventListener('auxclick', (e) => { if (e.button === 1 && !editingLinks) countClick(l); });
  if (editingLinks && groupList) {
    a.append(h('button', { class: 'tile__edit', type: 'button', text: 'Edit', onclick: (e) => { e.preventDefault(); openLinkDialog(l); } }));
    const i = groupList.indexOf(l);
    a.append(h('span', { class: 'tile__move' },
      i > 0 ? h('button', { type: 'button', title: 'Move left', 'aria-label': `Move ${l.title} left`, text: '‹', onclick: (e) => { e.preventDefault(); moveLink(groupList, i, -1); } }) : null,
      i < groupList.length - 1 ? h('button', { type: 'button', title: 'Move right', 'aria-label': `Move ${l.title} right`, text: '›', onclick: (e) => { e.preventDefault(); moveLink(groupList, i, 1); } }) : null));
  }
  return a;
}
function moveLink(list, i, dir) {
  const arr = list.slice();
  [arr[i], arr[i + dir]] = [arr[i + dir], arr[i]];
  arr.forEach((l, n) => { if (l.sort !== n * 10) db.update('links', l.id, { sort: n * 10 }); });
  renderLinks();
}
function groupsOf() {
  const map = new Map();
  for (const l of state.links.slice().sort(sortLinks)) {
    const g = l.group_name || 'Daily';
    if (!map.has(g)) map.set(g, []);
    map.get(g).push(l);
  }
  const order = state.settings.link_groups || ['Daily', 'Build', 'Learn', 'Other'];
  return [...map.entries()].sort((a, b) => {
    const ia = order.indexOf(a[0]), ib = order.indexOf(b[0]);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a[0].localeCompare(b[0]);
  });
}
function renderLinks() {
  const most = state.links.filter((l) => l.clicks > 0).sort((a, b) => b.clicks - a.clicks).slice(0, 6);
  $('#most-used').hidden = most.length < 3 || editingLinks;
  $('#most-tiles').replaceChildren(...most.map((l) => linkTile(l)));
  const groups = groupsOf();
  $('#link-groups').replaceChildren(...(groups.length ? groups.map(([g, list]) => h('div', { class: 'group' },
    h('h3', { class: 'sub', text: g }),
    h('div', { class: 'tiles' }, list.map((l) => linkTile(l, list))))) : [h('p', { class: 'muted', text: 'No links yet. Add one with "Add link".' })]));
  $('#group-list').replaceChildren(...groups.map(([g]) => h('option', { value: g })));
}
$('#links-edit').addEventListener('click', (e) => {
  editingLinks = !editingLinks;
  e.currentTarget.setAttribute('aria-pressed', String(editingLinks));
  e.currentTarget.textContent = editingLinks ? 'Done' : 'Edit';
  renderLinks();
});

let editingLink = null;
function openLinkDialog(l) {
  editingLink = l || null;
  $('#link-h').textContent = l ? 'Edit link' : 'Add link';
  $('#link-title').value = l ? l.title : '';
  $('#link-url').value = l ? l.url : '';
  $('#link-group').value = l ? l.group_name : (groupsOf()[0]?.[0] || 'Daily');
  $('#link-delete').hidden = !l;
  $('#link-err').hidden = true;
  $('#dlg-link').returnValue = '';
  $('#dlg-link').showModal();
}
$('#link-add').addEventListener('click', () => openLinkDialog(null));
$('#link-form').addEventListener('submit', async (ev) => {
  const action = ev.submitter?.value;
  if (action === 'cancel') return;
  if (action === 'delete') {
    ev.preventDefault();
    const l = editingLink;
    $('#dlg-link').close();
    if (await confirmBox({ title: 'Delete this link?', text: `"${l.title}" will be removed from your links.`, yes: 'Delete' })) {
      const gone = db.remove('links', l.id);
      renderLinks();
      toast('Link deleted', { label: 'Undo', run: () => { db.put('links', gone); renderLinks(); } });
    }
    return;
  }
  const title = $('#link-title').value.trim();
  const url = asUrl($('#link-url').value.trim());
  const group_name = $('#link-group').value.trim() || 'Daily';
  if (!title || !url) {
    ev.preventDefault();
    const err = $('#link-err');
    err.textContent = !title ? 'Give the link a name.' : 'That address does not look right. Try something like github.com or https://github.com.';
    err.hidden = false;
    return;
  }
  if (editingLink) db.update('links', editingLink.id, { title, url, group_name });
  else {
    const inGroup = state.links.filter((l) => l.group_name === group_name);
    db.add('links', { title, url, group_name, sort: (Math.max(-10, ...inGroup.map((l) => l.sort || 0)) + 10), clicks: 0 });
  }
  renderLinks();
});
$('#links-export').addEventListener('click', () => {
  const data = { exported: nowIso(), links: state.links.slice().sort(sortLinks).map(({ title, url, group_name }) => ({ title, url, group: group_name })) };
  download(`links-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), 'application/json');
});
$('#links-import').addEventListener('click', () => $('#links-file').click());
$('#links-file').addEventListener('change', async (ev) => {
  const file = ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const list = Array.isArray(parsed) ? parsed : parsed.links;
    if (!Array.isArray(list)) throw new Error();
    const have = new Set(state.links.map((l) => l.url));
    let added = 0;
    for (const item of list) {
      const title = String(item.title || item.name || item.label || '').trim().slice(0, 80);
      const url = asUrl(String(item.url || '').trim());
      if (!title || !url || have.has(url)) continue;
      have.add(url);
      db.add('links', { title, url, group_name: String(item.group || item.group_name || 'Imported').slice(0, 40), sort: 1000 + added * 10, clicks: 0 });
      added += 1;
    }
    renderLinks();
    toast(added ? `Imported ${plural(added, 'link')}` : 'Nothing new to import');
  } catch { toast('That file is not a links export'); }
});

/* ---------------- Notebook ---------------- */
let noteFilter = 'all';
let noteTag = '';
let currentNote = LS.get('note');
let createdThisSession = new Set();
const firstLine = (s) => String(s || '').split('\n').find((x) => x.trim())?.replace(/^#+\s*/, '').trim() || '';
function snippet(n) {
  const lines = String(n.body || '').split('\n').map((x) => x.replace(/^[#>*\-\s]+/, '').trim()).filter(Boolean);
  return (n.title ? lines[0] : lines[1] || '')?.slice(0, 70) || '';
}
const noteTitle = (n) => n.title || firstLine(n.body) || 'Untitled';
const sortNotes = (a, b) => (b.pinned - a.pinned) || String(b.updated_at).localeCompare(String(a.updated_at));

function visibleNotes() {
  const q = $('#note-search').value.trim().toLowerCase();
  return state.notes.filter((n) => {
    if (noteFilter === 'trash' ? !n.archived : n.archived) return false;
    if (noteFilter === 'pinned' && !n.pinned) return false;
    if (noteTag && !(n.tags || []).includes(noteTag)) return false;
    if (q && !(`${n.title}\n${n.body}\n${(n.tags || []).join(' ')}`.toLowerCase().includes(q))) return false;
    return true;
  }).sort(sortNotes);
}
function renderNoteList() {
  const list = visibleNotes();
  $('#note-list').replaceChildren(...(list.length ? list.map((n) => h('li', {},
    h('button', { type: 'button', 'aria-current': String(n.id === currentNote), onclick: () => openNote(n.id) },
      h('strong', {}, n.pinned ? h('span', { class: 'pin', text: 'Pinned · ' }) : null, noteTitle(n)),
      h('span', { text: [ago(n.updated_at), snippet(n)].filter(Boolean).join(' · ') })))) : [h('li', { class: 'muted small', text: noteFilter === 'trash' ? 'Trash is empty.' : 'No notes here yet.' })]));
  const tags = [...new Set(state.notes.filter((n) => !n.archived).flatMap((n) => n.tags || []))].sort();
  $('#note-tags').replaceChildren(...tags.map((t) => h('button', { type: 'button', class: 'chip' + (t === noteTag ? ' is-on' : ''), text: '#' + t, onclick: () => { noteTag = noteTag === t ? '' : t; renderNoteList(); } })));
}
const sendNote = new Map();
function saveNoteSoon(id, patch) {
  const it = state.notes.find((n) => n.id === id);
  if (!it) return;
  Object.assign(it, patch, { updated_at: nowIso() });
  persist();
  if (!sendNote.has(id)) sendNote.set(id, { patch: {}, timer: 0 });
  const s = sendNote.get(id);
  Object.assign(s.patch, patch);
  clearTimeout(s.timer);
  $('#note-meta').textContent = 'Typing…';
  s.timer = setTimeout(() => flushNote(id), 700);
}
function flushNote(id) {
  const s = sendNote.get(id);
  if (!s || !Object.keys(s.patch).length) return;
  clearTimeout(s.timer);
  queue({ method: 'PATCH', body: { type: 'notes', id, patch: s.patch } });
  sendNote.delete(id);
  noteMeta();
  renderNoteList();
}
function flushAllNotes() { [...sendNote.keys()].forEach(flushNote); }
function noteMeta() {
  const n = state.notes.find((x) => x.id === currentNote);
  if (!n) return;
  const words = (n.body.match(/\S+/g) || []).length;
  $('#note-meta').textContent = `${plural(words, 'word')} · edited ${ago(n.updated_at)}`;
}
function dropIfEmpty(id) {
  const n = state.notes.find((x) => x.id === id);
  if (n && createdThisSession.has(id) && !n.title.trim() && !n.body.trim()) { sendNote.delete(id); db.remove('notes', id); }
}
function openNote(id) {
  if (currentNote && currentNote !== id) { flushNote(currentNote); dropIfEmpty(currentNote); }
  const n = state.notes.find((x) => x.id === id);
  currentNote = n ? id : null;
  LS.set('note', currentNote);
  $('#note-editor').hidden = !n;
  $('#note-empty').hidden = Boolean(n);
  if (n) {
    if (n.archived && noteFilter !== 'trash') { noteFilter = 'trash'; syncFilterChips(); }
    $('#note-title').value = n.title;
    $('#note-body').value = n.body;
    $('#note-tags-input').value = (n.tags || []).join(', ');
    $('#note-pin').textContent = n.pinned ? 'Unpin' : 'Pin';
    $('#note-trash').hidden = n.archived;
    $('#note-restore').hidden = !n.archived;
    $('#note-destroy').hidden = !n.archived;
    [$('#note-title'), $('#note-body'), $('#note-tags-input')].forEach((el) => { el.readOnly = n.archived; });
    showNoteView(LS.get('noteView', 'write'));
    noteMeta();
  }
  renderNoteList();
}
function showNoteView(v) {
  const preview = v === 'preview';
  $('#note-write').classList.toggle('is-on', !preview);
  $('#note-preview').classList.toggle('is-on', preview);
  $('#note-body').hidden = preview;
  $('#note-view').hidden = !preview;
  if (preview) { const n = state.notes.find((x) => x.id === currentNote); $('#note-view').innerHTML = n && n.body.trim() ? markdown(n.body) : '<p class="muted">Nothing written yet.</p>'; }
  LS.set('noteView', v);
}
function syncFilterChips() { $$('.nb__filters .chip').forEach((c) => c.classList.toggle('is-on', c.dataset.filter === noteFilter)); }
function newNote() {
  noteFilter = 'all'; noteTag = ''; $('#note-search').value = ''; syncFilterChips();
  const n = db.add('notes', { title: '', body: '', tags: [], pinned: false, archived: false });
  createdThisSession.add(n.id);
  openNote(n.id);
  $('#notes').scrollIntoView({ block: 'start' });
  $('#note-title').focus();
}
$('#note-new').addEventListener('click', newNote);
$('#note-title').addEventListener('input', (e) => saveNoteSoon(currentNote, { title: e.target.value }));
$('#note-body').addEventListener('input', (e) => saveNoteSoon(currentNote, { body: e.target.value }));
$('#note-body').addEventListener('keydown', (e) => {
  if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); document.execCommand('insertText', false, '  '); }
});
$('#note-title').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#note-body').focus(); } });
$('#note-tags-input').addEventListener('change', (e) => {
  const tags = [...new Set(e.target.value.split(',').map((t) => t.trim().replace(/^#/, '').toLowerCase()).filter(Boolean))].slice(0, 12);
  e.target.value = tags.join(', ');
  saveNoteSoon(currentNote, { tags });
  flushNote(currentNote);
});
[$('#note-title'), $('#note-body')].forEach((el) => el.addEventListener('blur', () => flushNote(currentNote)));
$('#note-write').addEventListener('click', () => showNoteView('write'));
$('#note-preview').addEventListener('click', () => { flushNote(currentNote); showNoteView('preview'); });
$('#note-pin').addEventListener('click', () => {
  const n = state.notes.find((x) => x.id === currentNote); if (!n) return;
  flushNote(n.id); db.update('notes', n.id, { pinned: !n.pinned }); openNote(n.id);
});
$('#note-trash').addEventListener('click', () => {
  const id = currentNote; if (!id) return;
  flushNote(id);
  db.update('notes', id, { archived: true, pinned: false });
  currentNote = null; openNote(null);
  toast('Moved to Trash', { label: 'Undo', run: () => { db.update('notes', id, { archived: false }); noteFilter = 'all'; syncFilterChips(); openNote(id); } });
});
$('#note-restore').addEventListener('click', () => {
  const id = currentNote; db.update('notes', id, { archived: false });
  noteFilter = 'all'; syncFilterChips(); openNote(id); toast('Note restored');
});
$('#note-destroy').addEventListener('click', async () => {
  const n = state.notes.find((x) => x.id === currentNote); if (!n) return;
  if (!(await confirmBox({ title: 'Delete forever?', text: `"${noteTitle(n)}" will be deleted for good. This cannot be undone.`, yes: 'Delete forever' }))) return;
  db.remove('notes', n.id); currentNote = null; openNote(null); toast('Note deleted');
});
$('#note-copy').addEventListener('click', () => { const n = state.notes.find((x) => x.id === currentNote); if (n) copy(n.title ? `# ${n.title}\n\n${n.body}` : n.body); });
const safeName = (s) => (s || 'note').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'note';
const noteMd = (n) => `# ${noteTitle(n)}\n\n${(n.tags || []).length ? `Tags: ${n.tags.map((t) => '#' + t).join(' ')}\n\n` : ''}${n.body}\n`;
$('#note-download').addEventListener('click', () => { const n = state.notes.find((x) => x.id === currentNote); if (n) download(`${safeName(noteTitle(n))}.md`, noteMd(n)); });
$('#notes-export').addEventListener('click', () => {
  const list = state.notes.filter((n) => !n.archived).sort(sortNotes);
  if (!list.length) { toast('No notes to export yet'); return; }
  download(`notes-${new Date().toISOString().slice(0, 10)}.md`, list.map((n) => noteMd(n) + `\n_Last edited ${new Date(n.updated_at).toLocaleString()}_\n`).join('\n---\n\n'));
});
$('#note-search').addEventListener('input', renderNoteList);
$$('.nb__filters .chip').forEach((c) => c.addEventListener('click', () => { noteFilter = c.dataset.filter; syncFilterChips(); renderNoteList(); }));

/** Small, safe Markdown: everything is escaped first, then a few patterns become tags. */
function markdown(src) {
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const inline = (s) => esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/\[([^\]]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
    .replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
  const lines = src.replace(/\r/g, '').split('\n');
  const out = [];
  let list = null; let para = [];
  const endPara = () => { if (para.length) { out.push(`<p>${para.map(inline).join('<br>')}</p>`); para = []; } };
  const endList = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^```/.test(line)) {
      endPara(); endList();
      const code = [];
      while (++i < lines.length && !/^```/.test(lines[i])) code.push(lines[i]);
      out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
      continue;
    }
    let m;
    if ((m = line.match(/^(#{1,3})\s+(.*)$/))) { endPara(); endList(); out.push(`<h${m[1].length}>${inline(m[2])}</h${m[1].length}>`); continue; }
    if ((m = line.match(/^>\s?(.*)$/))) { endPara(); endList(); out.push(`<blockquote>${inline(m[1])}</blockquote>`); continue; }
    if ((m = line.match(/^\s*[-*]\s+(.*)$/)) || (m = line.match(/^\s*\d+[.)]\s+(.*)$/))) {
      endPara();
      const kind = /^\s*\d/.test(line) ? 'ol' : 'ul';
      if (list !== kind) { endList(); out.push(`<${kind}>`); list = kind; }
      const task = m[1].match(/^\[( |x)\]\s+(.*)$/i);
      out.push(task ? `<li class="task"><input type="checkbox" disabled${task[1] !== ' ' ? ' checked' : ''}> ${inline(task[2])}</li>` : `<li>${inline(m[1])}</li>`);
      continue;
    }
    if (/^\s*(---|\*\*\*)\s*$/.test(line)) { endPara(); endList(); out.push('<hr>'); continue; }
    if (!line.trim()) { endPara(); endList(); continue; }
    endList(); para.push(line);
  }
  endPara(); endList();
  return out.join('\n');
}

/* ---------------- To-dos ---------------- */
let todoShow = LS.get('todoShow', 'open');
const todayStr = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function dueTag(due) {
  if (!due) return null;
  const t = todayStr();
  const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
  const tm = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
  const nice = new Date(due + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  if (due < t) return h('span', { class: 'tag tag--late', text: `Late · ${nice}` });
  if (due === t) return h('span', { class: 'tag tag--today', text: 'Today' });
  if (due === tm) return h('span', { class: 'tag', text: 'Tomorrow' });
  return h('span', { class: 'tag', text: nice });
}
function sortTodos(a, b) {
  return (a.done - b.done) || ((b.priority || 0) - (a.priority || 0))
    || ((a.due || '9999') < (b.due || '9999') ? -1 : (a.due || '9999') > (b.due || '9999') ? 1 : 0)
    || ((a.sort || 0) - (b.sort || 0)) || String(a.created_at).localeCompare(String(b.created_at));
}
function renderTodos() {
  const all = state.todos.slice().sort(sortTodos);
  const list = all.filter((t) => todoShow === 'all' || (todoShow === 'done' ? t.done : !t.done));
  const open = all.filter((t) => !t.done).length;
  $('#todo-count').textContent = `${open} open · ${all.length - open} done`;
  $('#todo-clear').hidden = !(all.length - open);
  $$('#tasks .seg button').forEach((b) => b.classList.toggle('is-on', b.dataset.show === todoShow));
  $('#todo-list').replaceChildren(...(list.length ? list.map((t) => {
    const text = h('div', { class: 'todo__text', text: t.text, title: 'Double-click to edit' });
    text.addEventListener('dblclick', () => {
      if (t.done) return;
      text.contentEditable = 'true'; text.focus();
      document.getSelection().selectAllChildren(text);
    });
    text.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); text.blur(); }
      if (e.key === 'Escape') { text.textContent = t.text; text.blur(); }
    });
    text.addEventListener('blur', () => {
      if (text.contentEditable !== 'true') return;
      text.contentEditable = 'false';
      const v = text.textContent.trim().slice(0, 500);
      if (v && v !== t.text) db.update('todos', t.id, { text: v }); else text.textContent = t.text;
    });
    return h('li', { class: 'todo' + (t.done ? ' is-done' : '') },
      h('input', { type: 'checkbox', checked: Boolean(t.done), 'aria-label': `Done: ${t.text}`, onchange: (e) => { db.update('todos', t.id, { done: e.target.checked }); renderTodos(); } }),
      h('div', {}, text, (t.due || t.priority) ? h('div', { class: 'todo__meta' },
        t.priority === 2 ? h('span', { class: 'tag tag--p2', text: 'Urgent' }) : t.priority === 1 ? h('span', { class: 'tag tag--p1', text: 'High' }) : null,
        t.done ? null : dueTag(t.due)) : null),
      h('button', { class: 'todo__del', type: 'button', text: 'Delete', 'aria-label': `Delete ${t.text}`, onclick: () => {
        const gone = db.remove('todos', t.id); renderTodos();
        toast('To-do deleted', { label: 'Undo', run: () => { db.put('todos', gone); renderTodos(); } });
      } }));
  }) : [h('li', { class: 'muted small', text: todoShow === 'done' ? 'Nothing finished yet.' : 'All clear. Add something above.' })]));
}
$('#todo-form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const text = $('#todo-text').value.trim();
  if (!text) { $('#todo-text').focus(); return; }
  db.add('todos', { text: text.slice(0, 500), done: false, due: $('#todo-due').value || null, priority: Number($('#todo-prio').value) || 0, sort: Date.now() % 1e9 });
  $('#todo-text').value = ''; $('#todo-due').value = ''; $('#todo-prio').value = '0';
  if (todoShow === 'done') todoShow = 'open';
  renderTodos();
});
$$('#tasks .seg button').forEach((b) => b.addEventListener('click', () => { todoShow = b.dataset.show; LS.set('todoShow', todoShow); renderTodos(); }));
$('#todo-clear').addEventListener('click', async () => {
  const done = state.todos.filter((t) => t.done);
  if (!done.length) return;
  if (!(await confirmBox({ title: 'Clear finished to-dos?', text: `${plural(done.length, 'finished to-do')} will be deleted.`, yes: 'Clear' }))) return;
  done.forEach((t) => db.remove('todos', t.id));
  renderTodos();
  toast(`Cleared ${plural(done.length, 'to-do')}`, { label: 'Undo', run: () => { done.forEach((t) => db.put('todos', t)); renderTodos(); } });
});

/* ---------------- Site status ---------------- */
let lastSites = [];
async function checkSites() {
  const list = $('#status-list');
  $('#status-refresh').disabled = true;
  try {
    const data = await api('GET', null, '/api/status');
    lastSites = data.sites;
    list.replaceChildren(...data.sites.map((s) => {
      const slow = s.ok && s.ms > 1500;
      const label = !s.ok ? (s.error || `Error ${s.status}`) : s.protected ? `Private · ${s.ms} ms` : `${s.ms} ms`;
      return h('li', {},
        h('span', { class: `dot ${s.ok ? (slow ? 'dot--slow' : 'dot--up') : 'dot--down'}`, title: s.ok ? 'Up' : 'Down' }),
        h('a', { href: s.url, target: '_blank', rel: 'noopener', text: s.name }),
        h('span', { class: 'ms', text: label }));
    }));
    const down = data.sites.filter((s) => !s.ok).length;
    $('#status-when').textContent = `${down ? plural(down, 'site') + ' down. ' : 'All up. '}Checked ${new Date(data.checked).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}.`;
  } catch (e) {
    list.replaceChildren(h('li', { class: 'muted' }, h('span', { class: 'dot' }), h('span', { text: e.status === 401 ? 'Sign in again to check sites.' : 'Could not check right now.' }), h('span')));
    $('#status-when').textContent = '';
  } finally { $('#status-refresh').disabled = false; }
}
$('#status-refresh').addEventListener('click', checkSites);
$('#status-edit').addEventListener('click', () => {
  const src = Array.isArray(state.settings.sites) && state.settings.sites.length ? state.settings.sites : lastSites;
  $('#sites-text').value = src.map((s) => `${s.name}, ${s.url}`).join('\n');
  $('#dlg-sites').returnValue = '';
  $('#dlg-sites').showModal();
});
$('#dlg-sites').addEventListener('close', async () => {
  const v = $('#dlg-sites').returnValue;
  if (v === 'reset') db.setting('sites', []);
  else if (v === 'save') {
    const sites = $('#sites-text').value.split('\n').map((line) => {
      const i = line.lastIndexOf(',');
      const name = (i > 0 ? line.slice(0, i) : '').trim();
      const url = asUrl((i > 0 ? line.slice(i + 1) : line).trim());
      return url && url.startsWith('https://') ? { name: name || hostOf(url), url } : null;
    }).filter(Boolean).slice(0, 15);
    db.setting('sites', sites);
  } else return;
  await flush();
  checkSites();
});

/* ---------------- Weather (Open-Meteo, no key needed) ---------------- */
const WMO = { 0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Cloudy', 45: 'Fog', 48: 'Fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 80: 'Showers', 81: 'Showers', 82: 'Heavy showers', 95: 'Thunderstorm', 96: 'Thunderstorm, hail', 99: 'Thunderstorm, hail' };
const place = () => state.settings.weather_place || { name: 'Kumasi', lat: 6.6885, lon: -1.6244 };
async function loadWeather(force) {
  const p = place();
  const key = `${p.lat},${p.lon}`;
  let w = LS.get('weather');
  if (force || !w || w.key !== key || Date.now() - w.at > 30 * 60 * 1000) {
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=5`;
      const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error();
      w = { key, at: Date.now(), data: await r.json() };
      LS.set('weather', w);
    } catch {
      if (!w || w.key !== key) {
        $('#w-temp').textContent = '';
        $('#w-text').textContent = `Weather for ${p.name} is not available right now.`;
        $('#w-place').parentElement.replaceChildren($('#w-change'));
        return;
      }
    }
  }
  const { current: c, daily: d } = w.data;
  $('#w-temp').textContent = `${Math.round(c.temperature_2m)}°`;
  $('#w-text').textContent = `${WMO[c.weather_code] || 'Weather'} · feels ${Math.round(c.apparent_temperature)}° · humidity ${c.relative_humidity_2m}% · wind ${Math.round(c.wind_speed_10m)} km/h`;
  $('#w-place').textContent = p.name;
  $('#w-range').textContent = `${Math.round(d.temperature_2m_min[0])}° to ${Math.round(d.temperature_2m_max[0])}°, rain chance ${d.precipitation_probability_max[0] ?? 0}%`;
  $('#w-days').replaceChildren(...d.time.slice(1).map((t, i) => h('li', {},
    h('b', { text: new Date(t + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short' }) }),
    `${Math.round(d.temperature_2m_max[i + 1])}° / ${Math.round(d.temperature_2m_min[i + 1])}°`, h('br'),
    `${d.precipitation_probability_max[i + 1] ?? 0}% rain`)));
}
$('#w-change').addEventListener('click', () => { $('#place-q').value = ''; $('#place-results').replaceChildren(); $('#dlg-place').showModal(); });
async function findPlace() {
  const q = $('#place-q').value.trim();
  if (!q) return;
  const ul = $('#place-results');
  ul.replaceChildren(h('li', { class: 'muted small', text: 'Searching…' }));
  try {
    const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json`, { signal: AbortSignal.timeout(8000) });
    const data = await r.json();
    const res = data.results || [];
    ul.replaceChildren(...(res.length ? res.map((x) => h('li', {}, h('button', { type: 'button', text: [x.name, x.admin1, x.country].filter(Boolean).join(', '), onclick: () => {
      db.setting('weather_place', { name: x.name, lat: Number(x.latitude.toFixed(4)), lon: Number(x.longitude.toFixed(4)) });
      $('#dlg-place').close(); loadWeather(true);
    } }))) : [h('li', { class: 'muted small', text: 'No place found with that name.' })]));
  } catch { ul.replaceChildren(h('li', { class: 'muted small', text: 'Could not search right now.' })); }
}
$('#place-form').addEventListener('submit', (e) => { if (e.submitter?.value === 'cancel') return; e.preventDefault(); findPlace(); });

/* ---------------- Focus timer (keeps running across refreshes) ---------------- */
let timer = LS.get('timer', { min: 25, label: 'Focus', end: 0, left: 25 * 60 });
let tickT;
const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const baseTitle = document.title;
function beep() {
  try {
    const ac = new AudioContext();
    [0, 0.35, 0.7].forEach((t) => {
      const o = ac.createOscillator(); const g = ac.createGain();
      o.frequency.value = 880; g.gain.setValueAtTime(0.0001, ac.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ac.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + 0.25);
      o.connect(g).connect(ac.destination); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 0.3);
    });
  } catch {}
}
function timerTick() {
  const face = $('#timer-face');
  let left = timer.end ? Math.max(0, Math.round((timer.end - Date.now()) / 1000)) : timer.left;
  if (timer.end && left === 0) {
    clearInterval(tickT);
    timer = { ...timer, end: 0, left: timer.min * 60 };
    LS.set('timer', timer);
    if (timer.label === 'Focus' || timer.label === 'Deep work') {
      const c = LS.get('focusCount', { day: '', n: 0 });
      LS.set('focusCount', { day: todayStr(), n: (c.day === todayStr() ? c.n : 0) + 1 });
    }
    face.textContent = 'Done';
    face.classList.add('is-done');
    document.title = `Done · ${timer.label}`;
    beep();
    toast(`${timer.label} finished`);
    setTimeout(() => { document.title = baseTitle; face.classList.remove('is-done'); timerTick(); }, 8000);
    renderTimerCtl();
    return;
  }
  face.textContent = fmt(left);
  document.title = timer.end ? `${fmt(left)} · ${timer.label}` : baseTitle;
}
function renderTimerCtl() {
  $('#timer-go').textContent = timer.end ? 'Pause' : (timer.left < timer.min * 60 ? 'Resume' : 'Start');
  $$('.timer__modes .chip').forEach((c) => c.classList.toggle('is-on', Number(c.dataset.min) === timer.min));
  const c = LS.get('focusCount', { day: '', n: 0 });
  $('#timer-count').textContent = c.day === todayStr() && c.n ? `${plural(c.n, 'focus session')} today` : '';
}
function startTicking() { clearInterval(tickT); tickT = setInterval(timerTick, 1000); timerTick(); }
$('#timer-go').addEventListener('click', () => {
  if (timer.end) { timer = { ...timer, left: Math.max(0, Math.round((timer.end - Date.now()) / 1000)), end: 0 }; clearInterval(tickT); timerTick(); }
  else { timer = { ...timer, end: Date.now() + timer.left * 1000 }; startTicking(); }
  LS.set('timer', timer); renderTimerCtl();
});
$('#timer-reset').addEventListener('click', () => { clearInterval(tickT); timer = { ...timer, end: 0, left: timer.min * 60 }; LS.set('timer', timer); timerTick(); renderTimerCtl(); });
$$('.timer__modes .chip').forEach((c) => c.addEventListener('click', () => {
  clearInterval(tickT);
  timer = { min: Number(c.dataset.min), label: c.dataset.label, end: 0, left: Number(c.dataset.min) * 60 };
  LS.set('timer', timer); timerTick(); renderTimerCtl();
}));

/* ---------------- Tools (all in the browser) ---------------- */
const enc = new TextEncoder();
const toB64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = (s) => { s = s.trim().replace(/-/g, '+').replace(/_/g, '/').replace(/\s/g, ''); while (s.length % 4) s += '='; const bin = atob(s); return Uint8Array.from(bin, (c) => c.charCodeAt(0)); };
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
function password(len, symbols) {
  const sets = ['abcdefghijkmnopqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789'];
  if (symbols) sets.push('!@#$%^&*-_=+?');
  const all = sets.join('');
  const pick = (chars) => { const lim = 256 - (256 % chars.length); let b; do { b = crypto.getRandomValues(new Uint8Array(1))[0]; } while (b >= lim); return chars[b % chars.length]; };
  const out = sets.map(pick);
  while (out.length < len) out.push(pick(all));
  for (let i = out.length - 1; i > 0; i--) { const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out.join('');
}
const TOOLS = {
  b64e: { ph: 'Text to encode', run: (s) => toB64(enc.encode(s)) },
  b64d: { ph: 'Base64 to decode', run: (s) => new TextDecoder().decode(fromB64(s)) },
  urle: { ph: 'Text to encode', run: (s) => encodeURIComponent(s) },
  urld: { ph: 'Encoded text', run: (s) => decodeURIComponent(s.replace(/\+/g, ' ')) },
  json: { ph: 'Paste JSON', run: (s) => JSON.stringify(JSON.parse(s), null, 2) },
  jsonmin: { ph: 'Paste JSON', run: (s) => JSON.stringify(JSON.parse(s)) },
  sha256: { ph: 'Text to hash', run: async (s) => hex(await crypto.subtle.digest('SHA-256', enc.encode(s))) },
  sha1: { ph: 'Text to hash', run: async (s) => hex(await crypto.subtle.digest('SHA-1', enc.encode(s))) },
  jwt: { ph: 'Paste a JWT (eyJ…)', run: (s) => {
    const [a, b] = s.trim().split('.');
    if (!a || !b) throw new Error('That is not a JWT. It should have three parts separated by dots.');
    const dec = (p) => JSON.parse(new TextDecoder().decode(fromB64(p)));
    const head = dec(a); const body = dec(b);
    const times = ['iat', 'nbf', 'exp'].filter((k) => typeof body[k] === 'number').map((k) => `${k}: ${new Date(body[k] * 1000).toLocaleString()}`);
    return `Header\n${JSON.stringify(head, null, 2)}\n\nPayload\n${JSON.stringify(body, null, 2)}${times.length ? '\n\n' + times.join('\n') : ''}\n\nThe signature was not checked.`;
  } },
  time: { ph: 'Unix time (seconds or ms) or a date. Empty = now.', run: (s) => {
    s = s.trim();
    let d;
    if (!s) d = new Date();
    else if (/^-?\d+(\.\d+)?$/.test(s)) { const n = Number(s); d = new Date(Math.abs(n) > 1e11 ? n : n * 1000); }
    else d = new Date(s);
    if (Number.isNaN(d.getTime())) throw new Error('Could not read that date.');
    return `Unix seconds   ${Math.floor(d.getTime() / 1000)}\nUnix ms        ${d.getTime()}\nISO (UTC)      ${d.toISOString()}\nYour time      ${d.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'long' })}`;
  } },
  count: { ph: 'Paste text', run: (s) => `Words       ${(s.match(/\S+/g) || []).length}\nCharacters  ${[...s].length}\nNo spaces   ${[...s.replace(/\s/g, '')].length}\nLines       ${s ? s.split('\n').length : 0}` },
  case: { ph: 'Text to turn into a slug', run: (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') },
  uuid: { ph: 'Nothing needed. Press Run.', run: () => Array.from({ length: 5 }, () => crypto.randomUUID()).join('\n') },
  pass: { ph: 'Nothing needed. Press Run.', run: () => {
    const len = Math.min(128, Math.max(8, Number($('#pass-len').value) || 24));
    return Array.from({ length: 5 }, () => password(len, $('#pass-sym').checked)).join('\n');
  } },
};
function setTool(id) {
  $('#tool-pick').value = id;
  $('#tool-in').placeholder = TOOLS[id].ph;
  $('#tool-in').hidden = id === 'uuid' || id === 'pass';
  $('#tool-opts').hidden = id !== 'pass';
  $('#tool-out').textContent = '';
  $('#tool-out').classList.remove('is-err');
  LS.set('tool', id);
}
async function runTool() {
  const out = $('#tool-out');
  try { out.textContent = await TOOLS[$('#tool-pick').value].run($('#tool-in').value); out.classList.remove('is-err'); }
  catch (e) { out.textContent = e instanceof SyntaxError ? 'That is not valid JSON.' : (e.message && !/atob|decode|URI/i.test(e.message) ? e.message : 'Could not read that input.'); out.classList.add('is-err'); }
}
$('#tool-pick').addEventListener('change', (e) => setTool(e.target.value));
$('#tool-run').addEventListener('click', runTool);
$('#tool-in').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); runTool(); } });
$('#tool-copy').addEventListener('click', () => { const t = $('#tool-out').textContent; if (t) copy(t); });

/* ---------------- GitHub (public repos) ---------------- */
async function loadRepos() {
  let c = LS.get('repos');
  if (!c || Date.now() - c.at > 60 * 60 * 1000) {
    try {
      const r = await fetch('https://api.github.com/users/onebismark/repos?sort=pushed&per_page=8', { headers: { accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error();
      c = { at: Date.now(), list: (await r.json()).map((x) => ({ name: x.name, url: x.html_url, desc: x.description, lang: x.language, stars: x.stargazers_count, pushed: x.pushed_at, fork: x.fork })) };
      LS.set('repos', c);
    } catch { if (!c) { $('#repo-list').replaceChildren(h('li', { class: 'muted', text: 'GitHub did not answer. Try again later.' })); return; } }
  }
  $('#repo-list').replaceChildren(...c.list.map((r) => h('li', {},
    h('a', { href: r.url, target: '_blank', rel: 'noopener', text: r.name }),
    r.desc ? h('p', { text: r.desc }) : null,
    h('div', { class: 'meta' }, r.lang ? h('span', { text: r.lang }) : null, r.stars ? h('span', { text: plural(r.stars, 'star') }) : null, r.fork ? h('span', { text: 'Fork' }) : null, h('span', { text: `Pushed ${ago(r.pushed)}` })))));
}

/* ---------------- Signed-in info ---------------- */
async function loadMe() {
  try {
    const me = await api('GET', null, '/api/me');
    const until = me.expires ? new Date(me.expires * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    $('#foot-who').textContent = `Signed in as ${me.email}${until ? ` until ${until}` : ''}`;
    if (!me.database) setSync('local', 'The database settings are missing on the server. Changes stay on this device until they are added.');
  } catch {}
}

/* ---------------- Keyboard ---------------- */
$('#bang-list').replaceChildren(...BANGS.flatMap((b) => [h('dt', {}, h('kbd', { text: '!' + b.bang })), h('dd', { text: b.name })]));
const openKeys = () => { $('#dlg-keys').showModal(); };
$('#keys-btn').addEventListener('click', openKeys);
document.addEventListener('keydown', (e) => {
  if (e.altKey && !e.ctrlKey && !e.metaKey) {
    const k = e.key.toLowerCase();
    if (k === 't' || e.code === 'KeyT') { e.preventDefault(); toggleTheme(); return; }
    if (k === 'e' || e.code === 'KeyE') {
      e.preventDefault();
      const list = ENGINES.filter((x) => x.id);
      setEngine(list[(list.indexOf(engine) + 1) % list.length]);
      toast(`Searching with ${engine.name}`);
      return;
    }
  }
  if (e.key === 'Escape') { openEngines(false); closeSuggest(); return; }
  if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
  if (e.key === '/') { e.preventDefault(); searchInput.focus(); searchInput.select(); }
  else if (e.key === '?') { e.preventDefault(); openKeys(); }
  else if (e.key === 'n' || e.key === 'N') { e.preventDefault(); newNote(); }
  else if (e.key === 't' || e.key === 'T') { e.preventDefault(); $('#tasks').scrollIntoView({ block: 'start' }); $('#todo-text').focus(); }
});
document.addEventListener('click', (e) => {
  if (!$('#engine-menu').hidden && !e.target.closest('#engine-menu, #engine-btn')) openEngines(false);
});

/* ---------------- Start ---------------- */
function renderAll() {
  if (state.settings.engine && state.settings.engine !== engine.id && ENGINES.some((x) => x.id === state.settings.engine)) {
    setEngine(engineById(state.settings.engine), false); LS.set('engine', engine.id);
  }
  renderLinks();
  renderTodos();
  if (currentNote && !state.notes.some((n) => n.id === currentNote)) currentNote = null;
  if (document.activeElement && ['note-title', 'note-body', 'note-tags-input'].includes(document.activeElement.id)) renderNoteList();
  else openNote(currentNote);
}

setEngine(engine, false);
setTool(LS.get('tool', 'b64e') in TOOLS ? LS.get('tool', 'b64e') : 'b64e');
tickClock();
setInterval(tickClock, 1000);
if (timer.end) startTicking(); else timerTick();
renderTimerCtl();
renderAll();
setSync('loading');

loadFromServer().then(() => {
  if (mode === 'cloud') seedLinks();
  renderAll();
  loadWeather();
});
loadMe();
checkSites();
loadRepos();
setInterval(() => { if (!document.hidden) checkSites(); }, 5 * 60 * 1000);
setInterval(() => { if (currentNote) noteMeta(); }, 60 * 1000);

// Coming back to the tab after a while: pick up changes made on another device.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { flushAllNotes(); return; }
  if (Date.now() - lastLoad > 5 * 60 * 1000 && !outbox.length && !sendNote.size) loadFromServer().then(renderAll);
});
window.addEventListener('pagehide', flushAllNotes);
window.addEventListener('online', () => { if (mode === 'local') loadFromServer().then(renderAll); else flush(); });
