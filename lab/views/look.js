// Light or dark for AppPath itself. It runs before the page is drawn, so a
// chosen look does not flash. The phone has its own setting.
(() => {
  const about = /prefers-color-scheme\s*:\s*(light|dark)/;
  const own = new WeakMap();
  const read = () => {
    try {
      return localStorage.getItem('apppath-look') || 'system';
    } catch {
      return 'system';
    }
  };
  let look = read();
  // The style sheets have their dark colours under a question to the browser.
  // A chosen look answers it for them.
  function answer(media) {
    if (!own.has(media)) own.set(media, media.mediaText);
    const asked = own.get(media);
    const [, wants] = asked.match(about) || [];
    if (wants) media.mediaText = look === 'system' ? asked : look === wants ? 'all' : 'not all';
  }
  function draw() {
    document.documentElement.style.colorScheme = look === 'system' ? '' : look;
    for (const sheet of document.styleSheets) {
      let rules;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }
      for (const rule of rules) if (rule.media) answer(rule.media);
    }
    for (const meta of document.querySelectorAll('meta[name="theme-color"][media]')) {
      meta.dataset.asked ||= meta.media;
      const [, wants] = meta.dataset.asked.match(about) || [];
      if (wants) meta.media = look === 'system' ? meta.dataset.asked : look === wants ? 'all' : 'not all';
    }
  }
  if (look !== 'system') draw();
  // Sheets that came later, and a change in another tab.
  addEventListener('load', () => look !== 'system' && draw());
  addEventListener('storage', ({ key }) => key === 'apppath-look' && ((look = read()), draw()));
  globalThis.appPathLook = {
    get now() {
      return look;
    },
    set(next) {
      look = next;
      try {
        localStorage.setItem('apppath-look', next);
      } catch {}
      draw();
    },
  };
})();
