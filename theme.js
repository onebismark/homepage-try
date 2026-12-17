// Sets light or dark before the page paints, so it never flashes the wrong colours.
try {
  var t = localStorage.getItem('hp:theme');
  if (t !== 'light' && t !== 'dark') t = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
} catch (e) { document.documentElement.dataset.theme = 'dark'; }
