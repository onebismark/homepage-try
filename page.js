// Everything on the page you can change: quick links, greeting name, resources, the Markmix
// Digital tab, personal links, sites to check, footer sayings and footer text.
// Tap ✏️ (top right) to enter edit mode. All changes save to your account.
(function () {
  'use strict';
  if (!window.HP) return;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const ICONS = window.HP_ICONS || {};
  const S = () => HP.state.settings;
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const esc = (t) => String(t);
  const h = (tag, props = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach((c) => c !== null && c !== undefined && c !== false && el.append(c));
    return el;
  };
  const normalUrl = (u) => {
    u = String(u || '').trim();
    if (!u) return null;
    if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
    try { const x = new URL(u); return /\./.test(x.hostname) || x.hostname === 'localhost' ? x.href : null; } catch { return null; }
  };
  const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

  /* ---------------- Defaults (used until you change something) ---------------- */
  const DEFAULTS = {
    profile: { name: 'Lord Bismark', mark: '☥' },
    footer: '©{year} Markmix Digital.',
    quotes: [
      'Done is better than perfect.', 'Ship it, then make it better.', 'Small steps every day lead to big results.',
      'Systems beat motivation every time.', 'Consistency compounds.', 'Read the docs before the forums.',
      'Security is a habit, not a feature.', 'Least privilege, always.', 'Backups you never tested are hopes.',
      'Think long-term. Act today.', 'Linux: the freedom to create.', 'Learn it, build it, then teach it.',
    ],
    resources: [
      { title: '🌐 Web Development', links: [
        ['MDN Web Docs', 'https://developer.mozilla.org'], ['Astro Docs', 'https://docs.astro.build'], ['Supabase Docs', 'https://supabase.com/docs'],
        ['Vercel Docs', 'https://vercel.com/docs'], ['Can I Use', 'https://caniuse.com'], ['PageSpeed Insights', 'https://pagespeed.web.dev']] },
      { title: '🛡️ Cybersecurity', links: [
        ['TryHackMe', 'https://tryhackme.com'], ['PortSwigger Academy', 'https://portswigger.net/web-security'], ['OWASP Top 10', 'https://owasp.org/www-project-top-ten/'],
        ['CyberChef', 'https://gchq.github.io/CyberChef/'], ['Security Headers', 'https://securityheaders.com'], ['SSL Labs Test', 'https://www.ssllabs.com/ssltest/']] },
      { title: '🐧 Linux · EndeavourOS', links: [
        ['Arch Wiki', 'https://wiki.archlinux.org'], ['EndeavourOS Discovery', 'https://discovery.endeavouros.com'], ['EndeavourOS Forum', 'https://forum.endeavouros.com'],
        ['AUR', 'https://aur.archlinux.org'], ['explainshell', 'https://explainshell.com'], ['Linux Journey', 'https://linuxjourney.com']] },
      { title: '🚀 Build & Ship', links: [
        ['Render', 'https://dashboard.render.com'], ['Netlify', 'https://app.netlify.com'], ['Cloudflare Zero Trust', 'https://one.dash.cloudflare.com'],
        ['GitHub Student Pack', 'https://education.github.com/pack'], ['Regex101', 'https://regex101.com'], ['GitHub Trending', 'https://github.com/trending']] },
    ].map((c) => ({ title: c.title, links: c.links.map(([name, url]) => ({ name, url })) })),
    markmix: {
      services: [
        { name: 'Websites', text: 'Business sites, portfolios and landing pages with their own edit dashboard.' },
        { name: 'Web apps & tools', text: 'Booking systems, dashboards and customer portals.' },
        { name: 'Branding & design', text: 'Logos, flyers, business cards and print designs.' },
        { name: 'Tech consulting & IT', text: 'Domains, business email, security check-ups, setup.' },
      ],
      prices: [
        { name: 'Starter site', price: 'from GH₵ 1,200' }, { name: 'Business site', price: 'from GH₵ 3,000' },
        { name: 'Web app', price: 'from GH₵ 8,000' }, { name: 'Care plan', price: 'GH₵ 150 / month' }, { name: 'App support', price: 'GH₵ 500 / month' },
      ],
      links: [
        ['Website', 'https://markmix-digital.vercel.app'], ['Services page', 'https://markmix-digital.vercel.app/services'],
        ['Pricing page', 'https://markmix-digital.vercel.app/pricing'], ['Our work', 'https://markmix-digital.vercel.app/work'],
        ['Contact form', 'https://markmix-digital.vercel.app/contact'], ['Dashboard', 'https://ctrl.lordbismark.me/md'],
        ['GitHub', 'https://github.com/Markmix-Digital'],
      ].map(([name, url]) => ({ name, url })),
    },
    personal: [
      ['lordbismark.me', 'https://lordbismark.me'], ['CV', 'https://lordbismark.me/cv'], ['Projects', 'https://lordbismark.me/projects'],
      ['Site dashboard', 'https://ctrl.lordbismark.me'], ['MX Drive', 'https://lordbismark.me/mxdrive'],
      ['MXPass', 'https://github.com/onebismark/onebismark-mxpass'],
      ['Blacksky', 'https://blacksky.community/profile/did:plc:n2romueix7j5qqlc6n4263qv'], ['LinkedIn', 'https://www.linkedin.com/in/bismark-agyapong'],
    ].map(([name, url]) => ({ name, url })),
  };
  const DEFAULT_LINKS = [
    ['Gmail', 'https://mail.google.com', 'gmail'], ['Calendar', 'https://calendar.google.com', 'calendar'],
    ['Drive', 'https://drive.google.com', 'drive'], ['WhatsApp', 'https://web.whatsapp.com', 'whatsapp'],
    ['Blacksky', 'https://blacksky.community', 'sky'], ['YouTube', 'https://youtube.com', 'youtube'],
    ['Claude', 'https://claude.ai', 'claude'], ['GitHub', 'https://github.com/onebismark', 'github'],
    ['Vercel', 'https://vercel.com/dashboard', 'vercel'], ['Supabase', 'https://supabase.com/dashboard/projects', 'supabase'],
    ['Cloudflare', 'https://dash.cloudflare.com', 'cloudflare'], ['Resend', 'https://resend.com/emails', 'resend'],
    ['lordbismark.me', 'https://lordbismark.me', 'letters', '#6C63FF'], ['Markmix Digital', 'https://markmix-digital.vercel.app', 'letters', '#FF3366'],
    ['MX Drive', 'https://lordbismark.me/mxdrive', 'cloud'], ['My BioLink', 'https://lordbismark.bio.link', 'star'],
  ];
  const get = (key) => (S()[key] !== undefined && S()[key] !== null ? S()[key] : DEFAULTS[key]);

  /* ---------------- Icons ---------------- */
  function iconKey(link) {
    if (link.icon && link.icon !== 'auto') return link.icon;
    const host = hostOf(link.url);
    const hit = Object.entries(ICONS).find(([, v]) => v.host && (host === v.host || host.endsWith('.' + v.host)));
    return hit ? hit[0] : 'letters';
  }
  function letters(title) {
    const w = String(title).replace(/^https?:\/\//, '').split(/[\s.\-_/]+/).filter(Boolean);
    return ((w.length > 1 ? w[0][0] + w[1][0] : (w[0] || '?').slice(0, 2)) || '?').toUpperCase();
  }
  function iconInner(key, title) {
    const ic = ICONS[key];
    if (!ic) return h('span', { class: 'link-card__mono', text: letters(title) });
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('width', '26'); svg.setAttribute('height', '26'); svg.setAttribute('aria-hidden', 'true');
    if (ic.stroke) {
      svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', '#fff'); svg.setAttribute('stroke-width', '2');
      svg.setAttribute('stroke-linecap', 'round'); svg.setAttribute('stroke-linejoin', 'round');
      ic.stroke.forEach((d) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); svg.append(p); });
    } else {
      svg.setAttribute('fill', '#fff');
      const p = document.createElementNS(NS, 'path'); p.setAttribute('d', ic.d); svg.append(p);
    }
    return svg;
  }
  const brandColor = (key) => (ICONS[key] && ICONS[key].color) || '#6C63FF';

  /* ---------------- Edit mode ---------------- */
  const editing = () => document.body.classList.contains('editing');
  function setEditing(on) {
    document.body.classList.toggle('editing', on);
    $('#edit-toggle').setAttribute('aria-pressed', String(on));
    $('#edit-banner').hidden = !on;
    renderLinks();
  }
  $('#edit-toggle').addEventListener('click', () => setEditing(!editing()));
  $('#edit-done').addEventListener('click', () => setEditing(false));

  /* ---------------- Quick links ---------------- */
  const grid = $('#links-grid');
  const sorted = () => HP.state.links.slice().sort((a, b) => (a.sort || 0) - (b.sort || 0) || String(a.created_at).localeCompare(String(b.created_at)));

  function seedLinks() {
    if (HP.mode !== 'cloud' || S().seeded_links_v2) return;
    const have = new Set(HP.state.links.map((l) => l.url.replace(/\/$/, '')));
    const first = Math.min(0, ...HP.state.links.map((l) => l.sort || 0)) - DEFAULT_LINKS.length * 10 - 10;
    DEFAULT_LINKS.forEach(([title, url, icon, color], i) => {
      if (have.has(url.replace(/\/$/, ''))) return;
      HP.db.add('links', { title, url, icon, color: color || brandColor(icon), group_name: 'Quick links', sort: first + i * 10, clicks: 0 });
    });
    // Links that were only kept in this browser before saving existed.
    try {
      const old = JSON.parse(localStorage.getItem('custom_links') || '[]');
      old.forEach((l, i) => {
        const url = normalUrl(l.url);
        if (url && l.name && !have.has(url.replace(/\/$/, ''))) HP.db.add('links', { title: String(l.name).slice(0, 80), url, icon: 'auto', color: /^#[0-9a-f]{6}$/i.test(l.color) ? l.color : '#6C63FF', group_name: 'Quick links', sort: 5000 + i * 10, clicks: 0 });
      });
      localStorage.removeItem('custom_links');
    } catch {}
    HP.db.setting('seeded_links_v2', true);
  }

  function renderLinks() {
    const list = sorted();
    grid.replaceChildren(...list.map((l) => {
      const key = iconKey(l);
      const icon = h('span', { class: 'link-card__icon' }, iconInner(key, l.title));
      icon.style.background = /^#[0-9a-f]{6}$/i.test(l.color || '') ? l.color : brandColor(key);
      const a = h('a', { class: 'link-card', href: l.url, target: '_blank', rel: 'noopener', title: `${l.title} · ${hostOf(l.url)}` },
        icon, h('span', { class: 'link-card__label', text: l.title }));
      a.addEventListener('click', (e) => {
        if (editing()) { e.preventDefault(); openLink(l); return; }
        HP.db.update('links', l.id, { clicks: (l.clicks || 0) + 1 });
      });
      a.addEventListener('contextmenu', (e) => { e.preventDefault(); openLink(l); });
      return a;
    }), h('button', { class: 'link-card link-card--add', type: 'button', onclick: () => openLink(null) },
      h('span', { class: 'link-card__icon link-card__icon--ghost', text: '+' }), h('span', { class: 'link-card__label', text: 'Add link' })));
  }

  // Link editor
  const lm = { el: $('#modal-backdrop'), name: $('#modal-name'), url: $('#modal-url'), icon: $('#modal-icon'), color: $('#modal-color'), pos: $('#modal-pos') };
  let editingLink = null;
  let colorTouched = false;
  lm.icon.replaceChildren(
    h('option', { value: 'auto', text: 'Automatic' }),
    h('option', { value: 'letters', text: 'Letters' }),
    ...Object.entries(ICONS).sort((a, b) => a[1].label.localeCompare(b[1].label)).map(([k, v]) => h('option', { value: k, text: v.label })),
  );
  function preview() {
    const fake = { title: lm.name.value || 'Link', url: normalUrl(lm.url.value) || '', icon: lm.icon.value };
    const key = iconKey(fake);
    if (!colorTouched) lm.color.value = key === 'letters' ? (editingLink && editingLink.color) || '#6C63FF' : brandColor(key);
    const p = $('#lm-preview');
    p.replaceChildren(iconInner(key, fake.title));
    p.style.background = lm.color.value;
  }
  [lm.name, lm.url, lm.icon].forEach((el) => el.addEventListener('input', preview));
  lm.color.addEventListener('input', () => { colorTouched = true; preview(); });
  function openLink(l) {
    editingLink = l;
    colorTouched = Boolean(l);
    $('#link-modal-title').textContent = l ? 'Edit Quick Link' : 'Add Quick Link';
    $('#modal-save').textContent = l ? 'Save' : 'Add Link';
    $('#modal-delete').hidden = !l;
    lm.name.value = l ? l.title : '';
    lm.url.value = l ? l.url : '';
    lm.icon.value = l ? (l.icon || 'auto') : 'auto';
    if (!lm.icon.value) lm.icon.value = 'auto';
    lm.color.value = l && /^#[0-9a-f]{6}$/i.test(l.color || '') ? l.color : '#6C63FF';
    const n = sorted().length + (l ? 0 : 1);
    lm.pos.replaceChildren(...Array.from({ length: n }, (_, i) => h('option', { value: String(i), text: String(i + 1) })));
    lm.pos.value = String(l ? sorted().indexOf(l) : n - 1);
    preview();
    openModal(lm.el);
    setTimeout(() => lm.name.focus(), 60);
  }
  function placeAt(id, index) {
    const list = sorted().filter((x) => x.id !== id);
    const me = HP.state.links.find((x) => x.id === id);
    list.splice(Math.max(0, Math.min(index, list.length)), 0, me);
    list.forEach((x, i) => { if ((x.sort || 0) !== i * 10) HP.db.update('links', x.id, { sort: i * 10 }); });
  }
  $('#modal-save').addEventListener('click', () => {
    const title = lm.name.value.trim().slice(0, 80);
    const url = normalUrl(lm.url.value);
    if (!title) { lm.name.focus(); return; }
    if (!url) { lm.url.focus(); HP.toast('That address does not look right'); return; }
    const data = { title, url, icon: lm.icon.value || 'auto', color: lm.color.value };
    let id;
    if (editingLink) { HP.db.update('links', editingLink.id, data); id = editingLink.id; }
    else id = HP.db.add('links', { ...data, group_name: 'Quick links', sort: 1e6, clicks: 0 }).id;
    placeAt(id, Number(lm.pos.value));
    closeModal(lm.el);
    renderLinks();
  });
  $('#modal-delete').addEventListener('click', async () => {
    const l = editingLink;
    closeModal(lm.el);
    if (!l || !(await HP.confirm('Remove this link?', `"${l.title}" will be removed from your quick links.`, 'Remove'))) return;
    const gone = HP.db.remove('links', l.id);
    renderLinks();
    HP.toast('Link removed', { label: 'Undo', run: () => { HP.db.put('links', gone); renderLinks(); } });
  });
  $('#modal-cancel').addEventListener('click', () => closeModal(lm.el));
  [lm.name, lm.url].forEach((el) => el.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#modal-save').click(); }));

  $('#links-export').addEventListener('click', () => {
    const data = sorted().map((l) => ({ name: l.title, url: l.url, icon: l.icon || 'auto', color: l.color }));
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = h('a', { href: url, download: `workspace-links-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });
  $('#links-import').addEventListener('click', () => {
    const input = h('input', { type: 'file', accept: 'application/json' });
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        const list = Array.isArray(parsed) ? parsed : parsed.links;
        if (!Array.isArray(list)) throw new Error();
        const have = new Set(HP.state.links.map((l) => l.url));
        let added = 0;
        list.forEach((l, i) => {
          const title = String(l.name || l.title || '').trim().slice(0, 80);
          const url = normalUrl(l.url);
          if (!title || !url || have.has(url)) return;
          have.add(url);
          const icon = /^[a-z0-9-]{1,30}$/.test(l.icon || '') ? l.icon : 'auto';
          HP.db.add('links', { title, url, icon, color: /^#[0-9a-f]{6}$/i.test(l.color || '') ? l.color : '#6C63FF', group_name: 'Quick links', sort: 9000 + i * 10, clicks: 0 });
          added++;
        });
        renderLinks();
        HP.toast(added ? `Imported ${added} link${added === 1 ? '' : 's'}` : 'Nothing new to import');
      } catch { HP.toast('That file is not a links export'); }
    };
    input.click();
  });

  /* ---------------- Modals ---------------- */
  function openModal(m) { m.classList.add('open'); m.removeAttribute('aria-hidden'); }
  function closeModal(m) { m.classList.remove('open'); m.setAttribute('aria-hidden', 'true'); }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $$('.modal-backdrop.open').forEach((m) => { if (m.id !== 'confirm-modal') closeModal(m); }); });
  $$('#modal-backdrop, #list-modal').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m) closeModal(m); }));

  // A general editor for lists of rows (links, services, prices, sayings…)
  const listModal = $('#list-modal');
  let listCfg = null;
  function rowEl(fields, values) {
    const row = h('div', { class: 'list-row' });
    const inputs = h('div', { class: 'list-row__fields' }, fields.map((f) =>
      f.long
        ? h('textarea', { class: 'modal__input', rows: '2', placeholder: f.label, 'aria-label': f.label, 'data-key': f.key })
        : h('input', { class: 'modal__input', type: 'text', placeholder: f.label, 'aria-label': f.label, 'data-key': f.key, inputmode: f.url ? 'url' : null })));
    fields.forEach((f) => { inputs.querySelector(`[data-key="${f.key}"]`).value = values[f.key] || ''; });
    const tools = h('div', { class: 'list-row__tools' },
      h('button', { type: 'button', title: 'Move up', 'aria-label': 'Move up', text: '↑', onclick: () => row.previousElementSibling && row.parentNode.insertBefore(row, row.previousElementSibling) }),
      h('button', { type: 'button', title: 'Move down', 'aria-label': 'Move down', text: '↓', onclick: () => row.nextElementSibling && row.parentNode.insertBefore(row.nextElementSibling, row) }),
      h('button', { type: 'button', class: 'is-del', title: 'Remove', 'aria-label': 'Remove', text: '✕', onclick: () => row.remove() }));
    row.append(inputs, tools);
    return row;
  }
  function editList(cfg) {
    listCfg = cfg;
    $('#list-title').textContent = cfg.title;
    $('#list-hint').textContent = cfg.hint || '';
    $('#list-head-field').hidden = !cfg.head;
    if (cfg.head) { $('#list-head-label').textContent = cfg.head.label; $('#list-head').value = cfg.head.value || ''; }
    $('#list-remove').hidden = !cfg.onRemove;
    $('#list-add').hidden = cfg.single;
    $('#list-add').textContent = `+ Add ${cfg.noun || 'row'}`;
    $('#list-rows').replaceChildren(...cfg.rows.map((r) => rowEl(cfg.fields, r)));
    if (cfg.single) $$('#list-rows .list-row__tools').forEach((t) => t.remove());
    openModal(listModal);
  }
  $('#list-add').addEventListener('click', () => {
    const r = rowEl(listCfg.fields, {});
    $('#list-rows').append(r);
    r.querySelector('input, textarea').focus();
  });
  $('#list-cancel').addEventListener('click', () => closeModal(listModal));
  $('#list-remove').addEventListener('click', async () => {
    const cfg = listCfg;
    closeModal(listModal);
    if (await HP.confirm(cfg.removeTitle || 'Delete this?', cfg.removeText || 'This will be deleted.', 'Delete')) cfg.onRemove();
  });
  $('#list-save').addEventListener('click', () => {
    const rows = $$('#list-rows .list-row').map((row) => {
      const o = {};
      listCfg.fields.forEach((f) => {
        let v = row.querySelector(`[data-key="${f.key}"]`).value.trim();
        if (f.url) v = normalUrl(v) || '';
        o[f.key] = v.slice(0, f.max || 300);
      });
      return o;
    }).filter((o) => listCfg.fields.filter((f) => f.required !== false).every((f) => o[f.key]));
    const head = listCfg.head ? $('#list-head').value.trim().slice(0, 80) : null;
    listCfg.onSave(rows, head);
    closeModal(listModal);
    renderAll();
  });

  const LINK_FIELDS = [{ key: 'name', label: 'Name', max: 80 }, { key: 'url', label: 'Address', url: true, max: 2000 }];

  /* ---------------- Resources ---------------- */
  const pill = (label, onclick) => h('button', { class: 'edit-pill', type: 'button', text: label, onclick });
  const linkList = (links) => h('div', { class: 'category-links' }, links.map((l) => h('a', { href: l.url, target: '_blank', rel: 'noopener', text: l.name })));
  function renderResources() {
    const cats = get('resources');
    $('#resources-grid').replaceChildren(...cats.map((c, i) => h('div', { class: 'resource-category' },
      h('div', { class: 'category-title' }, h('span', { text: c.title }), pill('Edit', () => editCategory(i))),
      linkList(c.links))),
    h('button', { class: 'resource-category resource-add edit-only', type: 'button', text: '+ Add a group', onclick: () => editCategory(-1) }));
  }
  function editCategory(i) {
    const cats = clone(get('resources'));
    const cat = i >= 0 ? cats[i] : { title: '', links: [] };
    editList({
      title: i >= 0 ? 'Edit group' : 'New group', noun: 'link', head: { label: 'Group title (you can start it with an emoji)', value: cat.title },
      fields: LINK_FIELDS, rows: cat.links,
      onSave: (rows, head) => {
        const next = { title: head || 'Links', links: rows };
        if (i >= 0) cats[i] = next; else cats.push(next);
        HP.db.setting('resources', cats);
      },
      onRemove: i >= 0 ? () => { cats.splice(i, 1); HP.db.setting('resources', cats); renderAll(); } : null,
      removeTitle: 'Delete this group?', removeText: `"${cat.title}" and its links will be removed.`,
    });
  }

  /* ---------------- Markmix Digital tab ---------------- */
  function renderMarkmix() {
    const mm = get('markmix');
    const card = (title, editFn, body) => h('div', { class: 'resource-category' }, h('div', { class: 'category-title' }, h('span', { text: title }), pill('Edit', editFn)), body);
    $('#markmix-grid').replaceChildren(
      card('Services', editServices, h('div', { class: 'mm-list' }, (mm.services || []).map((x) => h('p', {}, h('b', { text: x.name }), x.text)))),
      card('Starting prices', editPrices, h('div', { class: 'mm-prices' }, (mm.prices || []).map((x) => h('p', {}, h('span', { text: x.name }), h('b', { text: x.price }))))),
      card('Markmix Digital', editMmLinks, linkList(mm.links || [])),
      card('Personal', editPersonal, linkList(get('personal'))),
    );
  }
  const saveMm = (part, rows) => { const mm = clone(get('markmix')); mm[part] = rows; HP.db.setting('markmix', mm); };
  const editServices = () => editList({ title: 'Services', noun: 'service', fields: [{ key: 'name', label: 'Service', max: 80 }, { key: 'text', label: 'Short description', long: true, required: false, max: 300 }], rows: get('markmix').services || [], onSave: (r) => saveMm('services', r) });
  const editPrices = () => editList({ title: 'Starting prices', noun: 'price', fields: [{ key: 'name', label: 'Package', max: 80 }, { key: 'price', label: 'Price, e.g. from GH₵ 1,200', max: 60 }], rows: get('markmix').prices || [], onSave: (r) => saveMm('prices', r) });
  const editMmLinks = () => editList({ title: 'Markmix Digital links', noun: 'link', fields: LINK_FIELDS, rows: get('markmix').links || [], onSave: (r) => saveMm('links', r) });
  const editPersonal = () => editList({ title: 'Personal links', noun: 'link', fields: LINK_FIELDS, rows: get('personal'), onSave: (r) => HP.db.setting('personal', r) });

  /* ---------------- Greeting, sayings, footer, sites ---------------- */
  function renderFooter() {
    const quotes = get('quotes');
    const now = new Date();
    const day = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 86400000);
    $('#quote-text').textContent = quotes.length ? quotes[day % quotes.length] : '';
    $('#footer-text').textContent = String(get('footer')).replace(/\{year\}/g, String(now.getFullYear()));
  }
  const editors = {
    profile: () => editList({
      title: 'Your name in the greeting', single: true, hint: 'Shown as "Good morning, [name] [mark]". Leave the mark empty for none.',
      fields: [{ key: 'name', label: 'Name', max: 40 }, { key: 'mark', label: 'Mark after the name, e.g. ☥', required: false, max: 4 }],
      rows: [get('profile')],
      onSave: (r) => { HP.db.setting('profile', r[0] || DEFAULTS.profile); document.dispatchEvent(new Event('hp:profile')); },
    }),
    quotes: () => editList({ title: 'Footer sayings', noun: 'saying', hint: 'One is shown each day, in turn.', fields: [{ key: 't', label: 'Saying', max: 120 }], rows: get('quotes').map((t) => ({ t })), onSave: (r) => HP.db.setting('quotes', r.map((x) => x.t)) }),
    footer: () => editList({ title: 'Footer text', single: true, hint: 'Write {year} where the current year should go.', fields: [{ key: 't', label: 'Footer text', max: 80 }], rows: [{ t: get('footer') }], onSave: (r) => HP.db.setting('footer', (r[0] && r[0].t) || DEFAULTS.footer) }),
    sites: async () => {
      let rows = Array.isArray(S().sites) && S().sites.length ? S().sites : null;
      if (!rows) { try { rows = (await HP.api('GET', null, '/api/status')).sites.map(({ name, url }) => ({ name, url })); } catch { rows = []; } }
      editList({ title: 'Sites to check', noun: 'site', hint: 'Only https:// addresses can be checked.', fields: LINK_FIELDS, rows, onSave: (r) => { HP.db.setting('sites', r.filter((x) => x.url.startsWith('https://'))); setTimeout(() => $('#status-refresh').click(), 1500); } });
    },
    'links-help': () => HP.toast('Tap any quick link to edit, move or remove it'),
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.edit-pill[data-edit]');
    if (b && editors[b.dataset.edit]) editors[b.dataset.edit]();
  });


  /* ---------------- Lock screen ---------------- */
  const LOCK_DEFAULTS = { avatarText: 'LB', image: '', title: '', subtitle: 'Enter your passphrase to open your workspace', footer: 'Private · you stay signed in on this device until you log out' };
  const lockModal = $('#lock-modal');
  let lockDraft = null;
  const greetNow = () => { const hr = new Date().getHours(); return hr < 5 ? 'Working late?' : hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening'; };
  const kind = () => (lockModal.querySelector('input[name="le-kind"]:checked') || {}).value;
  function lockPreview() {
    const av = $('#le-avatar');
    av.replaceChildren();
    av.classList.toggle('has-img', kind() === 'image' && Boolean(lockDraft.image));
    av.hidden = kind() === 'none' || (kind() === 'text' && !$('#le-text').value.trim());
    if (kind() === 'image' && lockDraft.image) av.append(h('img', { src: lockDraft.image, alt: '' }));
    else av.textContent = kind() === 'image' ? '?' : $('#le-text').value.trim().toUpperCase();
    $('#le-title-prev').textContent = $('#le-title').value.trim() || greetNow();
    $('#le-sub-prev').textContent = $('#le-sub').value.trim();
    $('#le-text-field').hidden = kind() !== 'text';
    $('#le-image-field').hidden = kind() !== 'image';
    $('#le-pic-note').textContent = lockDraft.image ? 'Picture ready. Choose another to replace it.' : 'Square photos look best. It is made small before saving.';
  }
  function fillLock(v) {
    lockDraft = { ...LOCK_DEFAULTS, ...v };
    const k = lockDraft.image ? 'image' : lockDraft.avatarText ? 'text' : 'none';
    lockModal.querySelector(`input[name="le-kind"][value="${k}"]`).checked = true;
    $('#le-text').value = lockDraft.avatarText || '';
    $('#le-title').value = lockDraft.title || '';
    $('#le-sub').value = lockDraft.subtitle || '';
    $('#le-foot').value = lockDraft.footer || '';
    lockPreview();
  }
  $('#edit-lock').addEventListener('click', () => { fillLock(S().lock || {}); openModal(lockModal); });
  lockModal.addEventListener('input', lockPreview);
  lockModal.addEventListener('change', lockPreview);
  lockModal.addEventListener('click', (e) => { if (e.target === lockModal) closeModal(lockModal); });
  $('#le-pick').addEventListener('click', () => $('#le-file').click());
  $('#le-file').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const bmp = await createImageBitmap(file);
      const size = 192;
      const side = Math.min(bmp.width, bmp.height);
      const cv = document.createElement('canvas');
      cv.width = cv.height = size;
      cv.getContext('2d').drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, size, size);
      let q = 0.85, url = cv.toDataURL('image/jpeg', q);
      while (url.length > 45000 && q > 0.4) { q -= 0.1; url = cv.toDataURL('image/jpeg', q); }
      if (url.length > 45000) throw new Error('too big');
      lockDraft.image = url;
      lockPreview();
    } catch { HP.toast('That picture could not be used. Try a JPG or PNG photo.'); }
  });
  $('#le-cancel').addEventListener('click', () => closeModal(lockModal));
  $('#le-reset').addEventListener('click', () => fillLock({}));
  $('#le-save').addEventListener('click', () => {
    const k = kind();
    const v = {
      avatarText: k === 'text' ? $('#le-text').value.trim().toUpperCase().slice(0, 3) : '',
      image: k === 'image' ? lockDraft.image || '' : '',
      title: $('#le-title').value.trim().slice(0, 60),
      subtitle: $('#le-sub').value.trim().slice(0, 120),
      footer: $('#le-foot').value.trim().slice(0, 120),
    };
    if (k === 'image' && !v.image) { HP.toast('Choose a picture first'); return; }
    HP.db.setting('lock', v);
    try { localStorage.setItem('hp:lock', JSON.stringify(v)); } catch {}
    closeModal(lockModal);
    HP.toast('Lock screen saved');
  });

  /* ---------------- Start ---------------- */
  function renderAll() {
    renderLinks();
    renderResources();
    renderMarkmix();
    renderFooter();
  }
  HP.onChange(() => { seedLinks(); renderAll(); });
  renderAll();
})();
