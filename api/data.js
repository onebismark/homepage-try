// Notes, to-dos, links and settings for the homepage.
//   GET    /api/data                          everything in one go
//   POST   /api/data  {type, items:[…]}       add (the page picks the ids, so a retry never doubles up)
//   PATCH  /api/data  {type, id, patch}       change
//   DELETE /api/data  {type, id}              remove (notes go to Trash first; this is "delete forever")
//   PUT    /api/data  {type:'settings', key, value}
import { guard, send, readBody, db, dbReady } from '../lib/server.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TYPES = {
  notes: {
    table: 'hp_notes', order: 'pinned.desc,updated_at.desc',
    defaults: { title: '', body: '', tags: [], pinned: false, archived: false },
    fields: { title: ['str', 200], body: ['str', 100000], tags: ['tags'], pinned: ['bool'], archived: ['bool'] },
  },
  todos: {
    table: 'hp_todos', order: 'done.asc,sort.asc,created_at.asc',
    defaults: { text: '', done: false, due: null, priority: 0, sort: 0 },
    fields: { text: ['str', 500], done: ['bool'], due: ['date'], priority: ['int', 0, 2], sort: ['int', -1e9, 1e9] },
  },
  links: {
    table: 'hp_links', order: 'group_name.asc,sort.asc,created_at.asc',
    defaults: { title: '', url: '', group_name: 'Quick links', sort: 0, clicks: 0, color: '#6C63FF', icon: 'auto' },
    fields: { title: ['str', 80], url: ['url'], group_name: ['str', 40], sort: ['int', -1e9, 1e9], clicks: ['int', 0, 1e9], color: ['color'], icon: ['icon'] },
  },
};
const SETTING_KEY = /^[a-z][a-z0-9_]{1,39}$/;

function clean(type, input, creating) {
  const spec = TYPES[type].fields;
  const out = {};
  for (const [name, rule] of Object.entries(spec)) {
    if (!(name in input)) continue;
    const v = input[name];
    switch (rule[0]) {
      case 'str': if (typeof v !== 'string') throw new Error(`${name} must be text`); out[name] = v.slice(0, rule[1]); break;
      case 'bool': out[name] = Boolean(v); break;
      case 'int': {
        const n = Math.round(Number(v));
        if (!Number.isFinite(n)) throw new Error(`${name} must be a number`);
        out[name] = Math.min(rule[2], Math.max(rule[1], n)); break;
      }
      case 'date':
        if (v === null || v === '') { out[name] = null; break; }
        if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error(`${name} must be a date`);
        out[name] = v; break;
      case 'url': {
        let u;
        try { u = new URL(String(v)); } catch { throw new Error('That link is not a valid address'); }
        if (!/^https?:$/.test(u.protocol)) throw new Error('Links must start with http:// or https://');
        out[name] = u.href.slice(0, 2000); break;
      }
      case 'color':
        if (typeof v !== 'string' || !/^#[0-9a-f]{6}$/i.test(v)) throw new Error('color must look like #6C63FF');
        out[name] = v; break;
      case 'icon':
        if (typeof v !== 'string' || !/^[a-z0-9-]{1,30}$/.test(v)) throw new Error('icon must be a simple name');
        out[name] = v; break;
      case 'tags':
        if (!Array.isArray(v)) throw new Error('tags must be a list');
        out[name] = [...new Set(v.map((t) => String(t).trim().toLowerCase().slice(0, 30)).filter(Boolean))].slice(0, 12); break;
    }
  }
  if (creating) {
    if (type === 'todos' && !out.text) throw new Error('A to-do needs some text');
    if (type === 'links' && (!out.title || !out.url)) throw new Error('A link needs a name and an address');
  }
  return out;
}

export default async function handler(req, res) {
  if (!(await guard(req, res))) return;
  if (!dbReady()) return send(res, 503, { error: 'Database settings are missing on the server' });

  try {
    if (req.method === 'GET') {
      const [notes, todos, links, settingsRows] = await Promise.all([
        ...Object.values(TYPES).map((t) => db(`${t.table}?select=*&order=${t.order}&limit=2000`)),
        db('hp_settings?select=key,value'),
      ]);
      const settings = Object.fromEntries(settingsRows.map((r) => [r.key, r.value]));
      return send(res, 200, { notes, todos, links, settings });
    }

    const body = await readBody(req);
    const now = new Date().toISOString();

    if (req.method === 'PUT') {
      if (body.type !== 'settings' || !SETTING_KEY.test(String(body.key))) return send(res, 400, { error: 'Bad setting' });
      if (JSON.stringify(body.value ?? null).length > 50000) return send(res, 413, { error: 'Setting is too large' });
      await db('hp_settings?on_conflict=key', {
        method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal',
        body: { key: body.key, value: body.value ?? null, updated_at: now },
      });
      return send(res, 200, { ok: true });
    }

    const t = TYPES[body.type];
    if (!t) return send(res, 400, { error: 'Unknown type' });

    if (req.method === 'POST') {
      const items = Array.isArray(body.items) ? body.items : body.item ? [body.item] : [];
      if (!items.length || items.length > 200) return send(res, 400, { error: 'Nothing to add' });
      const rows = items.map((item) => {
        if (!UUID.test(String(item.id))) throw new Error('Each item needs a valid id');
        // Every row gets the same columns: Supabase needs that when adding several at once.
        const row = { id: item.id, ...t.defaults, ...clean(body.type, { ...t.defaults, ...item }, true), updated_at: now };
        row.created_at = typeof item.created_at === 'string' && !Number.isNaN(Date.parse(item.created_at)) ? item.created_at : now;
        if (body.type === 'todos') row.done_at = row.done ? now : null;
        return row;
      });
      // The same id again (a retry after a dropped connection) just updates the row.
      const saved = await db(`${t.table}?on_conflict=id`, {
        method: 'POST', prefer: 'resolution=merge-duplicates,missing=default,return=representation', body: rows,
      });
      return send(res, 200, { items: saved });
    }

    if (!UUID.test(String(body.id))) return send(res, 400, { error: 'Missing id' });

    if (req.method === 'PATCH') {
      const patch = clean(body.type, body.patch || {}, false);
      patch.updated_at = now;
      if (body.type === 'todos' && 'done' in patch) patch.done_at = patch.done ? now : null;
      const rows = await db(`${t.table}?id=eq.${body.id}`, { method: 'PATCH', prefer: 'return=representation', body: patch });
      return send(res, 200, { item: rows[0] || null });
    }

    if (req.method === 'DELETE') {
      await db(`${t.table}?id=eq.${body.id}`, { method: 'DELETE', prefer: 'return=minimal' });
      return send(res, 200, { ok: true });
    }

    return send(res, 405, { error: 'Method not allowed' });
  } catch (e) {
    const msg = String(e && e.message || e);
    return send(res, /must|needs|valid|start with|Nothing|look like/.test(msg) ? 400 : 502, { error: msg });
  }
}
