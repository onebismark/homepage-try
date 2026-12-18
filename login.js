(function () {
  'use strict';
  var t = document.getElementById('t');
  function tick() {
    var d = new Date(), h = d.getHours() % 12 || 12;
    t.textContent = String(h).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  tick(); setInterval(tick, 10000);

  var f = document.getElementById('f'), p = document.getElementById('p'), e = document.getElementById('e'), b = document.getElementById('b'), s = document.getElementById('s');
  s.addEventListener('click', function () {
    var show = p.type === 'password';
    p.type = show ? 'text' : 'password';
    s.textContent = show ? 'Hide' : 'Show';
    s.setAttribute('aria-pressed', String(show));
    p.focus();
  });

  function next() {
    var n = new URLSearchParams(location.search).get('next') || '/';
    return /^\/(?!\/)[^\s\\]*$/.test(n) && n.indexOf('/login') !== 0 ? n : '/';
  }

  f.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (!p.value) return;
    e.textContent = '';
    b.disabled = true; b.textContent = 'Checking…';
    fetch('/api/login', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ passphrase: p.value }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (r) {
        if (r.ok) { b.textContent = 'Opening…'; location.replace(next()); return; }
        e.textContent = r.d.error || 'Could not sign in. Try again.';
        p.select();
        b.disabled = false; b.textContent = 'Unlock';
      })
      .catch(function () { e.textContent = 'No connection. Check your internet and try again.'; b.disabled = false; b.textContent = 'Unlock'; });
  });
})();
