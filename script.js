(function() {
  'use strict';

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => ctx.querySelectorAll(sel);
  const pad = n => String(n).padStart(2, '0');

  const isTypingTarget = el => {
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.isContentEditable);
  };

  const debounce = (fn, delay) => {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  };

  const store = {
    get: key => {
      try {
        return JSON.parse(localStorage.getItem(key));
      } catch {
        return null;
      }
    },
    set: (key, val) => {
      try {
        localStorage.setItem(key, JSON.stringify(val));
      } catch {}
    },
    session: {
      get: key => {
        try {
          return JSON.parse(sessionStorage.getItem(key));
        } catch {
          return null;
        }
      },
      set: (key, val) => {
        try {
          sessionStorage.setItem(key, JSON.stringify(val));
        } catch {}
      }
    }
  };

  // ========== DETECT TIME OF DAY FOR DYNAMIC BACKGROUND ==========
  function updateTimeOfDay() {
    const h24 = new Date().getHours();
    let timeOfDay = '';
    if (h24 >= 5 && h24 < 12) timeOfDay = 'morning';
    else if (h24 >= 12 && h24 < 17) timeOfDay = 'afternoon';
    else if (h24 >= 17 && h24 < 21) timeOfDay = 'evening';
    else timeOfDay = 'night';
    document.body.setAttribute('data-time', timeOfDay);
  }
  updateTimeOfDay();
  setInterval(updateTimeOfDay, 60000);

  // ========== STATUS BAR (only what this device can really report) ==========
  // Network: online or offline works in every browser. The kind of connection (Wi-Fi or
  // mobile data) is shown only when the browser shares it (mostly Chrome on Android).
  // Battery: only browsers that share it (Chrome, Edge, Opera, Samsung Internet); hidden
  // elsewhere and on computers without a battery.
  (function() {
    const netEl = $('#net-status');
    const batteryStat = $('#stat-battery');
    const batteryEl = $('#battery-status');
    const KINDS = { wifi: 'Wi-Fi', cellular: 'Mobile data', ethernet: 'Cable', bluetooth: 'Bluetooth', wimax: 'WiMAX' };

    function updateNet() {
      if (!netEl) return;
      if (!navigator.onLine) { netEl.textContent = 'Offline'; netEl.dataset.state = 'off'; return; }
      const kind = navigator.connection && KINDS[navigator.connection.type];
      netEl.textContent = kind ? `Online · ${kind}` : 'Online';
      netEl.dataset.state = 'on';
    }
    window.addEventListener('online', updateNet);
    window.addEventListener('offline', updateNet);
    if (navigator.connection && navigator.connection.addEventListener) navigator.connection.addEventListener('change', updateNet);
    updateNet();

    if ('getBattery' in navigator && batteryStat) {
      navigator.getBattery().then(b => {
        const show = () => {
          // Computers without a battery report "full, charging, 0 s to full": hide that.
          const noBattery = b.level === 1 && b.charging && b.chargingTime === 0;
          batteryStat.hidden = noBattery;
          batteryEl.textContent = `${Math.round(b.level * 100)}%${b.charging ? ' · charging' : ''}`;
        };
        show();
        ['levelchange', 'chargingchange', 'chargingtimechange'].forEach(ev => b.addEventListener(ev, show));
      }).catch(() => {});
    }
  })();

  // ========== FOCUS MODE (Alt + Shift + F) ==========
  (function() {
    const focusBtn = $('#focus-toggle');
    const focusModeKey = 'focus_mode';

    function setFocusMode(enabled) {
      if (enabled) {
        document.body.classList.add('focus-mode');
        store.set(focusModeKey, true);
        if (focusBtn) focusBtn.style.background = 'var(--accent-dim)';
      } else {
        document.body.classList.remove('focus-mode');
        store.set(focusModeKey, false);
        if (focusBtn) focusBtn.style.background = '';
      }
    }

    function toggleFocusMode() {
      setFocusMode(!document.body.classList.contains('focus-mode'));
    }

    if (focusBtn) {
      focusBtn.addEventListener('click', toggleFocusMode);
    }

    const savedFocusMode = store.get(focusModeKey);
    if (savedFocusMode) {
      setFocusMode(true);
    }

    document.addEventListener('keydown', e => {
      if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        toggleFocusMode();
      }
    });
  })();

  // ========== FULLSCREEN MODE (Alt + Shift + Enter) ==========
  (function() {
    const fullscreenBtn = $('#fullscreen-toggle');

    function toggleFullscreen() {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(err => {
          console.warn(`Fullscreen error: ${err.message}`);
        });
      } else {
        document.exitFullscreen();
      }
    }

    if (fullscreenBtn) {
      fullscreenBtn.addEventListener('click', toggleFullscreen);
    }

    document.addEventListener('keydown', e => {
      if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && e.key === 'Enter') {
        e.preventDefault();
        toggleFullscreen();
      }
    });

    document.addEventListener('fullscreenchange', () => {
      if (fullscreenBtn) {
        if (document.fullscreenElement) {
          fullscreenBtn.style.background = 'var(--accent-dim)';
        } else {
          fullscreenBtn.style.background = '';
        }
      }
    });
  })();

  // ========== ACCURATE TIMEZONE-AWARE CLOCK ==========
  (function() {
    const timeEl = $('#clock-time');
    const secsEl = $('#clock-seconds');
    const ampmEl = $('#clock-ampm');
    const greetEl = $('#greeting');
    const dateEl = $('#date-display');
    const timezoneEl = $('#timezone-info');

    if (!timeEl) return;

    const userTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const timezoneShort = userTimezone.split('/').pop().replace('_', ' ');

    let lastMin = -1;

    function update() {
      const now = new Date();
      const h24 = now.getHours();
      const h12 = h24 % 12 || 12;
      const m = now.getMinutes();
      const s = now.getSeconds();

      if (secsEl) secsEl.textContent = pad(s);

      if (m !== lastMin) {
        lastMin = m;
        if (timeEl) timeEl.textContent = `${pad(h12)}:${pad(m)}`;
        if (ampmEl) ampmEl.textContent = h24 < 12 ? 'AM' : 'PM';

        if (timezoneEl) {
          const formattedTime = now.toLocaleTimeString('en-US', {
            timeZone: userTimezone,
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
          });
          timezoneEl.textContent = `${timezoneShort} • ${formattedTime}`;
        }

        if (greetEl) {
          let greeting = h24 < 5 ? 'Good night' : h24 < 12 ? 'Good morning' : h24 < 17 ? 'Good afternoon' : h24 < 21 ? 'Good evening' : 'Good night';
          const p = (window.HP && HP.state.settings.profile) || {};
          greetEl.textContent = `${greeting}, ${p.name || 'Lord Bismark'}${p.mark === '' ? '' : ' ' + (p.mark || '☥')}`;
        }

        if (dateEl) {
          const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
          const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
          dateEl.textContent = `${days[now.getDay()]}, ${months[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()}`;
        }
      }
    }

    update();
    setInterval(update, 1000);
    const refresh = () => { lastMin = -1; update(); };
    document.addEventListener('hp:profile', refresh);
    if (window.HP) HP.onChange(refresh);
  })();

  // ========== LAZY LOAD WEATHER (No permission - uses IP) ==========
  setTimeout(() => {
    const weatherEl = $('#weather-text');
    if (!weatherEl) return;

    const cached = store.get('weather');
    if (cached && typeof cached.text === 'string' && !cached.text.includes('<') && Date.now() - cached.ts < 30 * 60 * 1000) {
      weatherEl.textContent = cached.text;
      return;
    }

    fetch('https://wttr.in?format=%t+%C&lang=en', { signal: AbortSignal.timeout(5000) })
      .then(r => r.text())
      .then(text => {
        const clean = text.trim().replace(/\s+/g, ' ');
        if (!clean || clean.includes('<') || clean.length > 60) {
          weatherEl.textContent = '—';
          return;
        }
        weatherEl.textContent = clean;
        store.set('weather', { text: clean, ts: Date.now() });
      })
      .catch(() => { weatherEl.textContent = '—'; });
  }, 100);

  // ========== STATE PRESERVATION ==========
  (function initStatePreservation() {
    window.addEventListener('beforeunload', () => {
      store.session.set('workspace_scroll', window.scrollY);
      const searchInput = $('#search-input');
      if (searchInput && searchInput.value.trim()) {
        store.session.set('workspace_search', searchInput.value.trim());
      }
    });

    const savedScroll = store.session.get('workspace_scroll');
    if (savedScroll && savedScroll > 0) {
      setTimeout(() => {
        window.scrollTo({ top: savedScroll, behavior: 'instant' });
        store.session.set('workspace_scroll', null);
      }, 50);
    }

    const savedSearch = store.session.get('workspace_search');
    if (savedSearch) {
      const searchInput = $('#search-input');
      if (searchInput) {
        setTimeout(() => {
          searchInput.value = savedSearch;
          store.session.set('workspace_search', null);
        }, 100);
      }
    }
  })();

  // ========== AURORA BACKGROUND (light on the device) ==========
  // Drawn on a small canvas (a quarter of the screen size) that the browser stretches to
  // full screen. The blobs are soft anyway, so it looks the same but costs a fraction.
  // Runs at about 24 frames a second, pauses when the tab is hidden, and stays still for
  // "reduce motion".
  (function() {
    const canvas = $('#aurora');
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;
    const SCALE = 0.25;
    const FRAME_MS = 1000 / 24;
    const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const lowEnd = (navigator.deviceMemory && navigator.deviceMemory < 4) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency < 4);
    const COLORS = lowEnd ? [[108, 99, 255], [60, 120, 255]] : [[108, 99, 255], [60, 120, 255], [140, 80, 255], [30, 180, 200]];
    let W, H, blobs, raf = null, last = 0;

    function resize() {
      W = canvas.width = Math.max(1, Math.round(window.innerWidth * SCALE));
      H = canvas.height = Math.max(1, Math.round(window.innerHeight * SCALE));
      blobs = COLORS.map(color => ({
        x: Math.random() * W, y: Math.random() * H,
        r: Math.min(W, H) * (0.35 + Math.random() * 0.3),
        vx: (Math.random() - 0.5) * 0.18 * SCALE * 2.5,
        vy: (Math.random() - 0.5) * 0.14 * SCALE * 2.5,
        color,
      }));
      draw(performance.now(), true);
    }

    function draw(ts, force) {
      if (!force && ts - last < FRAME_MS) { raf = requestAnimationFrame(draw); return; }
      last = ts;
      ctx.clearRect(0, 0, W, H);
      for (const b of blobs) {
        if (!still) {
          b.x += b.vx + Math.sin(ts * 0.0004 + b.r) * 0.03;
          b.y += b.vy + Math.cos(ts * 0.0003 + b.r) * 0.025;
          if (b.x < -b.r) b.x = W + b.r;
          if (b.x > W + b.r) b.x = -b.r;
          if (b.y < -b.r) b.y = H + b.r;
          if (b.y > H + b.r) b.y = -b.r;
        }
        const [r, g, bl] = b.color;
        const grad = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        grad.addColorStop(0, `rgba(${r},${g},${bl},0.15)`);
        grad.addColorStop(0.5, `rgba(${r},${g},${bl},0.06)`);
        grad.addColorStop(1, `rgba(${r},${g},${bl},0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
      }
      if (!force && !still) raf = requestAnimationFrame(draw);
    }

    function start() { if (!raf && !still) raf = requestAnimationFrame(draw); }
    function stop() { if (raf) { cancelAnimationFrame(raf); raf = null; } }
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
    window.addEventListener('resize', debounce(resize, 200));
    resize();
    start();
  })();

  // ========== MOST VISITED (saved to your account) ==========
  const safeUrl = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; } };
  const mostVisited = (function() {
    const grid = $('#most-visited-grid');
    const clearBtn = $('#most-visited-clear');
    let visits = (store.get('most_visited') || []).filter(v => v && safeUrl(v.url));
    const saveRemote = debounce(() => window.HP && HP.db.setting('most_visited', visits), 1500);

    function render() {
      if (!grid) return;
      if (!visits.length) {
        grid.innerHTML = '<div class="most-visited-empty">Click links to build your most visited list</div>';
        return;
      }
      grid.replaceChildren(...visits.map(v => {
        const a = document.createElement('a');
        a.className = 'most-visited-item';
        a.href = v.url; a.target = '_blank'; a.rel = 'noopener';
        a.textContent = '⭐ ' + (v.label || new URL(v.url).hostname);
        a.addEventListener('click', () => track(v.url, v.label));
        return a;
      }));
    }
    function track(url, label) {
      url = safeUrl(url);
      if (!url) return;
      const hit = visits.find(v => v.url === url);
      if (hit) { hit.count++; hit.lastVisited = Date.now(); if (label) hit.label = label; }
      else visits.push({ url, label, count: 1, lastVisited: Date.now() });
      visits.sort((a, b) => b.count - a.count);
      visits = visits.slice(0, 8);
      store.set('most_visited', visits);
      saveRemote();
      render();
    }
    if (clearBtn) clearBtn.addEventListener('click', async () => {
      if (!visits.length) return;
      if (!(await HP.confirm('Reset most visited?', 'The most visited list will start again from empty.', 'Reset'))) return;
      visits = []; store.set('most_visited', []); HP.db.setting('most_visited', []); render();
    });
    // Count clicks on any quick link (built-in or yours) and resource link.
    document.addEventListener('click', e => {
      const a = e.target.closest('.link-card[href], .category-links a[href]');
      if (!a || a.id === 'add-link-btn' || document.body.classList.contains('editing')) return;
      const label = a.querySelector('.link-card__label')?.textContent || a.textContent.trim();
      setTimeout(() => track(a.href, label), 10);
    });
    render();
    return {
      fromServer(list) {
        if (!Array.isArray(list)) return;
        visits = list.filter(v => v && safeUrl(v.url)).slice(0, 8);
        store.set('most_visited', visits);
        render();
      },
    };
  })();

  if (window.HP) HP.onChange(() => mostVisited.fromServer(HP.state.settings.most_visited));

  // ========== SEARCH ==========
  (function() {
    const input = $('#search-input');
    const submit = $('#search-submit');
    const clearBtn = $('#search-clear');
    const engineBtn = $('#engine-btn');
    const engineMenu = $('#engine-menu');
    const engineOpts = document.querySelectorAll('#engine-menu .engine-opt');
    if (!input || !submit) return;

    let currentUrl = 'https://www.google.com/search?q=';
    let currentName = 'Google';

    function applyEngine(saved) {
      if (!saved || typeof saved.url !== 'string') return;
      const opt = [...engineOpts].find(o => o.dataset.url === saved.url || o.dataset.name === saved.name);
      if (!opt) return;
      currentUrl = opt.dataset.url;
      currentName = opt.dataset.name;
      engineOpts.forEach(o => o.classList.toggle('active', o === opt));
      input.placeholder = `Search with ${currentName}…`;
    }
    applyEngine(store.get('engine'));
    // The choice is saved to your account, so every device uses the same engine.
    if (window.HP) HP.onChange(() => {
      const s = HP.state.settings.engine;
      if (s && s.url !== currentUrl) { applyEngine(s); store.set('engine', { url: currentUrl, name: currentName }); }
    });

    // Type !shortcut anywhere in the search, e.g. "!gh astro" or "astro !aw".
    const BANGS = {
      g: 'https://www.google.com/search?q=', d: 'https://duckduckgo.com/?q=', b: 'https://www.bing.com/search?q=',
      br: 'https://search.brave.com/search?q=', p: 'https://www.perplexity.ai/search?q=',
      gh: 'https://github.com/search?type=repositories&q=', aw: 'https://wiki.archlinux.org/index.php?search=',
      aur: 'https://aur.archlinux.org/packages?K=', yt: 'https://www.youtube.com/results?search_query=',
      w: 'https://en.wikipedia.org/w/index.php?search=', mdn: 'https://developer.mozilla.org/en-US/search?q=',
      npm: 'https://www.npmjs.com/search?q=', so: 'https://stackoverflow.com/search?q=',
      cve: 'https://nvd.nist.gov/vuln/search/results?form_type=Basic&results_type=overview&query=',
      m: 'https://www.google.com/maps/search/', tr: 'https://translate.google.com/?sl=auto&tl=en&text=',
      c: 'https://claude.ai/new?q=',
    };
    function destination(q) {
      if (!/\s/.test(q)) {
        if (/^https?:\/\/\S+$/i.test(q)) return q;
        if (/^(localhost|127\.0\.0\.1)(:\d+)?(\/\S*)?$/i.test(q)) return 'http://' + q;
        if (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(:\d+)?([/?#]\S*)?$/i.test(q)) return 'https://' + q;
      }
      const m = q.match(/(?:^|\s)!([a-z]+)(?=\s|$)/i);
      if (m && BANGS[m[1].toLowerCase()]) {
        const base = BANGS[m[1].toLowerCase()];
        const rest = q.replace(m[0], ' ').trim();
        return rest ? base + encodeURIComponent(rest) : new URL(base).origin;
      }
      return currentUrl + encodeURIComponent(q);
    }

    function doSearch(newTab) {
      const q = input.value.trim();
      if (!q) return;
      const dest = destination(q);
      if (newTab) { window.open(dest, '_blank', 'noopener'); return; }
      store.session.set('workspace_scroll', window.scrollY);
      store.session.set('workspace_search', q);
      if (window.LoadBar) LoadBar.navigate();
      window.location.href = dest;
    }

    submit.addEventListener('click', e => doSearch(e.ctrlKey || e.metaKey));
    input.addEventListener('keydown', e => { if (e.key === 'Enter') doSearch(e.ctrlKey || e.metaKey); });

    if (clearBtn) {
      clearBtn.style.opacity = '1';
      clearBtn.style.visibility = 'visible';
      clearBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        input.value = '';
        input.focus();
      });
    }

    document.addEventListener('keydown', e => {
      if (!isTypingTarget(e.target) && !e.altKey && !e.ctrlKey && !e.metaKey && e.key === '/') {
        e.preventDefault();
        input.focus();
        input.select();
      }
      if (e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        input.focus();
        input.select();
      }
    });

    if (engineBtn && engineMenu) {
      let menuOpen = false;
      engineBtn.addEventListener('click', e => {
        e.stopPropagation();
        menuOpen = !menuOpen;
        engineMenu.classList.toggle('open', menuOpen);
      });

      engineOpts.forEach(opt => {
        opt.addEventListener('click', () => {
          currentUrl = opt.dataset.url;
          currentName = opt.dataset.name;
          engineOpts.forEach(o => o.classList.toggle('active', o === opt));
          store.set('engine', { url: currentUrl, name: currentName });
          if (window.HP) HP.db.setting('engine', { url: currentUrl, name: currentName });
          input.placeholder = `Search with ${currentName}…`;
          menuOpen = false;
          engineMenu.classList.remove('open');
          input.focus();
        });
      });

      document.addEventListener('click', e => {
        if (menuOpen && !engineMenu.contains(e.target) && e.target !== engineBtn) {
          menuOpen = false;
          engineMenu.classList.remove('open');
        }
      });
    }
  })();

  // ========== DARK MODE TOGGLE ==========
  (function() {
    const themeToggle = $('#theme-toggle');
    if (!themeToggle) return;

    const savedTheme = store.get('theme');
    if (savedTheme === 'light') {
      document.body.setAttribute('data-theme', 'light');
      themeToggle.textContent = '☀️';
    } else {
      themeToggle.textContent = '🌙';
    }

    themeToggle.addEventListener('click', () => {
      const isLight = document.body.getAttribute('data-theme') === 'light';
      if (isLight) {
        document.body.removeAttribute('data-theme');
        store.set('theme', 'dark');
        themeToggle.textContent = '🌙';
      } else {
        document.body.setAttribute('data-theme', 'light');
        store.set('theme', 'light');
        themeToggle.textContent = '☀️';
      }
    });
  })();

  // ========== HELP MODAL ==========
  (function() {
    const helpToggle = $('#help-toggle');
    const helpModal = $('#help-modal');
    const helpClose = $('#help-close');

    if (!helpToggle || !helpModal) return;

    function openHelp() {
      helpModal.classList.add('open');
      helpModal.removeAttribute('aria-hidden');
    }

    function closeHelp() {
      helpModal.classList.remove('open');
      helpModal.setAttribute('aria-hidden', 'true');
    }

    helpToggle.addEventListener('click', openHelp);
    if (helpClose) helpClose.addEventListener('click', closeHelp);
    helpModal.addEventListener('click', e => { if (e.target === helpModal) closeHelp(); });

    document.addEventListener('keydown', e => {
      if (!isTypingTarget(e.target) && !e.altKey && !e.ctrlKey && !e.metaKey && e.key === '?') {
        e.preventDefault();
        openHelp();
      }
      if (e.key === 'Escape' && helpModal.classList.contains('open')) {
        closeHelp();
      }
    });
  })();

  // ========== DOUBLE CLICK TO TOP ==========
  (function() {
    document.body.addEventListener('dblclick', (e) => {
      if (e.target === document.body || e.target.classList?.contains('page-wrapper') || e.target === document.documentElement) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  })();

})();
