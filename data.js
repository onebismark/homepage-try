// Saving for the homepage: notes, to-dos, links and settings live in Supabase through /api/data.
// Every change is written to this browser first and sent in order, so nothing is lost if the
// connection drops. Exposes window.HP for script.js and workspace.js.
(function () {
  'use strict';
  const LS = {
    get(k, d = null) { try { const v = localStorage.getItem('hp:' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('hp:' + k, JSON.stringify(v)); } catch {} },
    del(k) { try { localStorage.removeItem('hp:' + k); } catch {} },
  };
  const uuid = () => crypto.randomUUID();
  const nowIso = () => new Date().toISOString();
  const debounce = (fn, ms) => { let t; const d = (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; d.now = () => clearTimeout(t); return d; };
  const listeners = new Set();
  const changed = () => listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
  let toastFn = () => {};
  const toast = (m) => toastFn(m);

const TYPES = ['notes', 'todos', 'links'];
const state = Object.assign({ notes: [], todos: [], links: [], settings: {} }, LS.get('cache', {}));
let outbox = LS.get('outbox', []);
let mode = 'loading'; // cloud | local | signedout | loading
let lastLoad = 0;

const persist = debounce(() => LS.set('cache', { notes: state.notes, todos: state.todos, links: state.links, settings: state.settings }), 150);
const saveOutbox = () => LS.set('outbox', outbox);

function setSync(s, title) {
  const el = document.getElementById('sync-status');
  if (!el) return;
  const words = { cloud: 'Saved', saving: 'Saving…', local: 'This device only', signedout: 'Signed out', loading: '…' };
  el.textContent = words[s] || s;
  el.dataset.state = s;
  if (title) el.parentElement.title = title;
}
function syncIdle() {
  if (mode === 'cloud') setSync(outbox.length ? 'saving' : 'cloud', 'Saved to your database');
  else if (mode === 'signedout') { setSync('signedout', 'Your sign-in ended. Changes made meanwhile are kept on this device.'); location.href = '/login'; }
  else if (mode === 'local') setSync('local', 'Not connected to the database right now. Changes are kept on this device and sent when it is back.');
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
    else if (mode === 'local' && sent && !outbox.length) loadFromServer().then(changed);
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
  if (window.HP && window.HP.beforeLoad) window.HP.beforeLoad(); // typed text joins the outbox first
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

  // Styled yes/no box (the page's own modal look), resolves true or false.
  function confirmBox(title, text, yes) {
    const m = document.getElementById('confirm-modal');
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-text').textContent = text;
    const y = document.getElementById('confirm-yes'), n = document.getElementById('confirm-no');
    y.textContent = yes || 'Yes';
    m.classList.add('open'); m.removeAttribute('aria-hidden');
    setTimeout(() => n.focus(), 50);
    return new Promise((resolve) => {
      const done = (v) => { m.classList.remove('open'); m.setAttribute('aria-hidden', 'true'); y.onclick = n.onclick = m.onclick = document.onkeydown = null; resolve(v); };
      y.onclick = () => done(true);
      n.onclick = () => done(false);
      m.onclick = (e) => { if (e.target === m) done(false); };
      document.onkeydown = (e) => { if (e.key === 'Escape') done(false); };
    });
  }
  let toastT;
  function showToast(msg, action) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.replaceChildren(document.createTextNode(msg));
    if (action) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = action.label;
      b.onclick = () => { t.hidden = true; action.run(); };
      t.append(b);
    }
    t.hidden = false;
    clearTimeout(toastT);
    toastT = setTimeout(() => { t.hidden = true; }, action ? 6000 : 2600);
  }
  toastFn = showToast;

  window.HP = {
    confirm: confirmBox, toast: showToast,
    LS, uuid, state, db, api, flush, queue, debounce,
    get mode() { return mode; },
    get pending() { return outbox.length; },
    load: () => loadFromServer().then(changed),
    onChange(fn) { listeners.add(fn); },
    clearCache() { LS.del('cache'); },
  };

  window.addEventListener('online', () => { if (mode === 'local') window.HP.load(); else flush(); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && Date.now() - lastLoad > 5 * 60 * 1000 && !outbox.length) window.HP.load();
  });
})();
