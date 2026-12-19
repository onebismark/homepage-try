// Workspace tabs (notebook, to-dos, Markmix Digital, site status, tools) and log out.
(function () {
  'use strict';
  if (!window.HP) return;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const { LS, db, state } = HP;
  const h = (tag, props = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'checked') el.checked = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach((c) => c !== null && c !== undefined && c !== false && el.append(c));
    return el;
  };
  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const isTyping = (el) => el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  function ago(iso) {
    const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
    if (!Number.isFinite(s)) return '';
    if (s < 45) return 'just now';
    const m = Math.round(s / 60); if (m < 60) return `${m} min ago`;
    const hr = Math.round(m / 60); if (hr < 24) return plural(hr, 'hour') + ' ago';
    const d = Math.round(hr / 24); if (d < 30) return plural(d, 'day') + ' ago';
    return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); HP.toast('Copied'); } catch { HP.toast('Copy did not work here'); }
  }

  /* ---------- Tabs ---------- */
  const tabs = $$('.ws-tabs [data-tab]');
  function showTab(name) {
    if (!tabs.some((t) => t.dataset.tab === name)) name = 'notes';
    tabs.forEach((t) => { const on = t.dataset.tab === name; t.classList.toggle('active', on); t.setAttribute('aria-selected', String(on)); });
    $$('.ws-panel').forEach((p) => { p.hidden = p.dataset.panel !== name; });
    LS.set('tab', name);
    if (name === 'status' && !statusChecked) checkSites();
  }
  tabs.forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab)));

  /* ---------- Notebook ---------- */
  let current = LS.get('note');
  const fresh = new Set();
  const pending = new Map();
  const firstLine = (s) => String(s || '').split('\n').find((x) => x.trim())?.trim() || '';
  const titleOf = (n) => n.title || firstLine(n.body) || 'Untitled';
  const sortNotes = (a, b) => (b.pinned - a.pinned) || String(b.updated_at).localeCompare(String(a.updated_at));

  function renderList() {
    const q = $('#note-search').value.trim().toLowerCase();
    const list = state.notes.filter((n) => !n.archived && (!q || `${n.title}\n${n.body}`.toLowerCase().includes(q))).sort(sortNotes);
    $('#note-list').replaceChildren(...(list.length ? list.map((n) => h('li', {},
      h('button', { type: 'button', class: n.id === current ? 'is-on' : '', onclick: () => openNote(n.id) },
        h('strong', { text: (n.pinned ? '📌 ' : '') + titleOf(n) }),
        h('span', { text: ago(n.updated_at) })))) : [h('li', { class: 'ws-empty', text: q ? 'No notes match.' : 'No notes yet.' })]));
  }
  function meta() {
    const n = state.notes.find((x) => x.id === current);
    if (n) $('#note-meta').textContent = `${plural((n.body.match(/\S+/g) || []).length, 'word')} · saved ${ago(n.updated_at)}`;
  }
  function sendNote(id) {
    const p = pending.get(id);
    if (!p) return;
    clearTimeout(p.t);
    pending.delete(id);
    HP.queue({ method: 'PATCH', body: { type: 'notes', id, patch: p.patch } });
    meta(); renderList();
  }
  const sendAll = () => [...pending.keys()].forEach(sendNote);
  HP.beforeLoad = sendAll;
  function edit(patch) {
    const n = state.notes.find((x) => x.id === current);
    if (!n) return;
    Object.assign(n, patch, { updated_at: new Date().toISOString() });
    const p = pending.get(n.id) || { patch: {} };
    Object.assign(p.patch, patch);
    clearTimeout(p.t);
    p.t = setTimeout(() => sendNote(n.id), 700);
    pending.set(n.id, p);
    $('#note-meta').textContent = 'Typing…';
  }
  function dropIfEmpty(id) {
    const n = state.notes.find((x) => x.id === id);
    if (n && fresh.has(id) && !n.title.trim() && !n.body.trim()) { pending.delete(id); db.remove('notes', id); }
  }
  function openNote(id) {
    if (current && current !== id) { sendNote(current); dropIfEmpty(current); }
    const n = state.notes.find((x) => x.id === id && !x.archived);
    current = n ? id : null;
    LS.set('note', current);
    $('#note-editor').hidden = !n;
    $('#note-empty').hidden = Boolean(n);
    if (n) {
      $('#note-title').value = n.title;
      $('#note-body').value = n.body;
      $('#note-pin').textContent = n.pinned ? 'Unpin' : 'Pin';
      meta();
    }
    renderList();
  }
  function newNote() {
    showTab('notes');
    $('#note-search').value = '';
    const n = db.add('notes', { title: '', body: '', tags: [], pinned: false, archived: false });
    fresh.add(n.id);
    openNote(n.id);
    $('#workspace').scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('#note-title').focus({ preventScroll: true });
  }
  $('#note-new').addEventListener('click', newNote);
  $('#note-search').addEventListener('input', renderList);
  $('#note-title').addEventListener('input', (e) => edit({ title: e.target.value }));
  $('#note-body').addEventListener('input', (e) => edit({ body: e.target.value }));
  $('#note-title').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#note-body').focus(); } });
  [$('#note-title'), $('#note-body')].forEach((el) => el.addEventListener('blur', () => sendNote(current)));
  $('#note-pin').addEventListener('click', () => {
    const n = state.notes.find((x) => x.id === current); if (!n) return;
    sendNote(n.id); db.update('notes', n.id, { pinned: !n.pinned }); openNote(n.id);
  });
  $('#note-download').addEventListener('click', () => {
    const n = state.notes.find((x) => x.id === current); if (!n) return;
    const name = (titleOf(n).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'note').slice(0, 60);
    const url = URL.createObjectURL(new Blob([`# ${titleOf(n)}\n\n${n.body}\n`], { type: 'text/markdown;charset=utf-8' }));
    const a = h('a', { href: url, download: `${name}.md` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });
  $('#note-delete').addEventListener('click', async () => {
    const n = state.notes.find((x) => x.id === current); if (!n) return;
    sendNote(n.id);
    if (!(await HP.confirm('Delete this note?', `"${titleOf(n)}" will be deleted.`, 'Delete'))) return;
    const gone = db.remove('notes', n.id);
    current = null; openNote(null);
    HP.toast('Note deleted', { label: 'Undo', run: () => { db.put('notes', gone); openNote(gone.id); } });
  });

  /* ---------- To-dos ---------- */
  function renderTodos() {
    const list = state.todos.slice().sort((a, b) => (a.done - b.done) || String(a.created_at).localeCompare(String(b.created_at)));
    const open = list.filter((t) => !t.done).length;
    $('#todo-count').textContent = list.length ? `${open} open · ${list.length - open} done` : '';
    $('#todo-clear').hidden = open === list.length;
    $('#todo-list').replaceChildren(...(list.length ? list.map((t) => h('li', { class: 'todo-item' },
      h('input', { type: 'checkbox', class: 'todo-checkbox', checked: Boolean(t.done), 'aria-label': `Done: ${t.text}`, onchange: (e) => { db.update('todos', t.id, { done: e.target.checked }); renderTodos(); } }),
      h('span', { class: 'todo-text' + (t.done ? ' completed' : ''), text: t.text }),
      h('button', { class: 'todo-delete', type: 'button', title: 'Delete', 'aria-label': `Delete ${t.text}`, text: '✕', onclick: () => {
        const gone = db.remove('todos', t.id); renderTodos();
        HP.toast('To-do deleted', { label: 'Undo', run: () => { db.put('todos', gone); renderTodos(); } });
      } }))) : [h('li', { class: 'todo-empty', text: 'Nothing to do. Add something above.' })]));
  }
  $('#todo-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = $('#todo-text').value.trim();
    if (!text) return;
    db.add('todos', { text: text.slice(0, 500), done: false, due: null, priority: 0, sort: 0 });
    $('#todo-text').value = '';
    renderTodos();
  });
  $('#todo-clear').addEventListener('click', async () => {
    const done = state.todos.filter((t) => t.done);
    if (!done.length) return;
    if (!(await HP.confirm('Clear finished to-dos?', `${plural(done.length, 'finished to-do')} will be deleted.`, 'Clear'))) return;
    done.forEach((t) => db.remove('todos', t.id));
    renderTodos();
    HP.toast(`Cleared ${plural(done.length, 'to-do')}`, { label: 'Undo', run: () => { done.forEach((t) => db.put('todos', t)); renderTodos(); } });
  });

  /* ---------- Site status ---------- */
  let statusChecked = false;
  async function checkSites() {
    statusChecked = true;
    const btn = $('#status-refresh');
    btn.disabled = true; btn.textContent = 'Checking…';
    try {
      const data = await HP.api('GET', null, '/api/status');
      $('#status-list').replaceChildren(...data.sites.map((s) => h('li', {},
        h('span', { class: 'ws-dot ' + (s.ok ? (s.ms > 1500 ? 'is-slow' : 'is-up') : 'is-down') }),
        h('a', { href: s.url, target: '_blank', rel: 'noopener', text: s.name }),
        h('span', { class: 'ws-ms', text: !s.ok ? (s.error || `Error ${s.status}`) : s.protected ? `Private · ${s.ms} ms` : `${s.ms} ms` }))));
      const down = data.sites.filter((s) => !s.ok).length;
      $('#status-when').textContent = `${down ? plural(down, 'site') + ' down' : 'All up'} · checked ${new Date(data.checked).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
    } catch {
      $('#status-list').replaceChildren(h('li', { class: 'ws-empty', text: 'Could not check right now.' }));
      $('#status-when').textContent = '';
    } finally { btn.disabled = false; btn.textContent = 'Check now'; }
  }
  $('#status-refresh').addEventListener('click', checkSites);

  /* ---------- Tools ---------- */
  const enc = new TextEncoder();
  const toB64 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
  const fromB64 = (s) => { s = s.trim().replace(/-/g, '+').replace(/_/g, '/').replace(/\s/g, ''); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); };
  function password(len) {
    const chars = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789!@#$%^&*-_=+?';
    const lim = 256 - (256 % chars.length);
    let out = '';
    while (out.length < len) { const b = crypto.getRandomValues(new Uint8Array(1))[0]; if (b < lim) out += chars[b % chars.length]; }
    return out;
  }
  const TOOLS = {
    b64e: { ph: 'Text to encode', run: (s) => toB64(enc.encode(s)) },
    b64d: { ph: 'Base64 to decode', run: (s) => new TextDecoder().decode(fromB64(s)) },
    urle: { ph: 'Text to encode', run: (s) => encodeURIComponent(s) },
    urld: { ph: 'Encoded text', run: (s) => decodeURIComponent(s.replace(/\+/g, ' ')) },
    json: { ph: 'Paste JSON', run: (s) => JSON.stringify(JSON.parse(s), null, 2) },
    sha256: { ph: 'Text to hash', run: async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('') },
    jwt: { ph: 'Paste a JWT (eyJ…)', run: (s) => {
      const [a, b] = s.trim().split('.');
      if (!a || !b) throw new Error('That is not a JWT.');
      const dec = (p) => JSON.parse(new TextDecoder().decode(fromB64(p)));
      return `Header\n${JSON.stringify(dec(a), null, 2)}\n\nPayload\n${JSON.stringify(dec(b), null, 2)}\n\n(The signature was not checked.)`;
    } },
    time: { ph: 'Unix time or a date. Empty = now.', run: (s) => {
      s = s.trim();
      const d = !s ? new Date() : /^-?\d+(\.\d+)?$/.test(s) ? new Date(Math.abs(+s) > 1e11 ? +s : +s * 1000) : new Date(s);
      if (Number.isNaN(d.getTime())) throw new Error('Could not read that date.');
      return `Unix seconds  ${Math.floor(d.getTime() / 1000)}\nISO (UTC)     ${d.toISOString()}\nYour time     ${d.toLocaleString()}`;
    } },
    uuid: { ph: '', run: () => Array.from({ length: 3 }, () => crypto.randomUUID()).join('\n') },
    pass: { ph: 'Length (default 24)', run: (s) => Array.from({ length: 3 }, () => password(Math.min(128, Math.max(8, parseInt(s, 10) || 24)))).join('\n') },
  };
  function setTool(id) {
    if (!TOOLS[id]) id = 'b64e';
    $('#tool-pick').value = id;
    $('#tool-in').placeholder = TOOLS[id].ph;
    $('#tool-in').hidden = id === 'uuid';
    $('#tool-out').textContent = '';
    LS.set('tool', id);
  }
  async function runTool() {
    const out = $('#tool-out');
    try { out.textContent = await TOOLS[$('#tool-pick').value].run($('#tool-in').value); out.classList.remove('is-err'); }
    catch (e) { out.textContent = e instanceof SyntaxError ? 'That is not valid JSON.' : (e.message && !/atob|decode|URI/i.test(e.message) ? e.message : 'Could not read that input.'); out.classList.add('is-err'); }
  }
  $('#tool-pick').addEventListener('change', (e) => setTool(e.target.value));
  $('#tool-run').addEventListener('click', runTool);
  $('#tool-copy').addEventListener('click', () => { const t = $('#tool-out').textContent; if (t) copy(t); });

  /* ---------- Log out (asks first) ---------- */
  $('#logout-btn').addEventListener('click', async () => {
    const waiting = HP.pending;
    const ok = await HP.confirm('Log out?', 'You will need your passphrase to open this page again on this device.'
      + (waiting ? ` ${plural(waiting, 'change')} still saving will be sent first.` : ''), 'Log out');
    if (!ok) return;
    sendAll();
    if (HP.pending) await Promise.race([HP.flush(), new Promise((r) => setTimeout(r, 4000))]);
    // The sign-in cookie can only be removed by the server, so log out must reach it.
    let out = false;
    try { out = (await fetch('/api/logout', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: '{}' })).ok; } catch {}
    if (!out) { HP.toast('Could not log out. Check your internet and try again.'); return; }
    HP.clearCache();
    // Remove this device's offline copy of the page too.
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.controller.postMessage('logout');
      for (const k of await caches.keys()) if (k.startsWith('hp-')) await caches.delete(k);
    } catch {}
    if (window.LoadBar) LoadBar.navigate();
    location.replace('/login');
  });

  /* ---------- Keys, start ---------- */
  document.addEventListener('keydown', (e) => {
    if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('.modal-backdrop.open')) return;
    if (e.key === 'n' || e.key === 'N') { e.preventDefault(); newNote(); }
  });

  function renderAll() {
    renderTodos();
    if (current && !state.notes.some((n) => n.id === current)) current = null;
    if (['note-title', 'note-body'].includes(document.activeElement?.id)) renderList(); else openNote(current);
  }
  HP.onChange(renderAll);
  setTool(LS.get('tool', 'b64e'));
  showTab(LS.get('tab', 'notes'));
  renderAll();
  setInterval(() => { if (current) meta(); }, 60000);
  window.addEventListener('pagehide', sendAll);
  document.addEventListener('visibilitychange', () => { if (document.hidden) sendAll(); });

  if (window.LoadBar) LoadBar.track(HP.load()); else HP.load();
  HP.api('GET', null, '/api/me').catch(() => {}); // keeps the sign-in fresh while you use the page
})();
