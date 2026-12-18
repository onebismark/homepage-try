// App features: offline support, the install button, home-screen shortcuts, update notice and
// the number of open to-dos on the app icon.
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);

  /* Offline support */
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').then((reg) => {
        const offerUpdate = (worker) => {
          if (!worker || !navigator.serviceWorker.controller) return;
          if (window.HP) HP.toast('A new version is ready', { label: 'Reload', run: () => worker.postMessage('skip-waiting') });
        };
        if (reg.waiting) offerUpdate(reg.waiting);
        reg.addEventListener('updatefound', () => {
          const w = reg.installing;
          w && w.addEventListener('statechange', () => { if (w.state === 'installed') offerUpdate(w); });
        });
        setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
      }).catch(() => {});
      // Reload only when an update takes over (you pressed Reload), not on the very first visit.
      const hadController = Boolean(navigator.serviceWorker.controller);
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !reloaded) { reloaded = true; location.reload(); } });
    });
  }

  /* Install button (Chrome, Edge, Samsung Internet on Android and computers) */
  const btn = $('#install-btn');
  let promptEvent = null;
  const installed = () => window.matchMedia('(display-mode: standalone)').matches || window.matchMedia('(display-mode: window-controls-overlay)').matches || navigator.standalone === true;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    promptEvent = e;
    if (btn && !installed()) btn.hidden = false;
  });
  if (btn) btn.addEventListener('click', async () => {
    if (!promptEvent) return;
    promptEvent.prompt();
    const choice = await promptEvent.userChoice.catch(() => null);
    promptEvent = null;
    btn.hidden = true;
    if (choice && choice.outcome === 'accepted' && window.HP) HP.toast('Installed. Open it from your home screen or apps.');
  });
  window.addEventListener('appinstalled', () => { if (btn) btn.hidden = true; });
  if (installed()) document.documentElement.classList.add('is-app');

  /* Home-screen shortcuts: ?action=new-note, ?tab=todos, ?focus=search */
  const q = new URLSearchParams(location.search);
  if (q.has('action') || q.has('tab') || q.has('focus') || q.has('source')) {
    window.addEventListener('load', () => {
      if (q.get('action') === 'new-note') $('#note-new') && $('#note-new').click();
      if (q.get('tab')) {
        const tab = document.querySelector(`.ws-tabs [data-tab="${CSS.escape(q.get('tab'))}"]`);
        if (tab) { tab.click(); $('#workspace').scrollIntoView({ block: 'start' }); }
      }
      if (q.get('focus') === 'search') $('#search-input') && $('#search-input').focus();
      history.replaceState(null, '', location.pathname + location.hash);
    });
  }

  /* Open to-dos as a number on the app icon (installed app, where supported) */
  if ('setAppBadge' in navigator && window.HP) {
    const badge = () => {
      const open = HP.state.todos.filter((t) => !t.done).length;
      (open ? navigator.setAppBadge(open) : navigator.clearAppBadge()).catch(() => {});
    };
    HP.onChange(badge);
    document.addEventListener('click', () => setTimeout(badge, 50));
  }
})();
