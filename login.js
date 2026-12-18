(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function tick() {
    var d = new Date(), h = d.getHours();
    $('t').textContent = String(h % 12 || 12) + ':' + String(d.getMinutes()).padStart(2, '0');
    $('d').textContent = days[d.getDay()] + ', ' + d.getDate() + ' ' + months[d.getMonth()];
    $('hello').textContent = (look && look.title) || (h < 5 ? 'Working late?' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');
  }
  // Your own look for this screen (set in edit mode on the homepage).
  var look = null;
  try { look = JSON.parse(localStorage.getItem('hp:lock') || 'null'); } catch (err) {}
  function apply(v) {
    if (!v) return;
    look = v;
    var av = $('av');
    av.replaceChildren();
    if (v.image) {
      var img = document.createElement('img');
      img.src = v.image; img.alt = '';
      av.appendChild(img); av.classList.add('has-img');
    } else {
      av.textContent = v.avatarText || ''; av.classList.remove('has-img');
      av.style.display = v.avatarText ? '' : 'none';
    }
    $('sub').textContent = v.subtitle || '';
    $('foot').textContent = v.footer || '';
    tick();
  }
  apply(look);
  fetch('/api/lock', { credentials: 'same-origin', cache: 'no-store' })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (v) { if (v) { apply(v); try { localStorage.setItem('hp:lock', JSON.stringify(v)); } catch (err) {} } })
    .catch(function () {});

  tick(); setInterval(tick, 5000);

  // Soft moving background, drawn small and slow so it costs almost nothing.
  (function () {
    var c = $('aurora'), ctx = c && c.getContext('2d');
    if (!ctx) return;
    var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var blobs = [], W, H, last = 0;
    var cols = [[108, 99, 255], [60, 120, 255], [140, 80, 255], [30, 180, 200]];
    function size() {
      W = c.width = Math.max(1, Math.round(innerWidth / 4)); H = c.height = Math.max(1, Math.round(innerHeight / 4));
      blobs = cols.map(function (col) { return { x: Math.random() * W, y: Math.random() * H, r: Math.min(W, H) * (0.45 + Math.random() * 0.3), vx: (Math.random() - 0.5) * 0.12, vy: (Math.random() - 0.5) * 0.1, col: col }; });
      draw(0, true);
    }
    function draw(ts, once) {
      if (!once && ts - last < 42) { requestAnimationFrame(draw); return; }
      last = ts; ctx.clearRect(0, 0, W, H);
      blobs.forEach(function (b) {
        if (!still) { b.x += b.vx; b.y += b.vy; if (b.x < -b.r) b.x = W + b.r; if (b.x > W + b.r) b.x = -b.r; if (b.y < -b.r) b.y = H + b.r; if (b.y > H + b.r) b.y = -b.r; }
        var g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        g.addColorStop(0, 'rgba(' + b.col + ',0.22)'); g.addColorStop(0.5, 'rgba(' + b.col + ',0.08)'); g.addColorStop(1, 'rgba(' + b.col + ',0)');
        ctx.fillStyle = g; ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
      });
      if (!once && !still && !document.hidden) requestAnimationFrame(draw);
    }
    addEventListener('resize', size);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && !still) requestAnimationFrame(draw); });
    size(); if (!still) requestAnimationFrame(draw);
  })();

  var f = $('f'), p = $('p'), e = $('e'), b = $('b'), s = $('s');
  setTimeout(function () { p.focus(); }, 300);
  s.addEventListener('click', function () {
    var show = p.type === 'password';
    p.type = show ? 'text' : 'password';
    s.setAttribute('aria-pressed', String(show));
    s.setAttribute('aria-label', show ? 'Hide passphrase' : 'Show passphrase');
    p.focus();
  });
  function next() {
    var n = new URLSearchParams(location.search).get('next') || '/';
    return /^\/(?!\/)[^\s\\]*$/.test(n) && n.indexOf('/login') !== 0 ? n : '/';
  }
  function fail(msg) {
    e.textContent = msg;
    f.classList.remove('shake'); void f.offsetWidth; f.classList.add('shake');
    b.disabled = false; b.classList.remove('busy');
    p.select();
  }
  f.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (!p.value) { p.focus(); return; }
    e.textContent = '';
    b.disabled = true; b.classList.add('busy');
    fetch('/api/login', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ passphrase: p.value }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (r) {
        if (r.ok) { if (window.LoadBar) LoadBar.navigate(); location.replace(next()); return; }
        fail(r.d.error || 'Could not sign in. Try again.');
      })
      .catch(function () { fail('No connection. Check your internet and try again.'); });
  });
})();
