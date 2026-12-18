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

  // ========== DYNAMIC COPYRIGHT YEAR ==========
  (function() {
    const yearSpan = $('#copyright-year');
    if (yearSpan) {
      yearSpan.textContent = new Date().getFullYear();
    }
  })();

  // ========== SYSTEM MONITOR (No permissions needed) ==========
  (function() {
    const ramEl = $('#ram-usage');
    const batteryEl = $('#battery-status');
    const connectionEl = $('#connection-status');

    function updateRAM() {
      if (performance.memory) {
        const usedMB = Math.round(performance.memory.usedJSHeapSize / 1048576);
        const limitMB = Math.round(performance.memory.jsHeapSizeLimit / 1048576);
        ramEl.textContent = `${usedMB}MB / ${limitMB}MB`;
      } else {
        ramEl.textContent = 'N/A';
      }
    }

    function updateBattery() {
      if ('getBattery' in navigator) {
        navigator.getBattery().then(battery => {
          const level = Math.round(battery.level * 100);
          const charging = battery.charging ? '⚡' : '🔋';
          batteryEl.textContent = `${charging} ${level}%`;

          battery.addEventListener('levelchange', () => {
            const newLevel = Math.round(battery.level * 100);
            batteryEl.textContent = `${battery.charging ? '⚡' : '🔋'} ${newLevel}%`;
          });
          battery.addEventListener('chargingchange', () => {
            batteryEl.textContent = `${battery.charging ? '⚡' : '🔋'} ${Math.round(battery.level * 100)}%`;
          });
        }).catch(() => {
          batteryEl.textContent = '—';
        });
      } else {
        batteryEl.textContent = '—';
      }
    }

    function updateConnection() {
      if ('connection' in navigator) {
        const conn = navigator.connection;
        const type = conn.effectiveType || conn.type || 'unknown';
        connectionEl.textContent = type.toUpperCase();

        conn.addEventListener('change', () => {
          connectionEl.textContent = (conn.effectiveType || conn.type || 'unknown').toUpperCase();
        });
      } else {
        connectionEl.textContent = '—';
      }
    }

    updateRAM();
    updateBattery();
    updateConnection();
    setInterval(updateRAM, 30000);
  })();

  // ========== OFFLINE MODE INDICATOR ==========
  (function() {
    const offlineIndicator = $('#offline-indicator');

    function updateOfflineStatus() {
      if (!navigator.onLine) {
        offlineIndicator.style.display = 'flex';
      } else {
        offlineIndicator.style.display = 'none';
      }
    }

    window.addEventListener('online', updateOfflineStatus);
    window.addEventListener('offline', updateOfflineStatus);
    updateOfflineStatus();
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
          greetEl.textContent = `${greeting}, Lord Bismark ☥`;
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
      if (!a || a.id === 'add-link-btn') return;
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

  // ========== QUICK LINKS (yours are saved to your account) ==========
  (function() {
    const grid = $('#links-grid');
    const addBtn = $('#add-link-btn');
    const backdrop = $('#modal-backdrop');
    const saveBtn = $('#modal-save');
    const cancelBtn = $('#modal-cancel');
    const nameIn = $('#modal-name');
    const urlIn = $('#modal-url');
    const colorIn = $('#modal-color');
    const titleEl = $('#link-modal-title');
    const exportBtn = $('#links-export');
    const importBtn = $('#links-import');
    if (!grid || !addBtn || !window.HP) return;

    const ctxMenu = document.createElement('div');
    ctxMenu.className = 'ctx-menu';
    ctxMenu.innerHTML = '<div class="ctx-menu__item ctx-menu__item--plain" id="ctx-edit">Edit link</div><div class="ctx-menu__item" id="ctx-delete">Remove link</div>';
    document.body.appendChild(ctxMenu);
    let ctxTarget = null;
    let editing = null;
    const closeCtx = () => { ctxMenu.classList.remove('open'); ctxTarget = null; };

    const mine = () => HP.state.links.slice().sort((a, b) => (a.sort || 0) - (b.sort || 0) || String(a.created_at).localeCompare(String(b.created_at)));
    const normalUrl = (u) => { u = u.trim(); if (!/^https?:\/\//i.test(u)) u = 'https://' + u; try { return new URL(u).href; } catch { return null; } };
    const okColor = (c) => /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#6C63FF';

    // Links added before saving existed lived only in this browser: move them over once.
    function moveOldLinks() {
      const old = store.get('custom_links');
      if (!Array.isArray(old) || !old.length || HP.mode !== 'cloud') return;
      const have = new Set(HP.state.links.map(l => l.url));
      old.forEach((l, i) => {
        const url = normalUrl(String(l.url || ''));
        if (!url || have.has(url) || !l.name) return;
        HP.db.add('links', { title: String(l.name).slice(0, 80), url, color: okColor(l.color), group_name: 'Quick links', sort: 1000 + i * 10, clicks: 0 });
      });
      store.set('custom_links', []);
    }

    function card(link) {
      const a = document.createElement('a');
      a.className = 'link-card';
      a.href = link.url;
      a.target = '_blank';
      a.rel = 'noopener';
      a.dataset.custom = 'true';
      a.dataset.id = link.id;
      a.addEventListener('click', () => {
        store.session.set('workspace_scroll', window.scrollY);
        HP.db.update('links', link.id, { clicks: (link.clicks || 0) + 1 });
      });
      const icon = document.createElement('span');
      icon.className = 'link-card__icon link-card__icon--text';
      icon.style.background = okColor(link.color);
      icon.textContent = link.title.slice(0, 2).toUpperCase();
      const label = document.createElement('span');
      label.className = 'link-card__label';
      label.textContent = link.title;
      a.append(icon, label);
      a.addEventListener('contextmenu', e => {
        e.preventDefault();
        ctxTarget = link.id;
        ctxMenu.style.left = Math.min(e.clientX, window.innerWidth - 170) + 'px';
        ctxMenu.style.top = Math.min(e.clientY, window.innerHeight - 90) + 'px';
        ctxMenu.classList.add('open');
      });
      return a;
    }

    function render() {
      grid.querySelectorAll('.link-card[data-custom="true"]').forEach(el => el.remove());
      mine().forEach(link => grid.insertBefore(card(link), addBtn));
    }

    function openModal(link) {
      editing = link || null;
      titleEl.textContent = link ? 'Edit Quick Link' : 'Add Quick Link';
      saveBtn.textContent = link ? 'Save' : 'Add Link';
      nameIn.value = link ? link.title : '';
      urlIn.value = link ? link.url : '';
      colorIn.value = link ? okColor(link.color) : '#6C63FF';
      backdrop.classList.add('open');
      backdrop.removeAttribute('aria-hidden');
      nameIn.focus();
    }
    function closeModal() { backdrop.classList.remove('open'); backdrop.setAttribute('aria-hidden', 'true'); }

    addBtn.addEventListener('click', e => { e.preventDefault(); openModal(null); });
    cancelBtn.addEventListener('click', closeModal);
    backdrop.addEventListener('click', e => { if (e.target === backdrop) closeModal(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeModal(); closeCtx(); } });

    saveBtn.addEventListener('click', () => {
      const title = nameIn.value.trim().slice(0, 80);
      const url = normalUrl(urlIn.value);
      if (!title) { nameIn.focus(); return; }
      if (!url) { urlIn.focus(); HP.toast('That address does not look right'); return; }
      const color = okColor(colorIn.value);
      if (editing) HP.db.update('links', editing.id, { title, url, color });
      else HP.db.add('links', { title, url, color, group_name: 'Quick links', sort: Math.max(0, ...HP.state.links.map(l => l.sort || 0)) + 10, clicks: 0 });
      render();
      closeModal();
    });
    [nameIn, urlIn].forEach(el => el.addEventListener('keydown', e => { if (e.key === 'Enter') saveBtn.click(); }));

    $('#ctx-edit').addEventListener('click', () => {
      const link = HP.state.links.find(l => l.id === ctxTarget);
      closeCtx();
      if (link) openModal(link);
    });
    $('#ctx-delete').addEventListener('click', async () => {
      const link = HP.state.links.find(l => l.id === ctxTarget);
      closeCtx();
      if (!link) return;
      if (!(await HP.confirm('Remove this link?', `"${link.title}" will be removed from your quick links.`, 'Remove'))) return;
      const gone = HP.db.remove('links', link.id);
      render();
      HP.toast('Link removed', { label: 'Undo', run: () => { HP.db.put('links', gone); render(); } });
    });
    document.addEventListener('click', e => { if (!ctxMenu.contains(e.target)) closeCtx(); });

    exportBtn.addEventListener('click', () => {
      const data = mine().map(l => ({ name: l.title, url: l.url, color: okColor(l.color) }));
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `workspace-links-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    });

    importBtn.addEventListener('click', () => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'application/json';
      input.onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
          const parsed = JSON.parse(await file.text());
          const list = Array.isArray(parsed) ? parsed : parsed.links;
          if (!Array.isArray(list)) throw new Error();
          const have = new Set(HP.state.links.map(l => l.url));
          let added = 0;
          list.forEach((l, i) => {
            const title = String(l.name || l.title || l.label || '').trim().slice(0, 80);
            const url = normalUrl(String(l.url || ''));
            if (!title || !url || have.has(url)) return;
            have.add(url);
            HP.db.add('links', { title, url, color: okColor(l.color), group_name: 'Quick links', sort: 2000 + i * 10, clicks: 0 });
            added++;
          });
          render();
          HP.toast(added ? `Imported ${added} link${added === 1 ? '' : 's'}` : 'Nothing new to import');
        } catch { HP.toast('That file is not a links export'); }
      };
      input.click();
    });

    HP.onChange(() => { moveOldLinks(); render(); });
    render();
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

  // ========== QUOTES ==========
  (function() {
    const quotes = [
      "Done is better than perfect.",
      "Ship it, then make it better.",
      "Small steps every day lead to big results.",
      "Systems beat motivation every time.",
      "Consistency compounds.",
      "Read the docs before the forums.",
      "Security is a habit, not a feature.",
      "Least privilege, always.",
      "Backups you never tested are hopes.",
      "Think long-term. Act today.",
      "Linux: the freedom to create.",
      "Learn it, build it, then teach it."
    ];
    const el = $('#quote-text');
    if (!el) return;
    const now = new Date();
    const doy = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 86400000);
    el.textContent = quotes[doy % quotes.length];
  })();

})();
